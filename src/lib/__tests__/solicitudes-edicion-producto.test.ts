import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  getSession: vi.fn(), requirePermission: vi.fn(), transaction: vi.fn(),
  solicitudEdicionProducto: { findFirst: vi.fn(), findUnique: vi.fn(), create: vi.fn(), updateMany: vi.fn() },
  producto: { findUnique: vi.fn(), updateMany: vi.fn() },
  usuario: { findMany: vi.fn() }, notificacion: { createMany: vi.fn(), create: vi.fn() }, revalidatePath: vi.fn(),
}));

vi.mock("@/lib/auth.server", () => ({ getSession: mocks.getSession }));
vi.mock("@/lib/auth-permissions", () => ({ requirePermission: mocks.requirePermission }));
vi.mock("@/lib/prisma", () => ({ prisma: { $transaction: mocks.transaction, solicitudEdicionProducto: mocks.solicitudEdicionProducto, producto: mocks.producto, usuario: mocks.usuario, notificacion: mocks.notificacion } }));
vi.mock("next/cache", () => ({ revalidatePath: mocks.revalidatePath }));

import { aprobarSolicitudEdicionProducto, cancelarSolicitudEdicionProducto, crearSolicitudEdicionProducto, rechazarSolicitudEdicionProducto } from "../../actions/solicitudes-edicion-producto";

const stock = { userId: 1, username: "stock", role: "ENCARGADO_STOCK", permissions: ["productos.editar"] };
const admin = { userId: 2, username: "admin", role: "ADMINISTRADOR", permissions: [] };
const product = { id: 5, nombre: "Filtro", marca: "Honda", categoriaId: 2, proveedorId: 3, stockMinimo: 4, cantidad: 12, precioCompra: 100, precioVenta: 150, categoria: { nombre: "Filtros" }, proveedor: { nombre: "Proveedor original" } };

beforeEach(() => {
  vi.clearAllMocks();
  mocks.transaction.mockImplementation((fn: (tx: typeof mocks) => unknown) => fn(mocks));
  mocks.requirePermission.mockResolvedValue(stock);
  mocks.getSession.mockResolvedValue(stock);
  mocks.producto.findUnique.mockResolvedValue(product);
  mocks.producto.updateMany.mockResolvedValue({ count: 1 });
  mocks.solicitudEdicionProducto.findFirst.mockResolvedValue(null);
  mocks.solicitudEdicionProducto.create.mockResolvedValue({ id: 9 });
  mocks.solicitudEdicionProducto.updateMany.mockResolvedValue({ count: 1 });
  mocks.usuario.findMany.mockResolvedValue([]);
});

describe("product edit requests", () => {
  it("creates a complete proposal without changing the product and rejects Sales", async () => {
    const result = await crearSolicitudEdicionProducto({ productoId: 5, nombre: "Filtro reforzado", marca: null, categoriaId: 7, proveedorId: 8, stockMinimo: 9 });
    expect(result.error).toBeUndefined();
    expect(result).toMatchObject({ success: true });
    expect(mocks.solicitudEdicionProducto.create).toHaveBeenCalledWith({ data: expect.objectContaining({ nombrePropuesto: "Filtro reforzado", marcaPropuesta: null, categoriaIdPropuesta: 7, proveedorIdPropuesto: 8, stockMinimoPropuesto: 9, nombreActual: "Filtro", categoriaIdActual: 2, categoriaActualNombre: "Filtros", proveedorIdActual: 3, proveedorActualNombre: "Proveedor original", stockMinimoActual: 4 }) });
    expect(mocks.producto.updateMany).not.toHaveBeenCalled();

    mocks.getSession.mockResolvedValue({ ...stock, role: "ENCARGADO_VENTAS" });
    mocks.requirePermission.mockResolvedValue({ ...stock, role: "ENCARGADO_VENTAS" });
    expect((await crearSolicitudEdicionProducto({ productoId: 5, nombre: "No", marca: null, categoriaId: 7, proveedorId: 8, stockMinimo: 9 })).error).toMatch(/stock/i);
  });

  it("approves atomically and updates only the five editable fields", async () => {
    mocks.getSession.mockResolvedValue(admin); mocks.requirePermission.mockResolvedValue(admin);
    mocks.solicitudEdicionProducto.findUnique.mockResolvedValue({ id: 9, estado: "PENDIENTE", solicitanteId: 1, productoId: 5, nombreActual: "Filtro", marcaActual: "Honda", categoriaIdActual: 2, proveedorIdActual: 3, stockMinimoActual: 4, nombrePropuesto: "Filtro nuevo", marcaPropuesta: null, categoriaIdPropuesta: 7, proveedorIdPropuesto: 8, stockMinimoPropuesto: 9, producto: product });
    const result = await aprobarSolicitudEdicionProducto(9);
    expect(result.error).toBeUndefined();
    expect(result).toMatchObject({ success: true });
    expect(mocks.producto.updateMany).toHaveBeenCalledWith({ where: expect.objectContaining({ nombre: "Filtro", categoriaId: 2, proveedorId: 3, stockMinimo: 4 }), data: { nombre: "Filtro nuevo", marca: null, categoriaId: 7, proveedorId: 8, stockMinimo: 9 } });
    expect(mocks.solicitudEdicionProducto.updateMany).toHaveBeenCalled();
  });

  it("rejects, cancels only by the owner, and handles approval conflicts", async () => {
    mocks.getSession.mockResolvedValue(admin); mocks.requirePermission.mockResolvedValue(admin);
    mocks.solicitudEdicionProducto.findUnique.mockResolvedValue({ id: 9, estado: "PENDIENTE", solicitanteId: 1, productoId: 5, nombreActual: "Filtro", marcaActual: "Honda", categoriaIdActual: 2, proveedorIdActual: 3, stockMinimoActual: 4, nombrePropuesto: "Filtro nuevo", marcaPropuesta: null, categoriaIdPropuesta: 7, proveedorIdPropuesto: 8, stockMinimoPropuesto: 9, producto: product });
    mocks.producto.updateMany.mockResolvedValue({ count: 0 });
    expect((await aprobarSolicitudEdicionProducto(9)).error).toMatch(/obsoleta|cambiaron/i);
    expect(mocks.solicitudEdicionProducto.updateMany).not.toHaveBeenCalled();
     mocks.producto.updateMany.mockClear();
     expect((await rechazarSolicitudEdicionProducto(9, "   ")).error).toBe("El motivo de rechazo es obligatorio.");
     expect(mocks.solicitudEdicionProducto.updateMany).not.toHaveBeenCalled();
     expect((await rechazarSolicitudEdicionProducto(9, "No corresponde")).success).toBe(true);
    expect(mocks.producto.updateMany).not.toHaveBeenCalled();

    mocks.getSession.mockResolvedValue(stock); mocks.requirePermission.mockResolvedValue(stock);
    expect((await cancelarSolicitudEdicionProducto(9)).success).toBe(true);
    mocks.solicitudEdicionProducto.findUnique.mockResolvedValue({ id: 9, estado: "PENDIENTE", solicitanteId: 99 });
    expect((await cancelarSolicitudEdicionProducto(9)).error).toMatch(/permisos/i);
  });
});
