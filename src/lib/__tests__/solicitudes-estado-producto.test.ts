import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  getSession: vi.fn(), requirePermission: vi.fn(), transaction: vi.fn(),
  solicitudEstadoProducto: { findFirst: vi.fn(), findUnique: vi.fn(), create: vi.fn(), update: vi.fn(), updateMany: vi.fn() },
  producto: { findUnique: vi.fn(), updateMany: vi.fn() }, historial: { create: vi.fn() },
  usuario: { findMany: vi.fn() }, notificacion: { createMany: vi.fn(), create: vi.fn() }, revalidatePath: vi.fn(),
}));

vi.mock("@/lib/auth.server", () => ({ getSession: mocks.getSession }));
vi.mock("@/lib/auth-permissions", () => ({ requirePermission: mocks.requirePermission }));
vi.mock("@/lib/prisma", () => ({ prisma: { $transaction: mocks.transaction, solicitudEstadoProducto: mocks.solicitudEstadoProducto, producto: mocks.producto, historialEstado: mocks.historial, usuario: mocks.usuario, notificacion: mocks.notificacion } }));
vi.mock("next/cache", () => ({ revalidatePath: mocks.revalidatePath }));

import { aprobarSolicitudEstadoProducto, crearSolicitudEstadoProducto, rechazarSolicitudEstadoProducto } from "../../actions/solicitudes-estado-producto";

const stock = { userId: 1, username: "stock", role: "ENCARGADO_STOCK", permissions: ["productos.estado"] };
const admin = { userId: 2, username: "admin", role: "ADMINISTRADOR", permissions: [] };

beforeEach(() => {
  vi.clearAllMocks();
  mocks.transaction.mockImplementation((fn: (tx: typeof mocks) => unknown) => fn(mocks));
  mocks.usuario.findMany.mockResolvedValue([]);
  mocks.solicitudEstadoProducto.create.mockResolvedValue({ id: 10 });
  mocks.solicitudEstadoProducto.findFirst.mockResolvedValue(null);
  mocks.solicitudEstadoProducto.updateMany.mockResolvedValue({ count: 1 });
  mocks.producto.updateMany.mockResolvedValue({ count: 1 });
});

describe("product status requests", () => {
  it("allows Stock to create an inactive request and rejects Sales", async () => {
    mocks.getSession.mockResolvedValue(stock);
    mocks.requirePermission.mockResolvedValue(stock);
    mocks.producto.findUnique.mockResolvedValue({ id: 5, activo: true });
    expect((await crearSolicitudEstadoProducto(5, "INACTIVO", "VENCIDO")).success).toBe(true);
    expect(mocks.solicitudEstadoProducto.create).toHaveBeenCalled();

    mocks.getSession.mockResolvedValue({ ...stock, role: "ENCARGADO_VENTAS" });
    mocks.requirePermission.mockResolvedValue({ ...stock, role: "ENCARGADO_VENTAS" });
    expect((await crearSolicitudEstadoProducto(5, "INACTIVO", "VENCIDO")).error).toMatch(/stock/i);
  });

  it("returns the duplicate-pending error when the database unique index wins the race", async () => {
    mocks.getSession.mockResolvedValue(stock);
    mocks.requirePermission.mockResolvedValue(stock);
    mocks.producto.findUnique.mockResolvedValue({ id: 5, activo: true });
    mocks.solicitudEstadoProducto.create.mockRejectedValue({ code: "P2002" });

    const result = await crearSolicitudEstadoProducto(5, "INACTIVO", "VENCIDO");

    expect(result).toEqual({ error: "Ya existe una solicitud pendiente para ese cambio de estado." });
    expect(mocks.notificacion.createMany).not.toHaveBeenCalled();
    expect(mocks.revalidatePath).not.toHaveBeenCalled();
  });

  it("rejects without mutating the product", async () => {
    mocks.getSession.mockResolvedValue(admin);
    mocks.requirePermission.mockResolvedValue(admin);
    expect((await rechazarSolicitudEstadoProducto(10, "No corresponde")).success).toBe(true);
    expect(mocks.producto.updateMany).not.toHaveBeenCalled();
    expect(mocks.solicitudEstadoProducto.updateMany).toHaveBeenCalledWith(expect.objectContaining({ where: { id: 10, estado: "PENDIENTE" } }));
  });

  it("only approves a pending request when the product still has the captured state", async () => {
    mocks.getSession.mockResolvedValue(admin);
    mocks.requirePermission.mockResolvedValue(admin);
    mocks.solicitudEstadoProducto.findUnique.mockResolvedValue({ id: 10, estado: "PENDIENTE", solicitanteId: 1, productoId: 5, estadoActual: "ACTIVO", estadoSolicitado: "INACTIVO", motivo: "VENCIDO", producto: { activo: false } });
    const result = await aprobarSolicitudEstadoProducto(10);
    expect(result.error).toMatch(/obsoleta/i);
    expect(mocks.producto.updateMany).not.toHaveBeenCalled();
  });
});
