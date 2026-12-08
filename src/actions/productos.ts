"use server";

import { z } from "zod";
import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/prisma";
import { getSession } from "@/lib/auth.server";
import { saveFile } from "@/lib/upload";
import { MotivoEstadoProducto, Prisma } from "@prisma/client";
import { requirePermission } from "@/lib/auth-permissions";
import {
  ProductoBusinessError,
  ejecutarReposicionEscrituras,
  failBusiness,
  pagoSchema,
  validarReposicion,
} from "@/lib/reposicion";
import { registrarMovimiento } from "@/lib/movimiento-producto";
import { evaluarYNotificarStock } from "@/lib/stock-notifications";
import {
  ajusteIndividualSchema,
  ajusteMasivoSchema,
  calcularNuevoPrecio,
  calcularComparacionProducto,
  type CalculoPrecioItem,
} from "@/lib/ajuste-precios";
import { crearSolicitudPrecio } from "@/actions/solicitudes-precio";
import { crearSolicitudEdicionProducto } from "@/actions/solicitudes-edicion-producto";

const productoSchema = z.object({
  nombre: z.string().min(2, "El nombre del producto debe tener al menos 2 caracteres"),
  marca: z.string().optional().nullable(),
  codigo: z.string().optional().nullable(),
  imagen: z.string().optional().nullable(),
  categoriaId: z.number().int().positive("Seleccione una categoría válida"),
  proveedorId: z.number().int().positive("Seleccione un proveedor válido"),
  precioCompra: z.number().positive("El precio de compra debe ser mayor a 0"),
  precioVenta: z.number().positive("El precio de venta debe ser mayor a 0"),
  cantidad: z.number().int().nonnegative("La cantidad no puede ser negativa"),
  stockMinimo: z.number().int().nonnegative("El stock mínimo no puede ser negativo"),
  origenPago: z
    .enum(["EFECTIVO_CAJA", "TRANSFERENCIA_BANCARIA", "CUENTA_CORRIENTE_PROVEEDOR", "FONDOS_EXTERNOS"])
    .default("EFECTIVO_CAJA"),
  pagos: z.array(pagoSchema).optional(),
});

/**
 * Esquema de edición pura (D4): sin cantidad/pagos/origenPago.
 * La reposición de stock pasa por SolicitudReposicion, no por updateProducto.
 */
const productoEditSchema = z.object({
  nombre: z.string().min(2, "El nombre del producto debe tener al menos 2 caracteres"),
  marca: z.string().optional().nullable(),
  codigo: z.string().optional().nullable(),
  imagen: z.string().optional().nullable(),
  categoriaId: z.number().int().positive("Seleccione una categoría válida"),
  proveedorId: z.number().int().positive("Seleccione un proveedor válido"),
  precioCompra: z.number().positive("El precio de compra debe ser mayor a 0").optional(),
  precioVenta: z.number().positive("El precio de venta debe ser mayor a 0").optional(),
  stockMinimo: z.number().int().nonnegative("El stock mínimo no puede ser negativo"),
});

const REPOSICION_TECHNICAL_ERROR =
  "No se pudo registrar la reposición. Intentá nuevamente.";

const EXPECTED_PRODUCT_PERMISSION_ERRORS = new Set([
  "No autenticado.",
  "Usuario inactivo o no encontrado.",
  "Rol inactivo o sin permisos vigentes.",
  "No tiene permisos para realizar esta acción.",
]);

async function requireProductoPermission(permission: string) {
  try {
    return await requirePermission(permission, await getSession());
  } catch (error) {
    if (
      error instanceof Error &&
      EXPECTED_PRODUCT_PERMISSION_ERRORS.has(error.message)
    ) {
      failBusiness(error.message);
    }
    throw error;
  }
}

function productoActionError(error: unknown) {
  return error instanceof ProductoBusinessError
    ? error.message
    : REPOSICION_TECHNICAL_ERROR;
}

/**
 * Obtener todos los productos con filtros de búsqueda y paginación
 */
export async function getProductos(
  query: string = "",
  categoriaId?: number,
  activo?: boolean
) {
  await requirePermission("productos.ver", await getSession());
  try {
    const whereClause: Prisma.ProductoWhereInput = {};

    if (activo !== undefined) {
      whereClause.activo = activo;
    }

    if (query) {
      whereClause.OR = [
        { nombre: { contains: query, mode: "insensitive" } },
        { marca: { contains: query, mode: "insensitive" } },
        { codigo: { contains: query, mode: "insensitive" } },
        { categoria: { nombre: { contains: query, mode: "insensitive" } } },
        { proveedor: { nombre: { contains: query, mode: "insensitive" } } },
      ];
    }

    if (categoriaId && categoriaId > 0) {
      whereClause.categoriaId = categoriaId;
    }

    return await prisma.producto.findMany({
      where: whereClause,
      include: {
        categoria: true,
        proveedor: true,
      },
      orderBy: {
        nombre: "asc",
      },
    });
  } catch (error) {
    console.error("Error en getProductos:", error);
    return [];
  }
}

/**
 * Crear un nuevo producto en el catálogo
 */
export async function createProducto(formData: FormData) {
  try {
    const session = await requireProductoPermission("productos.crear");

    const rawData = {
      nombre: formData.get("nombre") as string,
      marca: formData.get("marca") as string || null,
      codigo: formData.get("codigo") as string || null,
      imagen: formData.get("imagen") as string || null,
      categoriaId: Number(formData.get("categoriaId")),
      proveedorId: Number(formData.get("proveedorId")),
      precioCompra: Number(formData.get("precioCompra")),
      precioVenta: Number(formData.get("precioVenta")),
      cantidad: Number(formData.get("cantidad")),
      stockMinimo: Number(formData.get("stockMinimo")),
      origenPago: (formData.get("origenPago") as string) || "EFECTIVO_CAJA",
      pagos: formData.get("pagos") ? JSON.parse(formData.get("pagos") as string) : undefined,
    };

    // Handle file upload if present
    const file = formData.get("imagenFile") as File | null;
    if (file && file.size > 0) {
      const imageUrl = await saveFile(file);
      rawData.imagen = imageUrl;
    }

    const validation = productoSchema.safeParse(rawData);
    if (!validation.success) {
      failBusiness(validation.error.errors[0].message);
    }

    const pagos = validation.data.pagos;

    const transactionResult = await prisma.$transaction(async (tx) => {
      // Validaciones financieras (distribución, caja, banco) ANTES del write del producto.
      const reposicionValidada = validation.data.cantidad > 0
        ? await validarReposicion(tx, {
            cantidad: validation.data.cantidad,
            costoUnitario: validation.data.precioCompra,
            origenPago: validation.data.origenPago,
            pagos,
          })
        : null;

      // 1. Crear producto
      const p = await tx.producto.create({
        data: {
          nombre: validation.data.nombre,
          marca: validation.data.marca,
          codigo: validation.data.codigo,
          imagen: validation.data.imagen,
          categoriaId: validation.data.categoriaId,
          proveedorId: validation.data.proveedorId,
          precioCompra: validation.data.precioCompra,
          precioVenta: validation.data.precioVenta,
          cantidad: validation.data.cantidad,
          stockMinimo: validation.data.stockMinimo,
          activo: true,
        },
      });

      // 2. Si se inicializa con stock > 0, registrar compra contable y egreso de caja
      let cajaMovimientoCreado = false;
      let bancoMovimientoCreado = false;
      let compraId: number | undefined;
      if (validation.data.cantidad > 0 && reposicionValidada) {
        const resultado = await ejecutarReposicionEscrituras(
          tx,
          reposicionValidada,
          {
            productoId: p.id,
            nombreProducto: validation.data.nombre,
            cantidad: validation.data.cantidad,
            costoUnitario: validation.data.precioCompra,
            proveedorId: validation.data.proveedorId,
            origenPago: validation.data.origenPago,
            pagos,
            usuarioId: session.userId,
            descripcionPrefijo: `Stock inicial de '${validation.data.nombre}'`,
          }
        );
        cajaMovimientoCreado = resultado.cajaMovimientoCreado;
        bancoMovimientoCreado = resultado.bancoMovimientoCreado;
        compraId = resultado.compraId;
      }

      // Audit: register stock creation movement
      if (validation.data.cantidad > 0) {
        await registrarMovimiento(tx, {
          productoId: p.id,
          tipo: "COMPRA",
          cantidadAnterior: 0,
          cantidadNueva: validation.data.cantidad,
          compraId,
          motivo: `Stock inicial de '${validation.data.nombre}'`,
          usuarioId: session.userId,
        });
      }

      return { producto: p, cajaMovimientoCreado, bancoMovimientoCreado };
    });

    revalidatePath("/productos");
    if (transactionResult.cajaMovimientoCreado || transactionResult.bancoMovimientoCreado) {
      revalidatePath("/caja");
    }
    return { success: true, producto: transactionResult.producto };
  } catch (error: unknown) {
    console.error("Error en createProducto:", error);
    return { error: productoActionError(error) };
  }
}

/**
 * Modificar un producto — edición pura (D4): nunca modifica stock ni
 * genera movimientos financieros. La reposición pasa por SolicitudReposicion.
 */
export async function updateProducto(id: number, formData: FormData) {
  try {
    const session = await requireProductoPermission("productos.editar");

    const rawPrecioCompra = formData.get("precioCompra");
    const rawPrecioVenta = formData.get("precioVenta");
    const precioCompra =
      rawPrecioCompra !== null &&
      rawPrecioCompra !== "" &&
      !Number.isNaN(Number(rawPrecioCompra))
        ? Number(rawPrecioCompra)
        : undefined;
    const precioVenta =
      rawPrecioVenta !== null &&
      rawPrecioVenta !== "" &&
      !Number.isNaN(Number(rawPrecioVenta))
        ? Number(rawPrecioVenta)
        : undefined;

    const rawData = {
      nombre: formData.get("nombre") as string,
      marca: (formData.get("marca") as string) || null,
      codigo: (formData.get("codigo") as string) || null,
      imagen: (formData.get("imagen") as string) || null,
      categoriaId: Number(formData.get("categoriaId")),
      proveedorId: Number(formData.get("proveedorId")),
      precioCompra,
      precioVenta,
      stockMinimo: Number(formData.get("stockMinimo")),
    };

    // Handle file upload if present
    const file = formData.get("imagenFile") as File | null;
    if (session.role === "ADMINISTRADOR" && file && file.size > 0) {
      // Delete old image if exists
      // Reemplazo seguro: conservar imagen previa para no afectar compartidos
      const imageUrl = await saveFile(file);
      rawData.imagen = imageUrl;
    }

    const validation = productoEditSchema.safeParse(rawData);
    if (!validation.success) {
      failBusiness(validation.error.errors[0].message);
    }

    if (session.role !== "ADMINISTRADOR" && session.role !== "ENCARGADO_STOCK") {
      failBusiness("No tiene permisos para editar productos.");
    }

    if (session.role === "ENCARGADO_STOCK") {
      const request = await crearSolicitudEdicionProducto({
        productoId: id,
        nombre: validation.data.nombre,
        marca: validation.data.marca ?? null,
        categoriaId: validation.data.categoriaId,
        proveedorId: validation.data.proveedorId,
        stockMinimo: validation.data.stockMinimo,
        motivo: (formData.get("motivo") as string | null) ?? undefined,
      });
      return request.error ? { error: request.error } : { success: true, esSolicitud: true, solicitudId: request.solicitudId };
    }

    const producto = await prisma.$transaction(async (tx) => {
      // Obtener producto antes de la modificación
      const productoPrevio = await tx.producto.findUnique({
        where: { id },
      });

      if (!productoPrevio) {
        failBusiness("Producto no encontrado");
      }

      // 1. Modificar producto en BD — el stock se mantiene (edit-only, D4)
      const productoActualizado = await tx.producto.update({
        where: { id },
        data: {
          nombre: validation.data.nombre,
          marca: validation.data.marca,
          codigo: validation.data.codigo,
          imagen: validation.data.imagen,
          categoriaId: validation.data.categoriaId,
          proveedorId: validation.data.proveedorId,
          precioCompra: validation.data.precioCompra ?? productoPrevio.precioCompra,
          precioVenta: validation.data.precioVenta ?? productoPrevio.precioVenta,
          cantidad: productoPrevio.cantidad,
          stockMinimo: validation.data.stockMinimo,
        },
      });

      // Audit: compute field changes and register edit movement
      const cambios: Array<{ campo: string; anterior: unknown; nuevo: unknown }> = [];
      for (const [key, value] of Object.entries(validation.data)) {
        if (value === undefined) continue;
        const prev = productoPrevio[key as keyof typeof productoPrevio];
        if (prev !== value) {
          cambios.push({ campo: key, anterior: prev, nuevo: value });
        }
      }

      if (cambios.length > 0) {
        await registrarMovimiento(tx, {
          productoId: id,
          tipo: "EDICION",
          cantidadAnterior: productoPrevio.cantidad,
          cantidadNueva: productoPrevio.cantidad,
          motivo: "Edición de producto",
          cambios,
          usuarioId: session.userId,
        });
      }

      return productoActualizado;
    });

    revalidatePath("/productos");
    return { success: true, producto };
  } catch (error: unknown) {
    console.error("Error en updateProducto:", error);
    return { error: productoActionError(error) };
  }
}

/**
 * Dar de baja un producto (soft-delete con historial)
 * - Permite inactivar aunque tenga stock
 * - No modifica el stock
 * - No crea movimientos de inventario
 * - Registra historial de cambio de estado
 */
export async function darBajaProducto(
  id: number,
  motivo: MotivoEstadoProducto,
  observacion?: string
) {
  const session = await requirePermission("productos.estado", await getSession());
  if (session.role !== "ADMINISTRADOR") {
    return { error: "El personal no administrador debe solicitar el cambio de estado para aprobación." };
  }

  // Validar motivo
  const motivosValidos = Object.values(MotivoEstadoProducto);
  if (!motivosValidos.includes(motivo)) {
    throw new Error("Motivo inválido.");
  }

  // Validar observación obligatoria cuando motivo es OTRO
  if (motivo === "OTRO" && (!observacion || observacion.trim().length === 0)) {
    throw new Error("La observación es obligatoria cuando el motivo es 'Otro'.");
  }

  try {
    const result = await prisma.$transaction(async (tx) => {
      // 1. Obtener producto actual
      const producto = await tx.producto.findUnique({ where: { id } });
      if (!producto) {
        throw new Error("Producto no encontrado.");
      }
      if (!producto.activo) {
        throw new Error("El producto ya está inactivo.");
      }

      // 2. Registrar historial de cambio de estado
      await tx.historialEstado.create({
        data: {
          productoId: id,
          estadoAnterior: "ACTIVO",
          estadoNuevo: "INACTIVO",
          motivo,
          observacion: observacion?.trim() || null,
          usuarioId: session.userId,
        },
      });

      // 3. Desactivar producto (sin modificar stock)
      const p = await tx.producto.update({
        where: { id },
        data: { activo: false },
      });

      return p;
    });

    revalidatePath("/productos");
    return { success: true, producto: result };
  } catch (error: unknown) {
    console.error("Error en darBajaProducto:", error);
    return { error: error instanceof Error ? error.message : "Error al dar de baja el producto" };
  }
}

/**
 * Reactivar un producto inactivo (con historial)
 * - Solo puede reactivar un producto que esté inactivo
 * - Registra historial de cambio de estado
 */
export async function reactivarProducto(id: number, observacion?: string) {
  const session = await requirePermission("productos.estado", await getSession());
  if (session.role !== "ADMINISTRADOR") {
    return { error: "El personal no administrador debe solicitar el cambio de estado para aprobación." };
  }

  try {
    const result = await prisma.$transaction(async (tx) => {
      // 1. Obtener producto actual
      const producto = await tx.producto.findUnique({ where: { id } });
      if (!producto) {
        throw new Error("Producto no encontrado.");
      }
      if (producto.activo) {
        throw new Error("El producto ya está activo.");
      }

      // 2. Registrar historial de cambio de estado
      await tx.historialEstado.create({
        data: {
          productoId: id,
          estadoAnterior: "INACTIVO",
          estadoNuevo: "ACTIVO",
          motivo: "REACTIVACION",
          observacion: observacion?.trim() || null,
          usuarioId: session.userId,
        },
      });

      // 3. Reactivar producto
      const p = await tx.producto.update({
        where: { id },
        data: { activo: true },
      });

      return p;
    });

    revalidatePath("/productos");
    return { success: true, producto: result };
  } catch (error: unknown) {
    console.error("Error en reactivarProducto:", error);
    return { error: error instanceof Error ? error.message : "Error al reactivar el producto" };
  }
}

/**
 * Obtener historial de estados de un producto
 */
export async function getHistorialEstado(productoId: number) {
  await requirePermission("productos.historial", await getSession());
  try {
    const historial = await prisma.historialEstado.findMany({
      where: { productoId },
      include: {
        usuario: {
          select: { id: true, username: true, nombreCompleto: true },
        },
      },
      orderBy: { fecha: "desc" },
    });

    return historial;
  } catch (error) {
    console.error("Error en getHistorialEstado:", error);
    return [];
  }
}

/**
 * Obtener movimientos de stock de un producto
 */
export async function getMovimientosProducto(productoId: number) {
  await requirePermission("productos.historial", await getSession());
  try {
    const movimientos = await prisma.movimientoProducto.findMany({
      where: { productoId },
      include: {
        usuario: {
          select: { id: true, username: true, nombreCompleto: true },
        },
      },
      orderBy: { createdAt: "desc" },
    });
    return movimientos;
  } catch (error) {
    console.error("Error en getMovimientosProducto:", error);
    return [];
  }
}

/**
 * Asignar marcas automáticamente a productos existentes basándose en el nombre.
 * Crea marcas nuevas si no existen.
 */
export async function asignarMarcasAutomaticamente() {
  await requirePermission("productos.marcas", await getSession());

  // Reglas de asignación: marca → palabras clave en el nombre
  const reglas: { marca: string; keywords: string[] }[] = [
    { marca: "Honda", keywords: ["honda", "cg 150", "cg150"] },
    { marca: "Yamaha", keywords: ["yamaha", "fz16", "fz 16"] },
    { marca: "Suzuki", keywords: ["suzuki", "rm500", "rm 500"] },
    { marca: "Bajaj", keywords: ["rouser", "ns200", "ns 200"] },
    { marca: "Pirelli", keywords: ["pirelli"] },
    { marca: "Motul", keywords: ["motul"] },
    { marca: "AGM", keywords: ["agm"] },
  ];

  try {
    const productos = await prisma.producto.findMany({
      where: { marcaId: null },
    });

    let asignados = 0;
    let marcasCreadas = 0;

    for (const producto of productos) {
      const nombreLower = producto.nombre.toLowerCase();

      for (const regla of reglas) {
        const coincide = regla.keywords.some(kw => nombreLower.includes(kw));
        if (coincide) {
          // Buscar o crear la marca
          let marca = await prisma.marca.findFirst({
            where: { nombre: regla.marca },
          });

          if (!marca) {
            marca = await prisma.marca.create({
              data: { nombre: regla.marca, activo: true },
            });
            marcasCreadas++;
          }

          // Asignar marca al producto
          await prisma.producto.update({
            where: { id: producto.id },
            data: {
              marcaId: marca.id,
              marca: marca.nombre,
            },
          });

          asignados++;
          break; // Solo una marca por producto
        }
      }
    }

    revalidatePath("/productos");
    return {
      success: true,
      asignados,
      marcasCreadas,
      total: productos.length,
    };
  } catch (error: unknown) {
    console.error("Error en asignarMarcasAutomaticamente:", error);
    return { error: error instanceof Error ? error.message : "Error al asignar marcas" };
  }
}

/**
 * Restar stock de un producto con auditoría.
 * Registra el movimiento en historial de estados.
 */
export async function restarStock(
  productoId: number,
  cantidad: number,
  motivo: string,
  observacion?: string
) {
  const session = await requirePermission("productos.restar_stock", await getSession());

  if (!Number.isInteger(productoId) || productoId <= 0) {
    throw new Error("El ID del producto debe ser un número entero válido.");
  }
  if (!Number.isInteger(cantidad)) {
    throw new Error("La cantidad debe ser un número entero válido.");
  }
  if (cantidad <= 0) {
    throw new Error("La cantidad debe ser mayor a 0.");
  }

  try {
    const result = await prisma.$transaction(async (tx) => {
      // Atomic decrement — only succeeds when cantidad >= requested amount
      const updateResult = await tx.producto.updateMany({
        where: { id: productoId, cantidad: { gte: cantidad } },
        data: { cantidad: { decrement: cantidad } },
      });

      if (updateResult.count === 0) {
        // Determine why: not found, inactive, or insufficient stock
        const producto = await tx.producto.findUnique({ where: { id: productoId } });
        if (!producto) {
          throw new Error("Producto no encontrado.");
        }
        if (!producto.activo) {
          throw new Error("Producto inactivo.");
        }
        throw new Error(
          `Stock insuficiente. Stock actual: ${producto.cantidad} unidades.`
        );
      }

      // Re-read for historial values (safe inside single transaction)
      const producto = await tx.producto.findUnique({ where: { id: productoId } });
      const stockNuevo = producto!.cantidad;
      const stockAnterior = stockNuevo + cantidad;

      // Registrar en historial de estados
      await tx.historialEstado.create({
        data: {
          productoId,
          estadoAnterior: "ACTIVO",
          estadoNuevo: "ACTIVO",
          motivo: "OTRO",
          observacion: `[RESTAR STOCK] Motivo: ${motivo}. Cantidad descontada: ${cantidad}. Stock anterior: ${stockAnterior}. Stock nuevo: ${stockNuevo}${observacion ? `. Observación: ${observacion}` : ""}`,
          usuarioId: session.userId,
        },
      });

      // Audit: register manual stock reduction
      await registrarMovimiento(tx, {
        productoId,
        tipo: "RESTA_MANUAL",
        cantidadAnterior: stockAnterior,
        cantidadNueva: stockNuevo,
        motivo,
        observacion,
        usuarioId: session.userId,
      });

      return { stockAnterior, stockNuevo };
    });

    revalidatePath("/productos");

    // Evaluar stock y crear notificaciones (fuera de la transacción)
    await evaluarYNotificarStock({
      productoId,
      cantidadAnterior: result.stockAnterior,
      cantidadNueva: result.stockNuevo,
      usuarioId: session.userId,
      usuarioNombre: session.username,
      tipoMovimiento: "RESTA_MANUAL",
      motivo,
    });

    return {
      success: true,
      stockAnterior: result.stockAnterior,
      stockNuevo: result.stockNuevo,
    };
  } catch (error: unknown) {
    console.error("Error en restarStock:", error);
    return { error: error instanceof Error ? error.message : "Error al restar stock" };
  }
}

/* ────────────────────── Ajuste de Precios ────────────────────── */

/**
 * Ajuste individual de precios de un producto (compra, venta o ambos)
 */
export async function ajustarPrecioIndividual(inputData: unknown) {
  const session = await requirePermission("productos.editar", await getSession());

  const validation = ajusteIndividualSchema.safeParse(inputData);
  if (!validation.success) {
    return { error: validation.error.errors[0].message };
  }

  const {
    productoId,
    ajustarCompra,
    ajustarVenta,
    metodoCompra,
    valorCompra,
    metodoVenta,
    valorVenta,
    redondeo,
    motivo,
  } = validation.data;

  // Si el usuario no es ADMINISTRADOR, generar Solicitud de Cambio de Precio
  if (session.role !== "ADMINISTRADOR") {
    const producto = await prisma.producto.findUnique({
      where: { id: productoId },
    });
    if (!producto) {
      return { error: "Producto no encontrado." };
    }

    const nuevoPrecioCompra = ajustarCompra && metodoCompra && valorCompra !== undefined
      ? calcularNuevoPrecio(producto.precioCompra, metodoCompra, valorCompra, redondeo)
      : producto.precioCompra;

    const nuevoPrecioVenta = ajustarVenta && metodoVenta && valorVenta !== undefined
      ? calcularNuevoPrecio(producto.precioVenta, metodoVenta, valorVenta, redondeo)
      : producto.precioVenta;

    const res = await crearSolicitudPrecio({
      productoId,
      nuevoPrecioCompra: ajustarCompra ? nuevoPrecioCompra : undefined,
      nuevoPrecioVenta: ajustarVenta ? nuevoPrecioVenta : undefined,
      motivo,
    });

    if (res.error) {
      return { error: res.error };
    }

    return {
      success: true,
      esSolicitud: true,
      solicitudId: res.solicitudId,
      nuevoPrecioCompra,
      nuevoPrecioVenta,
    };
  }

  try {
    const result = await prisma.$transaction(async (tx) => {
      const producto = await tx.producto.findUnique({
        where: { id: productoId },
      });

      if (!producto) {
        throw new Error("Producto no encontrado.");
      }

      const nuevoPrecioCompra = ajustarCompra && metodoCompra && valorCompra !== undefined
        ? calcularNuevoPrecio(producto.precioCompra, metodoCompra, valorCompra, redondeo)
        : producto.precioCompra;

      const nuevoPrecioVenta = ajustarVenta && metodoVenta && valorVenta !== undefined
        ? calcularNuevoPrecio(producto.precioVenta, metodoVenta, valorVenta, redondeo)
        : producto.precioVenta;

      if (nuevoPrecioCompra <= 0) {
        throw new Error("El nuevo precio de compra debe ser mayor a 0.");
      }
      if (nuevoPrecioVenta <= 0) {
        throw new Error("El nuevo precio de venta debe ser mayor a 0.");
      }

      const preciosAfectados = ajustarCompra && ajustarVenta
        ? "AMBOS"
        : ajustarCompra
        ? "SOLO_COMPRA"
        : "SOLO_VENTA";

      // 1. Actualizar producto
      const productoActualizado = await tx.producto.update({
        where: { id: productoId },
        data: {
          precioCompra: nuevoPrecioCompra,
          precioVenta: nuevoPrecioVenta,
        },
      });

      // 2. Registrar operación de ajuste
      const ajuste = await tx.ajustePrecio.create({
        data: {
          tipoAjuste: metodoVenta || metodoCompra || "VALOR_DIRECTO",
          valor: valorVenta ?? valorCompra ?? null,
          preciosAfectados,
          redondeo,
          motivo,
          usuarioId: session.userId,
          cantidadProductos: 1,
          esMasivo: false,
          detalles: {
            create: [
              {
                productoId,
                precioCompraAnterior: producto.precioCompra,
                precioCompraNuevo: nuevoPrecioCompra,
                precioVentaAnterior: producto.precioVenta,
                precioVentaNuevo: nuevoPrecioVenta,
              },
            ],
          },
        },
      });

      // 3. Registrar auditoría en MovimientoProducto
      const cambios: Array<{ campo: string; anterior: unknown; nuevo: unknown }> = [];
      if (producto.precioCompra !== nuevoPrecioCompra) {
        cambios.push({
          campo: "precioCompra",
          anterior: producto.precioCompra,
          nuevo: nuevoPrecioCompra,
        });
      }
      if (producto.precioVenta !== nuevoPrecioVenta) {
        cambios.push({
          campo: "precioVenta",
          anterior: producto.precioVenta,
          nuevo: nuevoPrecioVenta,
        });
      }

      if (cambios.length > 0) {
        await registrarMovimiento(tx, {
          productoId,
          tipo: "EDICION",
          cantidadAnterior: producto.cantidad,
          cantidadNueva: producto.cantidad,
          motivo: `Ajuste de precio: ${motivo}`,
          cambios,
          usuarioId: session.userId,
        });
      }

      return { producto: productoActualizado, ajusteId: ajuste.id };
    });

    revalidatePath("/productos");
    return { success: true, producto: result.producto, ajusteId: result.ajusteId };
  } catch (error: unknown) {
    console.error("Error en ajustarPrecioIndividual:", error);
    return { error: error instanceof Error ? error.message : "Error al ajustar el precio" };
  }
}

/**
 * Previsualización en tiempo real para ajuste masivo de precios (No modifica BD)
 */
export async function previewAjustePreciosMasivo(inputData: unknown) {
  await requirePermission("productos.ver", await getSession());

  const validation = ajusteMasivoSchema.safeParse(inputData);
  if (!validation.success) {
    return { error: validation.error.errors[0].message };
  }

  const data = validation.data;
  const { filtros, redondeo } = data;

  const ajustarCompraFinal = data.ajustarCompra ?? (data.preciosAfectados === "SOLO_COMPRA" || data.preciosAfectados === "AMBOS");
  const ajustarVentaFinal = data.ajustarVenta ?? (data.preciosAfectados === "SOLO_VENTA" || data.preciosAfectados === "AMBOS");
  const metodoCompraFinal = data.metodoCompra ?? data.tipoAjuste ?? "PORCENTAJE";
  const valorCompraFinal = data.valorCompra ?? data.valorAjuste ?? 0;
  const metodoVentaFinal = data.metodoVenta ?? data.tipoAjuste ?? "PORCENTAJE";
  const valorVentaFinal = data.valorVenta ?? data.valorAjuste ?? 0;

  try {
    const whereClause: Prisma.ProductoWhereInput = {};

    if (filtros.estado === "activos") {
      whereClause.activo = true;
    } else if (filtros.estado === "inactivos") {
      whereClause.activo = false;
    }

    if (filtros.categoriaId && filtros.categoriaId !== "all") {
      whereClause.categoriaId = filtros.categoriaId;
    }

    if (filtros.proveedorId && filtros.proveedorId !== "all") {
      whereClause.proveedorId = filtros.proveedorId;
    }

    if (filtros.marca && filtros.marca !== "all") {
      whereClause.marca = { equals: filtros.marca, mode: "insensitive" };
    }

    if (filtros.productoIds && filtros.productoIds.length > 0) {
      whereClause.id = { in: filtros.productoIds };
    }

    const productos = await prisma.producto.findMany({
      where: whereClause,
      include: {
        categoria: true,
        proveedor: true,
      },
      orderBy: { nombre: "asc" },
    });

    const items: CalculoPrecioItem[] = [];
    let erroresCalculo = 0;

    for (const p of productos) {
      let nuevoPrecioCompra = p.precioCompra;
      let nuevoPrecioVenta = p.precioVenta;

      if (ajustarCompraFinal && valorCompraFinal !== 0) {
        nuevoPrecioCompra = calcularNuevoPrecio(p.precioCompra, metodoCompraFinal, valorCompraFinal, redondeo);
      }

      if (ajustarVentaFinal && valorVentaFinal !== 0) {
        nuevoPrecioVenta = calcularNuevoPrecio(p.precioVenta, metodoVentaFinal, valorVentaFinal, redondeo);
      }

      if (nuevoPrecioCompra <= 0 || nuevoPrecioVenta <= 0) {
        erroresCalculo++;
      }

      items.push(
        calcularComparacionProducto({
          productoId: p.id,
          nombre: p.nombre,
          codigo: p.codigo,
          marca: p.marca,
          categoria: p.categoria?.nombre,
          proveedor: p.proveedor?.nombre,
          precioCompraActual: p.precioCompra,
          precioVentaActual: p.precioVenta,
          nuevoPrecioCompra,
          nuevoPrecioVenta,
        })
      );
    }

    return {
      success: true,
      items,
      totalProductos: items.length,
      hayErroresCalculo: erroresCalculo > 0,
      mensajeErrorCalculo: erroresCalculo > 0
        ? `${erroresCalculo} producto(s) resultarán con precio menor o igual a $0.`
        : undefined,
    };
  } catch (error: unknown) {
    console.error("Error en previewAjustePreciosMasivo:", error);
    return { error: error instanceof Error ? error.message : "Error al previsualizar ajuste masivo" };
  }
}

/**
 * Ejecución del ajuste masivo de precios (Atómico y transaccional)
 */
export async function ajustarPreciosMasivo(inputData: unknown) {
  const session = await requirePermission("productos.editar", await getSession());

  const validation = ajusteMasivoSchema.safeParse(inputData);
  if (!validation.success) {
    return { error: validation.error.errors[0].message };
  }

  const data = validation.data;
  const { filtros, redondeo, motivo } = data;

  const ajustarCompraFinal = data.ajustarCompra ?? (data.preciosAfectados === "SOLO_COMPRA" || data.preciosAfectados === "AMBOS");
  const ajustarVentaFinal = data.ajustarVenta ?? (data.preciosAfectados === "SOLO_VENTA" || data.preciosAfectados === "AMBOS");
  const metodoCompraFinal = data.metodoCompra ?? data.tipoAjuste ?? "PORCENTAJE";
  const valorCompraFinal = data.valorCompra ?? data.valorAjuste ?? 0;
  const metodoVentaFinal = data.metodoVenta ?? data.tipoAjuste ?? "PORCENTAJE";
  const valorVentaFinal = data.valorVenta ?? data.valorAjuste ?? 0;

  try {
    const result = await prisma.$transaction(
      async (tx) => {
        const whereClause: Prisma.ProductoWhereInput = {};

        if (filtros.estado === "activos") {
          whereClause.activo = true;
        } else if (filtros.estado === "inactivos") {
          whereClause.activo = false;
        }

        if (filtros.categoriaId && filtros.categoriaId !== "all") {
          whereClause.categoriaId = filtros.categoriaId;
        }

        if (filtros.proveedorId && filtros.proveedorId !== "all") {
          whereClause.proveedorId = filtros.proveedorId;
        }

        if (filtros.marca && filtros.marca !== "all") {
          whereClause.marca = { equals: filtros.marca, mode: "insensitive" };
        }

        if (filtros.productoIds && filtros.productoIds.length > 0) {
          whereClause.id = { in: filtros.productoIds };
        }

        // 1. Obtener productos frescos desde la base de datos
        const productos = await tx.producto.findMany({
          where: whereClause,
        });

        if (productos.length === 0) {
          throw new Error("No se encontraron productos que coincidan con los filtros seleccionados.");
        }

        // 2. Validar y calcular precios para todos los productos
        const detallesAjuste: Array<{
          productoId: number;
          precioCompraAnterior: number;
          precioCompraNuevo: number;
          precioVentaAnterior: number;
          precioVentaNuevo: number;
        }> = [];

        for (const p of productos) {
          let nuevoPrecioCompra = p.precioCompra;
          let nuevoPrecioVenta = p.precioVenta;

          if (ajustarCompraFinal && valorCompraFinal !== 0) {
            nuevoPrecioCompra = calcularNuevoPrecio(p.precioCompra, metodoCompraFinal, valorCompraFinal, redondeo);
          }

          if (ajustarVentaFinal && valorVentaFinal !== 0) {
            nuevoPrecioVenta = calcularNuevoPrecio(p.precioVenta, metodoVentaFinal, valorVentaFinal, redondeo);
          }

          if (nuevoPrecioCompra <= 0) {
            throw new Error(
              `El ajuste genera un precio de compra inválido ($${nuevoPrecioCompra}) para '${p.nombre}' (ID: ${p.id}).`
            );
          }
          if (nuevoPrecioVenta <= 0) {
            throw new Error(
              `El ajuste genera un precio de venta inválido ($${nuevoPrecioVenta}) para '${p.nombre}' (ID: ${p.id}).`
            );
          }

          detallesAjuste.push({
            productoId: p.id,
            precioCompraAnterior: p.precioCompra,
            precioCompraNuevo: nuevoPrecioCompra,
            precioVentaAnterior: p.precioVenta,
            precioVentaNuevo: nuevoPrecioVenta,
          });
        }

        // 3. Crear cabecera de AjustePrecio
        const tipoAjusteHeader = data.tipoAjuste ?? (ajustarCompraFinal && ajustarVentaFinal ? `${metodoCompraFinal}_Y_${metodoVentaFinal}` : ajustarCompraFinal ? metodoCompraFinal : metodoVentaFinal);
        const valorHeader = data.valorAjuste ?? (ajustarVentaFinal ? valorVentaFinal : valorCompraFinal);
        const preciosAfectadosHeader = data.preciosAfectados ?? (ajustarCompraFinal && ajustarVentaFinal ? "AMBOS" : ajustarCompraFinal ? "SOLO_COMPRA" : "SOLO_VENTA");

        const ajuste = await tx.ajustePrecio.create({
          data: {
            tipoAjuste: tipoAjusteHeader,
            valor: valorHeader,
            preciosAfectados: preciosAfectadosHeader,
            filtros: filtros as unknown as Prisma.InputJsonValue,
            redondeo,
            motivo,
            usuarioId: session.userId,
            cantidadProductos: productos.length,
            esMasivo: true,
            detalles: {
              create: detallesAjuste,
            },
          },
        });

        // 4. Actualizar productos concurrentemente en la BD
        await Promise.all(
          detallesAjuste.map((d) =>
            tx.producto.update({
              where: { id: d.productoId },
              data: {
                precioCompra: d.precioCompraNuevo,
                precioVenta: d.precioVentaNuevo,
              },
            })
          )
        );

        // 5. Construir registros de auditoría y guardarlos en una sola operación en lote (createMany)
        const movimientosData: Prisma.MovimientoProductoCreateManyInput[] = [];

        for (const d of detallesAjuste) {
          const cambios: Array<{ campo: string; anterior: unknown; nuevo: unknown }> = [];
          if (d.precioCompraAnterior !== d.precioCompraNuevo) {
            cambios.push({
              campo: "precioCompra",
              anterior: d.precioCompraAnterior,
              nuevo: d.precioCompraNuevo,
            });
          }
          if (d.precioVentaAnterior !== d.precioVentaNuevo) {
            cambios.push({
              campo: "precioVenta",
              anterior: d.precioVentaAnterior,
              nuevo: d.precioVentaNuevo,
            });
          }

          if (cambios.length > 0) {
            const prod = productos.find((p) => p.id === d.productoId);
            movimientosData.push({
              productoId: d.productoId,
              usuarioId: session.userId,
              tipo: "EDICION",
              cantidadAnterior: prod?.cantidad ?? 0,
              cantidadNueva: prod?.cantidad ?? 0,
              motivo: `Ajuste masivo #${ajuste.id}: ${motivo}`,
              cambios: (cambios as unknown as Prisma.InputJsonValue) ?? undefined,
            });
          }
        }

        if (movimientosData.length > 0) {
          await tx.movimientoProducto.createMany({
            data: movimientosData,
          });
        }

        return { totalModificados: productos.length, ajusteId: ajuste.id };
      },
      {
        timeout: 30000,
        maxWait: 5000,
      }
    );

    revalidatePath("/productos");
    return {
      success: true,
      totalModificados: result.totalModificados,
      ajusteId: result.ajusteId,
    };
  } catch (error: unknown) {
    console.error("Error en ajustarPreciosMasivo:", error);
    return { error: error instanceof Error ? error.message : "Error al aplicar ajuste masivo" };
  }
}
