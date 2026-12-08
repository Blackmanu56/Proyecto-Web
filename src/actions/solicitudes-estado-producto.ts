"use server";

import { revalidatePath } from "next/cache";
import { EstadoProducto, MotivoEstadoProducto } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { getSession } from "@/lib/auth.server";
import { requirePermission } from "@/lib/auth-permissions";
import type { EstadoSolicitado } from "@/lib/solicitudes-estado-producto";

const DUPLICATE_PENDING_ERROR = "Ya existe una solicitud pendiente para ese cambio de estado.";

function isUniqueConstraintViolation(error: unknown) {
  if (!error || typeof error !== "object") return false;
  const candidate = error as { code?: unknown; sqlState?: unknown; cause?: { code?: unknown; sqlState?: unknown } };
  return candidate.code === "P2002" || candidate.sqlState === "23505" || candidate.cause?.code === "P2002" || candidate.cause?.sqlState === "23505";
}

async function requireAdmin() {
  const session = await requirePermission("productos.estado", await getSession());
  if (session.role !== "ADMINISTRADOR") throw new Error("No tiene permisos para realizar esta acción.");
  return session;
}

export async function crearSolicitudEstadoProducto(
  productoId: number,
  estadoSolicitado: EstadoSolicitado,
  motivo: string,
  observacion?: string
) {
  try {
    const session = await requirePermission("productos.estado", await getSession());
    if (session.role !== "ENCARGADO_STOCK") {
      throw new Error("Solo el personal de stock puede crear solicitudes de estado.");
    }
    if (!Number.isInteger(productoId) || productoId <= 0) throw new Error("Producto inválido.");
    if (estadoSolicitado !== "ACTIVO" && estadoSolicitado !== "INACTIVO") throw new Error("Estado solicitado inválido.");
    if (!motivo?.trim()) throw new Error("El motivo es obligatorio.");
    if (estadoSolicitado === "ACTIVO" && motivo !== "REACTIVACION") throw new Error("El motivo de reactivación es inválido.");
    if (estadoSolicitado === "INACTIVO" && !Object.values(MotivoEstadoProducto).includes(motivo as MotivoEstadoProducto)) throw new Error("Motivo inválido.");
    if (motivo === "OTRO" && !observacion?.trim()) throw new Error("La observación es obligatoria cuando el motivo es 'Otro'.");

    const solicitud = await prisma.$transaction(async (tx) => {
      const producto = await tx.producto.findUnique({ where: { id: productoId } });
      if (!producto) throw new Error("Producto no encontrado.");
      const actual = producto.activo ? "ACTIVO" : "INACTIVO";
      if (actual === estadoSolicitado) throw new Error("El producto ya tiene el estado solicitado.");

      const pendiente = await tx.solicitudEstadoProducto.findFirst({
        where: { productoId, estado: "PENDIENTE", estadoSolicitado: estadoSolicitado as EstadoProducto },
      });
       if (pendiente) throw new Error(DUPLICATE_PENDING_ERROR);

      return tx.solicitudEstadoProducto.create({
        data: {
          productoId,
          solicitanteId: session.userId,
          estadoActual: actual as EstadoProducto,
          estadoSolicitado: estadoSolicitado as EstadoProducto,
          motivo: motivo.trim(),
        },
      });
    });

    const admins = await prisma.usuario.findMany({
      where: { activo: true, rol: { nombre: "ADMINISTRADOR" } },
      select: { id: true },
    });
    if (admins.length) {
      await prisma.notificacion.createMany({
        data: admins.map((admin) => ({
          usuarioId: admin.id,
          tipo: "SOLICITUD_CREADA" as const,
          titulo: "Nueva solicitud de estado de producto",
          mensaje: `${session.username} solicita cambiar el estado de un producto a ${estadoSolicitado === "ACTIVO" ? "activo" : "inactivo"}.`,
          solicitudEstadoProductoId: solicitud.id,
          productoId,
          entidad: "solicitud_estado_producto",
        })),
      });
    }
    revalidatePath("/productos");
    revalidatePath("/solicitudes");
    return { success: true, solicitudId: solicitud.id };
  } catch (error) {
    if (isUniqueConstraintViolation(error)) return { error: DUPLICATE_PENDING_ERROR };
    return { error: error instanceof Error ? error.message : "Error al crear la solicitud." };
  }
}

export async function aprobarSolicitudEstadoProducto(solicitudId: number, observacion?: string) {
  try {
    const session = await requireAdmin();
    const result = await prisma.$transaction(async (tx) => {
      const solicitud = await tx.solicitudEstadoProducto.findUnique({ where: { id: solicitudId }, include: { producto: true } });
      if (!solicitud) throw new Error("Solicitud no encontrada.");
      if (solicitud.estado !== "PENDIENTE") throw new Error("La solicitud ya fue resuelta.");
      if (solicitud.solicitanteId === session.userId) throw new Error("No puede aprobar su propia solicitud.");
      const expected = solicitud.estadoActual === "ACTIVO";
      if (solicitud.producto.activo !== expected) throw new Error("El estado actual del producto cambió; la solicitud quedó obsoleta.");

      const updated = await tx.producto.updateMany({
        where: { id: solicitud.productoId, activo: expected },
        data: { activo: !expected },
      });
      if (updated.count !== 1) throw new Error("El estado del producto cambió concurrentemente.");

      await tx.historialEstado.create({
        data: {
          productoId: solicitud.productoId,
          estadoAnterior: solicitud.estadoActual,
          estadoNuevo: solicitud.estadoSolicitado,
          motivo: solicitud.motivo as MotivoEstadoProducto,
          observacion: observacion?.trim() || null,
          usuarioId: session.userId,
        },
      });
      await tx.solicitudEstadoProducto.update({
        where: { id: solicitudId },
        data: { estado: "APROBADA", aprobadorId: session.userId, observacionResolucion: observacion?.trim() || null, fechaResolucion: new Date() },
      });
      await tx.notificacion.create({
        data: {
          usuarioId: solicitud.solicitanteId,
          tipo: "SOLICITUD_APROBADA",
          titulo: "Solicitud de estado aprobada",
          mensaje: `La solicitud de cambio de estado de '${solicitud.producto.nombre}' fue aprobada.`,
          solicitudEstadoProductoId: solicitud.id,
          productoId: solicitud.productoId,
          entidad: "solicitud_estado_producto",
        },
      });
      return { productoId: solicitud.productoId };
    });
    revalidatePath("/productos");
    revalidatePath("/solicitudes");
    return { success: true, ...result };
  } catch (error) {
    return { error: error instanceof Error ? error.message : "Error al aprobar la solicitud." };
  }
}

export async function rechazarSolicitudEstadoProducto(solicitudId: number, motivo: string) {
  try {
    const session = await requireAdmin();
    if (!motivo?.trim()) throw new Error("El motivo de rechazo es obligatorio.");
    const updated = await prisma.solicitudEstadoProducto.updateMany({
      where: { id: solicitudId, estado: "PENDIENTE" },
      data: { estado: "RECHAZADA", aprobadorId: session.userId, observacionResolucion: motivo.trim(), fechaResolucion: new Date() },
    });
    if (updated.count !== 1) throw new Error("La solicitud ya fue resuelta o no existe.");
    const solicitud = await prisma.solicitudEstadoProducto.findUnique({ where: { id: solicitudId } });
    if (solicitud) {
      await prisma.notificacion.create({
        data: {
          usuarioId: solicitud.solicitanteId,
          tipo: "SOLICITUD_RECHAZADA",
          titulo: "Solicitud de estado rechazada",
          mensaje: `La solicitud de cambio de estado fue rechazada. Motivo: ${motivo.trim()}`,
          solicitudEstadoProductoId: solicitud.id,
          productoId: solicitud.productoId,
          entidad: "solicitud_estado_producto",
        },
      });
    }
    revalidatePath("/solicitudes");
    return { success: true };
  } catch (error) {
    return { error: error instanceof Error ? error.message : "Error al rechazar la solicitud." };
  }
}
