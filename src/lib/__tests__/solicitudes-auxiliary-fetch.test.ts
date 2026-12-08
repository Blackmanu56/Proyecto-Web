import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  getSession: vi.fn(),
  requirePermission: vi.fn(),
  stockFindMany: vi.fn(),
  stockCount: vi.fn(),
  cashFindMany: vi.fn(),
}));

vi.mock("@/lib/auth.server", () => ({ getSession: mocks.getSession }));
vi.mock("@/lib/auth-permissions", () => ({ requirePermission: mocks.requirePermission }));
vi.mock("@/lib/prisma", () => ({
  prisma: {
    solicitudStock: { findMany: mocks.stockFindMany, count: mocks.stockCount },
    solicitudCaja: { findMany: mocks.cashFindMany },
  },
}));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("@/lib/stock-notifications", () => ({
  evaluarYNotificarStock: vi.fn(),
  verificarStockActual: vi.fn(),
}));
vi.mock("@/lib/movimiento-producto", () => ({ registrarMovimiento: vi.fn() }));
vi.mock("@/lib/caja-balance", () => ({
  calcularEfectivoFisico: vi.fn(),
}));
vi.mock("@/lib/cuenta-financiera", () => ({
  calcularSaldoCuentaFinanciera: vi.fn(),
}));
vi.mock("@/lib/error-message", () => ({
  getErrorMessage: vi.fn((error: unknown, fallback: string) =>
    error instanceof Error ? error.message : fallback
  ),
}));

import { getSolicitudesCajaPendientes, getSolicitudesCajaUsuario } from "@/actions/caja";
import { getSolicitudesStock } from "@/actions/solicitudes-stock";

const owner = {
  userId: 7,
  username: "owner",
  role: "ENCARGADO_STOCK",
  permissions: ["productos.solicitar_stock", "caja.ver"],
};
const admin = { userId: 2, username: "admin", role: "ADMINISTRADOR", permissions: [] };
const salesOwner = {
  userId: 7,
  username: "owner",
  role: "ENCARGADO_VENTAS",
  permissions: ["caja.ver"],
};

beforeEach(() => {
  vi.clearAllMocks();
  mocks.getSession.mockResolvedValue({ ...owner, userId: 999 });
  mocks.stockFindMany.mockResolvedValue([]);
  mocks.stockCount.mockResolvedValue(0);
  mocks.cashFindMany.mockResolvedValue([]);
  mocks.requirePermission.mockImplementation(async (permission: string) => {
    if (permission === "productos.aprobar_solicitud_stock") {
      throw new Error("No tiene permisos para realizar esta acción.");
    }
    return owner;
  });
});

describe("auxiliary stock fetch", () => {
  it("cannot retrieve an unknown stock type and uses the fresh owner identity", async () => {
    await getSolicitudesStock({ tipo: "FUTURO" });

    expect(mocks.stockFindMany).toHaveBeenCalledWith(
      expect.objectContaining({ where: { tipo: { in: [] }, solicitanteId: 7 } })
    );
    expect(mocks.stockCount).toHaveBeenCalledWith({
      where: { tipo: { in: [] }, solicitanteId: 7 },
    });
  });

  it("limits administrator results to known stock types", async () => {
    mocks.requirePermission.mockResolvedValue(admin);

    await getSolicitudesStock();

    expect(mocks.stockFindMany).toHaveBeenCalledWith(
      expect.objectContaining({ where: { tipo: { in: ["RESTA", "REPOSICION"] } } })
    );
  });
});

describe("auxiliary cash fetch", () => {
  it("returns only pending owner requests and normalizes legacy GASTO", async () => {
    mocks.requirePermission.mockResolvedValue(salesOwner);
    mocks.cashFindMany.mockResolvedValue([
      { id: 1, tipo: "GASTO", estado: "APROBADA" },
    ]);

    const result = await getSolicitudesCajaUsuario();

    expect(mocks.cashFindMany).toHaveBeenCalledWith({
      where: { solicitanteId: 7, estado: "PENDIENTE", tipo: { in: ["APERTURA", "CIERRE", "AJUSTE_EFECTIVO", "AJUSTE_BANCO", "EGRESO", "GASTO"] } },
      orderBy: { fechaSolicitud: "desc" },
      take: 5,
    });
    expect(result).toEqual([]);
  });

  it("does not let stock retrieve cash request history", async () => {
    mocks.requirePermission.mockResolvedValue(owner);

    const result = await getSolicitudesCajaUsuario();

    expect(result).toEqual([]);
    expect(mocks.cashFindMany).not.toHaveBeenCalled();
  });

  it("filters unknown types in the administrator pending fetch", async () => {
    mocks.requirePermission.mockResolvedValue(admin);

    await getSolicitudesCajaPendientes();

    expect(mocks.cashFindMany).toHaveBeenCalledWith(expect.objectContaining({
      where: {
        estado: "PENDIENTE",
        tipo: { in: ["APERTURA", "CIERRE", "AJUSTE_EFECTIVO", "AJUSTE_BANCO", "EGRESO", "GASTO"] },
      },
    }));
  });
});
