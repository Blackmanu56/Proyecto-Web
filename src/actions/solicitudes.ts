"use server";

import { prisma } from "@/lib/prisma";
import { getSession } from "@/lib/auth.server";
import { requirePermission } from "@/lib/auth-permissions";
import { getAllowedSolicitudTypes, SOLICITUD_TYPES } from "@/lib/solicitudes-visibility";

/* ────────────────────── Types ────────────────────── */

export interface SolicitudUnificada {
  id: number;
  origen: "PRODUCTOS" | "CAJA";
  tipo: string;
  solicitanteId: number;
  solicitanteNombre: string;
  fecha: Date | string;
  estado: string;
  detalle: string;
  productoNombre?: string;
  cantidad?: number;
  monto?: number | null;
  motivo?: string | null;
  proveedorNombre?: string | null;
  precioCompraActual?: number | null;
  precioCompraNuevo?: number | null;
  precioVentaActual?: number | null;
  precioVentaNuevo?: number | null;
  estadoActual?: string;
  estadoSolicitado?: string;
  nombreActual?: string | null;
  nombrePropuesto?: string | null;
  marcaActual?: string | null;
  marcaPropuesta?: string | null;
  categoriaActual?: string | null;
  categoriaPropuesta?: string | null;
  proveedorActual?: string | null;
  proveedorPropuesto?: string | null;
  stockMinimoActual?: number | null;
  stockMinimoPropuesto?: number | null;
  observacionResolucion?: string | null;
  aprobadorNombre?: string | null;
  fechaResolucion?: Date | string | null;
  origenTabla?: "solicitud_stock" | "solicitud_reposicion" | "solicitud_caja" | "solicitud_precio" | "solicitud_estado_producto" | "solicitud_edicion_producto";
  producto?: {
    id: number;
    nombre: string;
    codigo?: string | null;
    imagen?: string | null;
    marca?: string | null;
    precioCompra: number;
    precioVenta: number;
    cantidad: number;
    activo: boolean;
    categoria?: { id: number; nombre: string };
    proveedor?: { id: number; nombre: string };
  };
}

/* ────────────────────── Fetch ────────────────────── */

export async function getSolicitudesUnificadas(): Promise<{
  data?: SolicitudUnificada[];
  error?: string;
  userRole?: string;
}> {
  try {
    const session = await requirePermission("solicitudes.ver");
    const role = session.role;
    const userId = session.userId;
    const isAdmin = role === "ADMINISTRADOR";
    const allowedTypes = new Set(getAllowedSolicitudTypes(session));
    const canSee = (type: string) => isAdmin || allowedTypes.has(type as never);

    const queries: Promise<SolicitudUnificada[]>[] = [];

    /* ── 1. Solicitudes Stock (Resta + Reposición de SolicitudStock) ── */
    if (canSee(SOLICITUD_TYPES.STOCK_RESTA) || canSee(SOLICITUD_TYPES.REPOSICION)) queries.push(
      (async () => {
        const where = isAdmin ? {} : { solicitanteId: userId };
        const solicitudes = await prisma.solicitudStock.findMany({
          where,
          include: {
            producto: {
              select: {
                id: true,
                nombre: true,
                codigo: true,
                imagen: true,
                marca: true,
                precioCompra: true,
                precioVenta: true,
                cantidad: true,
                activo: true,
                categoria: { select: { id: true, nombre: true } },
                proveedor: { select: { id: true, nombre: true } },
              },
            },
            solicitante: {
              select: { id: true, nombreCompleto: true },
            },
          },
          orderBy: { createdAt: "desc" },
        });

        const tipoLabels: Record<string, string> = {
          RESTA: SOLICITUD_TYPES.STOCK_RESTA,
          REPOSICION: SOLICITUD_TYPES.REPOSICION,
        };

        return solicitudes.filter((s) => {
          const tipo = tipoLabels[s.tipo];
          return tipo !== undefined && canSee(tipo);
        }).map((s) => ({
          id: s.id,
          origen: "PRODUCTOS" as const,
          tipo: tipoLabels[s.tipo],
          solicitanteId: s.solicitanteId,
          solicitanteNombre: s.solicitante.nombreCompleto,
          fecha: s.createdAt,
          estado: s.estado,
          detalle: s.motivo,
          productoNombre: s.producto.nombre,
          proveedorNombre: s.producto.proveedor?.nombre ?? null,
          cantidad: s.cantidad,
          monto: s.producto.precioCompra ? s.producto.precioCompra * s.cantidad : null,
          motivo: s.motivo,
          origenTabla: "solicitud_stock" as const,
          producto: {
            id: s.producto.id,
            nombre: s.producto.nombre,
            codigo: s.producto.codigo,
            imagen: s.producto.imagen,
            marca: s.producto.marca,
            precioCompra: s.producto.precioCompra,
            precioVenta: s.producto.precioVenta,
            cantidad: s.producto.cantidad,
            activo: s.producto.activo,
            categoria: s.producto.categoria ?? undefined,
            proveedor: s.producto.proveedor ?? undefined,
          },
        }));
      })()
    );

    /* ── 2. Solicitudes Reposición (de SolicitudReposicion) ── */
    if (canSee(SOLICITUD_TYPES.REPOSICION)) queries.push(
      (async () => {
        const where = isAdmin ? {} : { solicitanteId: userId };
        const solicitudes = await prisma.solicitudReposicion.findMany({
          where,
          include: {
            producto: {
              select: {
                id: true,
                nombre: true,
                codigo: true,
                imagen: true,
                marca: true,
                precioCompra: true,
                precioVenta: true,
                cantidad: true,
                activo: true,
                categoria: { select: { id: true, nombre: true } },
                proveedor: { select: { id: true, nombre: true } },
              },
            },
            proveedor: {
              select: { id: true, nombre: true },
            },
            solicitante: {
              select: { id: true, nombreCompleto: true },
            },
          },
          orderBy: { createdAt: "desc" },
        });

        return solicitudes.map((s) => ({
          id: s.id,
          origen: "PRODUCTOS" as const,
          tipo: SOLICITUD_TYPES.REPOSICION,
          solicitanteId: s.solicitanteId,
          solicitanteNombre: s.solicitante.nombreCompleto,
          fecha: s.createdAt,
          estado: s.estado,
          detalle: s.motivo || `Reposición de ${s.cantidad} unidades`,
          productoNombre: s.producto.nombre,
          proveedorNombre: s.proveedor?.nombre ?? s.producto.proveedor?.nombre ?? null,
          cantidad: s.cantidad,
          monto: s.total,
          motivo: s.motivo,
          origenTabla: "solicitud_reposicion" as const,
          producto: {
            id: s.producto.id,
            nombre: s.producto.nombre,
            codigo: s.producto.codigo,
            imagen: s.producto.imagen,
            marca: s.producto.marca,
            precioCompra: s.producto.precioCompra,
            precioVenta: s.producto.precioVenta,
            cantidad: s.producto.cantidad,
            activo: s.producto.activo,
            categoria: s.producto.categoria ?? undefined,
            proveedor: s.proveedor ?? s.producto.proveedor ?? undefined,
          },
        }));
      })()
    );

    /* ── 3. Solicitudes Caja (de SolicitudCaja) ── */
    if (canSee(SOLICITUD_TYPES.CAJA_APERTURA)) queries.push(
      (async () => {
        const where = isAdmin ? {} : { solicitanteId: userId };
        const solicitudes = await prisma.solicitudCaja.findMany({
          where,
          include: {
            solicitante: {
              select: { id: true, nombreCompleto: true },
            },
          },
          orderBy: { fechaSolicitud: "desc" },
        });

        const tipoLabels: Record<string, string> = {
          APERTURA: SOLICITUD_TYPES.CAJA_APERTURA,
          CIERRE: SOLICITUD_TYPES.CAJA_CIERRE,
          AJUSTE_EFECTIVO: SOLICITUD_TYPES.CAJA_AJUSTE_EFECTIVO,
          AJUSTE_BANCO: SOLICITUD_TYPES.CAJA_AJUSTE_BANCO,
          EGRESO: SOLICITUD_TYPES.CAJA_EGRESO,
          GASTO: SOLICITUD_TYPES.CAJA_EGRESO,
        };

        return solicitudes.filter((s) => tipoLabels[s.tipo] !== undefined).map((s) => ({
          id: s.id,
          origen: "CAJA" as const,
          tipo: tipoLabels[s.tipo],
          solicitanteId: s.solicitanteId,
          solicitanteNombre: s.solicitante.nombreCompleto,
          fecha: s.fechaSolicitud,
          estado: s.estado,
          detalle:
            s.motivo ||
            (s.datosExtra
              ? `Monto: $${(s.monto ?? 0).toLocaleString("es-AR")}`
              : "—"),
          monto: s.monto,
          motivo: s.motivo,
          origenTabla: "solicitud_caja" as const,
        }));
      })()
    );

    /* ── 4. Solicitudes Cambio de Precio (de SolicitudPrecio) ── */
    if (canSee(SOLICITUD_TYPES.PRECIO)) queries.push(
      (async () => {
        const where = isAdmin ? {} : { solicitanteId: userId };
        const solicitudes = await prisma.solicitudPrecio.findMany({
          where,
          include: {
            producto: {
              select: {
                id: true,
                nombre: true,
                codigo: true,
                imagen: true,
                marca: true,
                precioCompra: true,
                precioVenta: true,
                cantidad: true,
                activo: true,
                categoria: { select: { id: true, nombre: true } },
                proveedor: { select: { id: true, nombre: true } },
              },
            },
            solicitante: {
              select: { id: true, nombreCompleto: true },
            },
            aprobador: {
              select: { id: true, nombreCompleto: true },
            },
          },
          orderBy: { fechaSolicitud: "desc" },
        });

        return solicitudes.map((s) => ({
          id: s.id,
          origen: "PRODUCTOS" as const,
          tipo: SOLICITUD_TYPES.PRECIO,
          solicitanteId: s.solicitanteId,
          solicitanteNombre: s.solicitante.nombreCompleto,
          fecha: s.fechaSolicitud,
          estado: s.estado,
          detalle: s.motivo,
          productoNombre: s.producto.nombre,
          proveedorNombre: s.producto.proveedor?.nombre ?? null,
          precioCompraActual: s.precioCompraActual,
          precioCompraNuevo: s.precioCompraNuevo,
          precioVentaActual: s.precioVentaActual,
          precioVentaNuevo: s.precioVentaNuevo,
          observacionResolucion: s.observacionResolucion,
          aprobadorNombre: s.aprobador?.nombreCompleto ?? null,
          fechaResolucion: s.fechaResolucion,
          motivo: s.motivo,
          origenTabla: "solicitud_precio" as const,
          producto: {
            id: s.producto.id,
            nombre: s.producto.nombre,
            codigo: s.producto.codigo,
            imagen: s.producto.imagen,
            marca: s.producto.marca,
            precioCompra: s.producto.precioCompra,
            precioVenta: s.producto.precioVenta,
            cantidad: s.producto.cantidad,
            activo: s.producto.activo,
            categoria: s.producto.categoria ?? undefined,
            proveedor: s.producto.proveedor ?? undefined,
          },
        }));
      })()
    );

    if (canSee(SOLICITUD_TYPES.ESTADO_PRODUCTO)) queries.push((async () => {
      const solicitudes = await prisma.solicitudEstadoProducto.findMany({
        where: isAdmin ? {} : { solicitanteId: userId },
        include: { producto: { select: { id: true, nombre: true, codigo: true, imagen: true, marca: true, precioCompra: true, precioVenta: true, cantidad: true, activo: true, categoria: { select: { id: true, nombre: true } }, proveedor: { select: { id: true, nombre: true } } } }, solicitante: { select: { id: true, nombreCompleto: true } }, aprobador: { select: { id: true, nombreCompleto: true } } },
        orderBy: { fechaSolicitud: "desc" },
      });
      return solicitudes.map((s) => ({ id: s.id, origen: "PRODUCTOS" as const, tipo: SOLICITUD_TYPES.ESTADO_PRODUCTO, solicitanteId: s.solicitanteId, solicitanteNombre: s.solicitante.nombreCompleto, fecha: s.fechaSolicitud, estado: s.estado, estadoActual: s.estadoActual, estadoSolicitado: s.estadoSolicitado, detalle: `${s.estadoActual} → ${s.estadoSolicitado}: ${s.motivo}`, productoNombre: s.producto.nombre, motivo: s.motivo, observacionResolucion: s.observacionResolucion, aprobadorNombre: s.aprobador?.nombreCompleto ?? null, fechaResolucion: s.fechaResolucion, origenTabla: "solicitud_estado_producto" as const, producto: { ...s.producto, categoria: s.producto.categoria ?? undefined, proveedor: s.producto.proveedor ?? undefined } }));
    })());
    if (canSee(SOLICITUD_TYPES.EDICION_PRODUCTO)) queries.push((async () => {
      const solicitudes = await prisma.solicitudEdicionProducto.findMany({
        where: isAdmin ? {} : { solicitanteId: userId },
        include: { producto: { select: { id: true, nombre: true, codigo: true, imagen: true, marca: true, precioCompra: true, precioVenta: true, cantidad: true, activo: true, categoria: { select: { id: true, nombre: true } }, proveedor: { select: { id: true, nombre: true } } } }, solicitante: { select: { id: true, nombreCompleto: true } }, aprobador: { select: { id: true, nombreCompleto: true } }, categoriaPropuesta: { select: { id: true, nombre: true } }, proveedorPropuesto: { select: { id: true, nombre: true } } },
        orderBy: { fechaSolicitud: "desc" },
      });
      return solicitudes.map((s) => ({ id: s.id, origen: "PRODUCTOS" as const, tipo: SOLICITUD_TYPES.EDICION_PRODUCTO, solicitanteId: s.solicitanteId, solicitanteNombre: s.solicitante.nombreCompleto, fecha: s.fechaSolicitud, estado: s.estado, detalle: s.motivo, productoNombre: s.producto.nombre, motivo: s.motivo, nombreActual: s.nombreActual, nombrePropuesto: s.nombrePropuesto, marcaActual: s.marcaActual, marcaPropuesta: s.marcaPropuesta, categoriaActual: s.categoriaActualNombre, categoriaPropuesta: s.categoriaPropuesta.nombre, proveedorActual: s.proveedorActualNombre, proveedorPropuesto: s.proveedorPropuesto.nombre, stockMinimoActual: s.stockMinimoActual, stockMinimoPropuesto: s.stockMinimoPropuesto, observacionResolucion: s.observacionResolucion, aprobadorNombre: s.aprobador?.nombreCompleto ?? null, fechaResolucion: s.fechaResolucion, origenTabla: "solicitud_edicion_producto" as const, producto: { ...s.producto, categoria: s.producto.categoria ?? undefined, proveedor: s.producto.proveedor ?? undefined } }));
    })());
    const results = await Promise.all(queries);
    const all = results.flat();

    // Sort by date descending
    all.sort((a, b) => {
      const dateA = new Date(a.fecha).getTime();
      const dateB = new Date(b.fecha).getTime();
      return dateB - dateA;
    });

    return { data: all, userRole: role };
  } catch (error: unknown) {
    console.error("Error en getSolicitudesUnificadas:", error);
    return {
      error:
        error instanceof Error
          ? error.message
          : "Error al obtener solicitudes",
    };
  }
}

/* ────────────────────── Unified Actions ────────────────────── */

import {
  aprobarSolicitudStock,
  rechazarSolicitudStock,
  cancelarSolicitudStock,
} from "./solicitudes-stock";
import {
  aprobarReposicion,
  rechazarReposicion,
} from "./reposiciones";
import {
  aprobarSolicitudCaja,
  rechazarSolicitudCaja,
} from "./caja";
import {
  aprobarSolicitudPrecio,
  rechazarSolicitudPrecio,
  cancelarSolicitudPrecio,
} from "./solicitudes-precio";
import { revalidatePath } from "next/cache";

export async function aprobarSolicitudUnificada(
  id: number,
  origenTabla?: "solicitud_stock" | "solicitud_reposicion" | "solicitud_caja" | "solicitud_precio" | "solicitud_estado_producto" | "solicitud_edicion_producto",
  formaPago?: "EFECTIVO" | "BANCO" | "EFECTIVO_CAJA" | "TRANSFERENCIA_BANCARIA"
) {
  try {
    if (origenTabla === "solicitud_stock") {
      const res = await aprobarSolicitudStock(id, formaPago);
      revalidatePath("/solicitudes");
      return res;
    }
    if (origenTabla === "solicitud_reposicion") {
      const medio = formaPago === "BANCO" || formaPago === "TRANSFERENCIA_BANCARIA" ? "TRANSFERENCIA_BANCARIA" : "EFECTIVO_CAJA";
      const res = await aprobarReposicion(id, medio);
      revalidatePath("/solicitudes");
      return res;
    }
    if (origenTabla === "solicitud_caja") {
      const res = await aprobarSolicitudCaja(id);
      revalidatePath("/solicitudes");
      return res;
    }
    if (origenTabla === "solicitud_precio") {
      const res = await aprobarSolicitudPrecio(id);
      revalidatePath("/solicitudes");
      return res;
    }
    if (origenTabla === "solicitud_estado_producto") {
      const { aprobarSolicitudEstadoProducto } = await import("./solicitudes-estado-producto");
      return aprobarSolicitudEstadoProducto(id);
    }
    if (origenTabla === "solicitud_edicion_producto") {
      const { aprobarSolicitudEdicionProducto } = await import("./solicitudes-edicion-producto");
      return aprobarSolicitudEdicionProducto(id);
    }
    return { error: "Tipo de solicitud no especificado." };
  } catch (error: unknown) {
    console.error("Error en aprobarSolicitudUnificada:", error);
    return {
      error:
        error instanceof Error
          ? error.message
          : "Error al aprobar la solicitud.",
    };
  }
}

export async function rechazarSolicitudUnificada(
  id: number,
  origenTabla: "solicitud_stock" | "solicitud_reposicion" | "solicitud_caja" | "solicitud_precio" | "solicitud_estado_producto" | "solicitud_edicion_producto",
  motivo?: string
) {
  try {
    const motivoNormalizado = motivo?.trim() ?? "";
    if (!motivoNormalizado) {
      return { error: "El motivo de rechazo es obligatorio." };
    }
    if (origenTabla === "solicitud_stock") {
      const res = await rechazarSolicitudStock(id, motivoNormalizado);
      revalidatePath("/solicitudes");
      return res;
    }
    if (origenTabla === "solicitud_reposicion") {
      const res = await rechazarReposicion(id, motivoNormalizado);
      revalidatePath("/solicitudes");
      return res;
    }
    if (origenTabla === "solicitud_caja") {
      const res = await rechazarSolicitudCaja(id, motivoNormalizado);
      revalidatePath("/solicitudes");
      return res;
    }
    if (origenTabla === "solicitud_precio") {
      const res = await rechazarSolicitudPrecio(id, motivoNormalizado);
      revalidatePath("/solicitudes");
      return res;
    }
    if (origenTabla === "solicitud_estado_producto") {
      const { rechazarSolicitudEstadoProducto } = await import("./solicitudes-estado-producto");
      return rechazarSolicitudEstadoProducto(id, motivoNormalizado);
    }
    if (origenTabla === "solicitud_edicion_producto") {
      const { rechazarSolicitudEdicionProducto } = await import("./solicitudes-edicion-producto");
      return rechazarSolicitudEdicionProducto(id, motivoNormalizado || undefined);
    }
    return { error: "Tipo de solicitud no especificado." };
  } catch (error: unknown) {
    console.error("Error en rechazarSolicitudUnificada:", error);
    return {
      error:
        error instanceof Error
          ? error.message
          : "Error al rechazar la solicitud.",
    };
  }
}

export async function cancelarSolicitudUnificada(
  id: number,
  origenTabla: "solicitud_stock" | "solicitud_reposicion" | "solicitud_caja" | "solicitud_precio" | "solicitud_estado_producto" | "solicitud_edicion_producto",
  motivo?: string
) {
  try {
    const session = await requirePermission("solicitudes.ver", await getSession());
    const allowedTypes = new Set(getAllowedSolicitudTypes(session));
    const canCancelType = (type: string) =>
      session.role === "ADMINISTRADOR" || allowedTypes.has(type as (typeof SOLICITUD_TYPES)[keyof typeof SOLICITUD_TYPES]);

    if (origenTabla === "solicitud_stock") {
      const solicitud = await prisma.solicitudStock.findUnique({
        where: { id },
        select: { tipo: true },
      });
      if (!solicitud) return { error: "Solicitud no encontrada." };
      const tipo = solicitud.tipo === "RESTA"
        ? SOLICITUD_TYPES.STOCK_RESTA
        : solicitud.tipo === "REPOSICION"
          ? SOLICITUD_TYPES.REPOSICION
          : undefined;
      if (!tipo || !canCancelType(tipo)) {
        return { error: "No tiene permisos para cancelar esta solicitud." };
      }
      const res = await cancelarSolicitudStock(id, motivo);
      if (res.success) revalidatePath("/solicitudes");
      return res;
    }

    if (origenTabla === "solicitud_precio") {
      const solicitud = await prisma.solicitudPrecio.findUnique({
        where: { id },
        select: { id: true },
      });
      if (!solicitud) return { error: "Solicitud no encontrada." };
      if (!canCancelType(SOLICITUD_TYPES.PRECIO)) {
        return { error: "No tiene permisos para cancelar esta solicitud." };
      }
      const res = await cancelarSolicitudPrecio(id);
      if (res.success) revalidatePath("/solicitudes");
      return res;
    }

    if (origenTabla === "solicitud_estado_producto") {
      if (!canCancelType(SOLICITUD_TYPES.ESTADO_PRODUCTO)) return { error: "No tiene permisos para cancelar esta solicitud." };
      const solicitud = await prisma.solicitudEstadoProducto.findUnique({ where: { id } });
      if (!solicitud) return { error: "Solicitud no encontrada." };
      if (session.role !== "ADMINISTRADOR" && solicitud.solicitanteId !== session.userId) return { error: "No tiene permisos para cancelar esta solicitud." };
      const updated = await prisma.solicitudEstadoProducto.updateMany({ where: { id, estado: "PENDIENTE" }, data: { estado: "CANCELADA", aprobadorId: session.userId, observacionResolucion: motivo ?? "Cancelada por el solicitante", fechaResolucion: new Date() } });
      if (!updated.count) return { error: "La solicitud ya fue resuelta o modificada concurrentemente." };
      revalidatePath("/solicitudes");
      return { success: true };
    }
    if (origenTabla === "solicitud_edicion_producto") {
      const solicitud = await prisma.solicitudEdicionProducto.findUnique({ where: { id } });
      if (!solicitud) return { error: "Solicitud no encontrada." };
      if (!canCancelType(SOLICITUD_TYPES.EDICION_PRODUCTO) || (session.role !== "ADMINISTRADOR" && solicitud.solicitanteId !== session.userId)) return { error: "No tiene permisos para cancelar esta solicitud." };
      const { cancelarSolicitudEdicionProducto } = await import("./solicitudes-edicion-producto");
      return cancelarSolicitudEdicionProducto(id, motivo);
    }

    if (origenTabla === "solicitud_reposicion") {
      const solicitud = await prisma.solicitudReposicion.findUnique({
        where: { id },
      });
      if (!solicitud) return { error: "Solicitud no encontrada." };
      if (!canCancelType(SOLICITUD_TYPES.REPOSICION)) {
        return { error: "No tiene permisos para cancelar esta solicitud." };
      }
      if (session.role !== "ADMINISTRADOR" && solicitud.solicitanteId !== session.userId) {
        return { error: "No tiene permisos para cancelar esta solicitud." };
      }
      if (solicitud.estado !== "PENDIENTE") {
        return { error: "Solo se pueden cancelar solicitudes pendientes." };
      }
      const actualizada = await prisma.solicitudReposicion.updateMany({
        where: { id, estado: "PENDIENTE" },
        data: {
          estado: "CANCELADA",
          respuesta: motivo ?? "Cancelada por el solicitante",
          resueltoEn: new Date(),
        },
      });
      if (actualizada.count === 0) {
        return { error: "La solicitud ya fue resuelta o modificada concurrentemente." };
      }
      revalidatePath("/solicitudes");
      revalidatePath("/pedidos");
      return { success: true };
    }

    if (origenTabla === "solicitud_caja") {
      const solicitud = await prisma.solicitudCaja.findUnique({
        where: { id },
      });
      if (!solicitud) return { error: "Solicitud no encontrada." };
      const tipo = {
        APERTURA: SOLICITUD_TYPES.CAJA_APERTURA,
        CIERRE: SOLICITUD_TYPES.CAJA_CIERRE,
        AJUSTE_EFECTIVO: SOLICITUD_TYPES.CAJA_AJUSTE_EFECTIVO,
        AJUSTE_BANCO: SOLICITUD_TYPES.CAJA_AJUSTE_BANCO,
        EGRESO: SOLICITUD_TYPES.CAJA_EGRESO,
        GASTO: SOLICITUD_TYPES.CAJA_EGRESO,
      }[solicitud.tipo as "APERTURA" | "CIERRE" | "AJUSTE_EFECTIVO" | "AJUSTE_BANCO" | "EGRESO" | "GASTO"];
      if (!tipo || !canCancelType(tipo)) {
        return { error: "No tiene permisos para cancelar esta solicitud." };
      }
      if (session.role !== "ADMINISTRADOR" && solicitud.solicitanteId !== session.userId) {
        return { error: "No tiene permisos para cancelar esta solicitud." };
      }
      if (solicitud.estado !== "PENDIENTE") {
        return { error: "Solo se pueden cancelar solicitudes pendientes." };
      }
      const actualizada = await prisma.solicitudCaja.updateMany({
        where: { id, estado: "PENDIENTE" },
        data: {
          estado: "CANCELADA",
          motivoRechazo: motivo ?? "Cancelada por el solicitante",
          fechaResolucion: new Date(),
        },
      });
      if (actualizada.count === 0) {
        return { error: "La solicitud ya fue resuelta o modificada concurrentemente." };
      }
      revalidatePath("/solicitudes");
      revalidatePath("/caja");
      return { success: true };
    }

    return { error: "Tipo de solicitud no especificado." };
  } catch (error: unknown) {
    console.error("Error en cancelarSolicitudUnificada:", error);
    return {
      error:
        error instanceof Error
          ? error.message
          : "Error al cancelar la solicitud.",
    };
  }
}
