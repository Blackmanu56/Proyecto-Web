import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => {
  const tx = {
    solicitudCaja: { update: vi.fn() },
    caja: { create: vi.fn(), findFirst: vi.fn(), update: vi.fn() },
    movimientoCaja: { create: vi.fn() },
    movimientoFinanciero: { create: vi.fn() },
    notificacion: { create: vi.fn() },
  };

  return {
    tx,
    getSession: vi.fn(),
    requirePermission: vi.fn(),
    findMany: vi.fn(),
    findUnique: vi.fn(),
    transaction: vi.fn(),
    revalidatePath: vi.fn(),
  };
});

vi.mock("@/lib/auth.server", () => ({ getSession: mocks.getSession }));
vi.mock("@/lib/auth-permissions", () => ({ requirePermission: mocks.requirePermission }));
vi.mock("@/lib/prisma", () => ({
  prisma: {
    solicitudCaja: { findMany: mocks.findMany, findUnique: mocks.findUnique },
    $transaction: mocks.transaction,
  },
}));
vi.mock("next/cache", () => ({ revalidatePath: mocks.revalidatePath }));

import {
  abrirCaja,
  aprobarSolicitudCaja,
  cerrarCaja,
  getSolicitudesCajaUsuario,
  rechazarSolicitudCaja,
  registrarAjusteBanco,
  registrarAjusteEfectivo,
  registrarGastoCaja,
} from "@/actions/caja";

const adminSession = { userId: 2, username: "admin", role: "ADMINISTRADOR" };

function solicitud(tipo: string) {
  return {
    id: 10,
    tipo,
    estado: "PENDIENTE",
    solicitanteId: 1,
    monto: 100,
    motivo: "Limpieza",
    datosExtra: { metodoPago: "EFECTIVO" },
    solicitante: { username: "empleado" },
  };
}

describe("aprobarSolicitudCaja", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.getSession.mockResolvedValue(adminSession);
    mocks.requirePermission.mockResolvedValue(adminSession);
    mocks.transaction.mockImplementation(async (callback: (tx: typeof mocks.tx) => unknown) => callback(mocks.tx));
    mocks.tx.caja.findFirst.mockResolvedValue({ id: 3 });
    mocks.tx.solicitudCaja.update.mockResolvedValue({ id: 10 });
    mocks.tx.movimientoCaja.create.mockResolvedValue({ id: 20 });
    mocks.tx.caja.update.mockResolvedValue({ id: 3 });
    mocks.tx.notificacion.create.mockResolvedValue({ id: 30 });
  });

  it("rejects unknown types before opening a transaction", async () => {
    mocks.findUnique.mockResolvedValue(solicitud("FUTURO"));

    const result = await aprobarSolicitudCaja(10);

    expect(result.error).toBe("Tipo de solicitud de caja no válido: FUTURO.");
    expect(mocks.transaction).not.toHaveBeenCalled();
  });

  it("processes legacy GASTO rows as EGRESO", async () => {
    mocks.findUnique.mockResolvedValue(solicitud("GASTO"));

    const result = await aprobarSolicitudCaja(10);

    expect(result.success).toBe(true);
    expect(mocks.tx.movimientoCaja.create).toHaveBeenCalledWith({
      data: expect.objectContaining({ tipo: "EGRESO", monto: 100 }),
    });
    expect(mocks.tx.solicitudCaja.update).toHaveBeenCalledWith({
      where: { id: 10 },
      data: expect.objectContaining({ estado: "APROBADA" }),
    });
  });
});

describe("getSolicitudesCajaUsuario", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.getSession.mockResolvedValue({ ...adminSession, userId: 1 });
    mocks.requirePermission.mockResolvedValue({
      ...adminSession,
      userId: 1,
      permissions: ["caja.ver"],
    });
  });

  it("requests only pending rows, excluding approved, rejected, and cancelled rows", async () => {
    const pending = { ...solicitud("APERTURA"), estado: "PENDIENTE" };
    mocks.findMany.mockResolvedValue([
      pending,
      { ...pending, id: 11, estado: "APROBADA" },
      { ...pending, id: 12, estado: "RECHAZADA" },
      { ...pending, id: 13, estado: "CANCELADA" },
    ]);

    const result = await getSolicitudesCajaUsuario();

    expect(mocks.findMany).toHaveBeenCalledWith({
      where: {
        solicitanteId: 1,
        estado: "PENDIENTE",
        tipo: {
          in: ["APERTURA", "CIERRE", "AJUSTE_EFECTIVO", "AJUSTE_BANCO", "EGRESO", "GASTO"],
        },
      },
      orderBy: { fechaSolicitud: "desc" },
      take: 5,
    });
    expect(result).toEqual([pending]);
  });
});

describe("cash request creation role boundary", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.getSession.mockResolvedValue({ userId: 1, role: "ENCARGADO_VENTAS" });
    mocks.requirePermission.mockResolvedValue({
      userId: 1,
      username: "stock",
      role: "ENCARGADO_STOCK",
      permissions: [
        "caja.abrir",
        "caja.cerrar",
        "caja.egresos",
        "caja.ver",
      ],
    });
  });

  it.each([
    ["abrirCaja", () => abrirCaja(100, 50)],
    ["cerrarCaja", () => cerrarCaja(3, 100)],
    [
      "registrarGastoCaja",
      () => {
        const formData = new FormData();
        formData.set("descripcion", "Compra de limpieza");
        formData.set("monto", "100");
        return registrarGastoCaja(formData);
      },
    ],
    ["registrarAjusteBanco", () => registrarAjusteBanco({ tipo: "INGRESO", monto: 100, motivo: "Ajuste" })],
    ["registrarAjusteEfectivo", () => registrarAjusteEfectivo({ tipo: "INGRESO", monto: 100, motivo: "Ajuste" })],
  ])("rejects %s for stock even with caja permissions", async (_name, action) => {
    await expect(action()).rejects.toThrow("Este rol no puede crear solicitudes de caja.");
    expect(mocks.transaction).not.toHaveBeenCalled();
    expect(mocks.tx.solicitudCaja.update).not.toHaveBeenCalled();
  });
});

describe("rechazarSolicitudCaja", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.getSession.mockResolvedValue(adminSession);
    mocks.requirePermission.mockResolvedValue(adminSession);
    mocks.findUnique.mockResolvedValue(solicitud("FUTURO"));
    mocks.tx.solicitudCaja.update.mockResolvedValue({ id: 10 });
    mocks.tx.notificacion.create.mockResolvedValue({ id: 30 });
  });

  it("rejects unknown types before mutation or notification", async () => {
    const result = await rechazarSolicitudCaja(10, "Tipo inválido");

    expect(result.error).toBe("Tipo de solicitud de caja no válido: FUTURO.");
    expect(mocks.transaction).not.toHaveBeenCalled();
    expect(mocks.tx.solicitudCaja.update).not.toHaveBeenCalled();
    expect(mocks.tx.notificacion.create).not.toHaveBeenCalled();
  });
});
