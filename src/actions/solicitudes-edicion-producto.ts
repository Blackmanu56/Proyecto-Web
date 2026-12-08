"use server";

import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/prisma";
import { getSession } from "@/lib/auth.server";
import { requirePermission } from "@/lib/auth-permissions";

const DUPLICATE = "Ya existe una solicitud pendiente de edición para ese producto.";

function isUnique(error: unknown) {
  if (!error || typeof error !== "object") return false;
  const e = error as { code?: string; sqlState?: string; cause?: { code?: string; sqlState?: string } };
  return e.code === "P2002" || e.sqlState === "23505" || e.cause?.code === "P2002" || e.cause?.sqlState === "23505";
}

async function requireAdmin() {
  const session = await requirePermission("productos.editar", await getSession());
  if (session.role !== "ADMINISTRADOR") throw new Error("No tiene permisos para realizar esta acción.");
  return session;
}

export async function crearSolicitudEdicionProducto(input: {
  productoId: number;
  nombre: string;
  marca: string | null;
  categoriaId: number;
  proveedorId: number;
  stockMinimo: number;
  motivo?: string;
}) {
  try {
    const session = await requirePermission("productos.editar", await getSession());
    if (session.role !== "ENCARGADO_STOCK") throw new Error("Solo el personal de stock puede solicitar ediciones de productos.");
    if (!Number.isInteger(input.productoId) || input.productoId <= 0) throw new Error("Producto inválido.");
    if (!input.nombre?.trim() || !Number.isInteger(input.categoriaId) || !Number.isInteger(input.proveedorId) || !Number.isInteger(input.stockMinimo) || input.stockMinimo < 0) {
      throw new Error("La propuesta de edición es inválida.");
    }

    const solicitud = await prisma.$transaction(async (tx) => {
      const producto = await tx.producto.findUnique({
        where: { id: input.productoId },
        include: { categoria: { select: { nombre: true } }, proveedor: { select: { nombre: true } } },
      });
      if (!producto) throw new Error("Producto no encontrado.");
      const pendiente = await tx.solicitudEdicionProducto.findFirst({ where: { productoId: input.productoId, estado: "PENDIENTE" } });
      if (pendiente) throw new Error(DUPLICATE);
      return tx.solicitudEdicionProducto.create({
        data: {
          productoId: producto.id,
          solicitanteId: session.userId,
          nombrePropuesto: input.nombre.trim(),
          marcaPropuesta: input.marca?.trim() || null,
          categoriaIdPropuesta: input.categoriaId,
          proveedorIdPropuesto: input.proveedorId,
          stockMinimoPropuesto: input.stockMinimo,
          nombreActual: producto.nombre,
          marcaActual: producto.marca,
           categoriaIdActual: producto.categoriaId,
           categoriaActualNombre: producto.categoria.nombre,
           proveedorIdActual: producto.proveedorId,
           proveedorActualNombre: producto.proveedor.nombre,
          stockMinimoActual: producto.stockMinimo,
          motivo: input.motivo?.trim() || "Edición de datos del producto",
        },
      });
    });

    const admins = await prisma.usuario.findMany({ where: { activo: true, rol: { nombre: "ADMINISTRADOR" } }, select: { id: true } });
    if (admins.length) await prisma.notificacion.createMany({ data: admins.map((admin) => ({
      usuarioId: admin.id, tipo: "SOLICITUD_CREADA" as const, titulo: "Nueva solicitud de edición de producto",
      mensaje: `${session.username} propuso editar el producto '${input.nombre.trim()}'.`, solicitudEdicionProductoId: solicitud.id,
      productoId: input.productoId, entidad: "solicitud_edicion_producto",
    })) });
    revalidatePath("/productos");
    revalidatePath("/solicitudes");
    return { success: true, solicitudId: solicitud.id };
  } catch (error) {
    return { error: isUnique(error) ? DUPLICATE : error instanceof Error ? error.message : "Error al crear la solicitud." };
  }
}

export async function aprobarSolicitudEdicionProducto(id: number, observacion?: string) {
  try {
    const session = await requireAdmin();
    const result = await prisma.$transaction(async (tx) => {
      const solicitud = await tx.solicitudEdicionProducto.findUnique({ where: { id }, include: { producto: true } });
      if (!solicitud) throw new Error("Solicitud no encontrada.");
      if (solicitud.estado !== "PENDIENTE") throw new Error("La solicitud ya fue resuelta.");
      if (solicitud.solicitanteId === session.userId) throw new Error("No puede aprobar su propia solicitud.");
      const updated = await tx.producto.updateMany({
        where: { id: solicitud.productoId, nombre: solicitud.nombreActual, marca: solicitud.marcaActual, categoriaId: solicitud.categoriaIdActual, proveedorId: solicitud.proveedorIdActual, stockMinimo: solicitud.stockMinimoActual },
        data: { nombre: solicitud.nombrePropuesto, marca: solicitud.marcaPropuesta, categoriaId: solicitud.categoriaIdPropuesta, proveedorId: solicitud.proveedorIdPropuesto, stockMinimo: solicitud.stockMinimoPropuesto },
      });
      if (updated.count !== 1) throw new Error("Los datos editables del producto cambiaron; la solicitud quedó obsoleta.");
      const resolved = await tx.solicitudEdicionProducto.updateMany({ where: { id, estado: "PENDIENTE" }, data: { estado: "APROBADA", aprobadorId: session.userId, observacionResolucion: observacion?.trim() || null, fechaResolucion: new Date() } });
      if (resolved.count !== 1) throw new Error("La solicitud fue resuelta concurrentemente.");
      await tx.notificacion.create({ data: { usuarioId: solicitud.solicitanteId, tipo: "SOLICITUD_APROBADA", titulo: "Solicitud de edición aprobada", mensaje: `La edición de '${solicitud.producto.nombre}' fue aprobada.`, solicitudEdicionProductoId: id, productoId: solicitud.productoId, entidad: "solicitud_edicion_producto" } });
      return { productoId: solicitud.productoId };
    });
    revalidatePath("/productos"); revalidatePath("/solicitudes");
    return { success: true, ...result };
  } catch (error) { return { error: error instanceof Error ? error.message : "Error al aprobar la solicitud." }; }
}

export async function rechazarSolicitudEdicionProducto(id: number, motivo?: string) {
  try {
    const session = await requireAdmin();
    const motivoResolucion = motivo?.trim();
    if (!motivoResolucion) return { error: "El motivo de rechazo es obligatorio." };
    const result = await prisma.$transaction(async (tx) => {
      const updated = await tx.solicitudEdicionProducto.updateMany({ where: { id, estado: "PENDIENTE" }, data: { estado: "RECHAZADA", aprobadorId: session.userId, observacionResolucion: motivoResolucion, fechaResolucion: new Date() } });
      if (updated.count !== 1) throw new Error("La solicitud ya fue resuelta o no existe.");
      const solicitud = await tx.solicitudEdicionProducto.findUnique({ where: { id } });
       if (solicitud) await tx.notificacion.create({ data: { usuarioId: solicitud.solicitanteId, tipo: "SOLICITUD_RECHAZADA", titulo: "Solicitud de edición rechazada", mensaje: `La solicitud de edición fue rechazada. Motivo: ${motivoResolucion}`, solicitudEdicionProductoId: id, productoId: solicitud.productoId, entidad: "solicitud_edicion_producto" } });
      return true;
    });
    revalidatePath("/solicitudes");
    return { success: result };
  } catch (error) { return { error: error instanceof Error ? error.message : "Error al rechazar la solicitud." }; }
}

export async function cancelarSolicitudEdicionProducto(id: number, motivo?: string) {
  try {
    const session = await requirePermission("solicitudes.ver", await getSession());
    const solicitud = await prisma.solicitudEdicionProducto.findUnique({ where: { id } });
    if (!solicitud) return { error: "Solicitud no encontrada." };
    if (session.role !== "ADMINISTRADOR" && (session.role !== "ENCARGADO_STOCK" || solicitud.solicitanteId !== session.userId)) return { error: "No tiene permisos para cancelar esta solicitud." };
    const result = await prisma.solicitudEdicionProducto.updateMany({ where: { id, estado: "PENDIENTE", ...(session.role === "ADMINISTRADOR" ? {} : { solicitanteId: session.userId }) }, data: { estado: "CANCELADA", aprobadorId: session.userId, observacionResolucion: motivo?.trim() || "Cancelada por el solicitante", fechaResolucion: new Date() } });
    if (!result.count) return { error: "La solicitud ya fue resuelta o modificada concurrentemente." };
    revalidatePath("/solicitudes");
    return { success: true };
  } catch (error) { return { error: error instanceof Error ? error.message : "Error al cancelar la solicitud." }; }
}
