import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  requirePermission: vi.fn(),
  getSession: vi.fn(),
  findMany: vi.fn(),
  solicitudStockFindUnique: vi.fn(),
  solicitudReposicionFindUnique: vi.fn(),
  solicitudCajaFindUnique: vi.fn(),
  solicitudPrecioFindUnique: vi.fn(),
  solicitudEstadoProductoFindMany: vi.fn(),
  solicitudEdicionProductoFindMany: vi.fn(),
  cancelarSolicitudStock: vi.fn(),
  cancelarSolicitudPrecio: vi.fn(),
  findUnique: vi.fn(),
  update: vi.fn(),
  updateMany: vi.fn(),
}));

vi.mock("@/lib/auth-permissions", () => ({ requirePermission: mocks.requirePermission }));
vi.mock("@/lib/auth.server", () => ({ getSession: mocks.getSession }));
vi.mock("@/lib/prisma", () => ({
  prisma: {
    solicitudStock: { findMany: mocks.findMany, findUnique: mocks.solicitudStockFindUnique },
    solicitudReposicion: { findMany: mocks.findMany, findUnique: mocks.solicitudReposicionFindUnique, update: mocks.update, updateMany: mocks.updateMany },
    solicitudCaja: { findMany: mocks.findMany, findUnique: mocks.solicitudCajaFindUnique, update: mocks.update, updateMany: mocks.updateMany },
    solicitudPrecio: { findMany: mocks.findMany, findUnique: mocks.solicitudPrecioFindUnique },
    solicitudEstadoProducto: { findMany: mocks.solicitudEstadoProductoFindMany },
    solicitudEdicionProducto: { findMany: mocks.solicitudEdicionProductoFindMany },
    $transaction: vi.fn(),
  },
}));
vi.mock("@/actions/solicitudes-stock", () => ({ cancelarSolicitudStock: mocks.cancelarSolicitudStock }));
vi.mock("@/actions/reposiciones", () => ({}));
vi.mock("@/actions/caja", () => ({}));
vi.mock("@/actions/solicitudes-precio", () => ({ cancelarSolicitudPrecio: mocks.cancelarSolicitudPrecio }));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));

import { cancelarSolicitudUnificada, getSolicitudesUnificadas } from "@/actions/solicitudes";

describe("getSolicitudesUnificadas authorization", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.findMany.mockResolvedValue([]);
    mocks.solicitudEstadoProductoFindMany.mockResolvedValue([]);
    mocks.solicitudEdicionProductoFindMany.mockResolvedValue([]);
  });

  it("requires solicitudes.ver and does not query when it is missing", async () => {
    mocks.requirePermission.mockRejectedValue(new Error("No tiene permisos para realizar esta acción."));

    const result = await getSolicitudesUnificadas();

    expect(result).toEqual({ error: "No tiene permisos para realizar esta acción." });
    expect(mocks.findMany).not.toHaveBeenCalled();
    expect(mocks.requirePermission).toHaveBeenCalledWith("solicitudes.ver");
  });

  it("rejects stale authorization before unified cancellation", async () => {
    mocks.getSession.mockResolvedValue({ userId: 1, role: "ADMINISTRADOR" });
    mocks.requirePermission.mockRejectedValue(new Error("Usuario inactivo o no encontrado."));

    const result = await cancelarSolicitudUnificada(10, "solicitud_precio");

    expect(result).toEqual({ error: "Usuario inactivo o no encontrado." });
    expect(mocks.requirePermission).toHaveBeenCalledWith(
      "solicitudes.ver",
      expect.objectContaining({ role: "ADMINISTRADOR" })
    );
    expect(mocks.cancelarSolicitudPrecio).not.toHaveBeenCalled();
  });

  it("does not expose price requests to Sales even with the legacy price permission", async () => {
    const session = {
      userId: 42,
      username: "ventas",
      role: "ENCARGADO_VENTAS",
      permissions: ["solicitudes.ver", "solicitudes.precio_crear"],
    };
    mocks.requirePermission.mockResolvedValue(session);

    await (getSolicitudesUnificadas as unknown as (role: string, userId: number) => Promise<unknown>)(
      "ADMINISTRADOR",
      999
    );

    expect(mocks.requirePermission).toHaveBeenCalledWith("solicitudes.ver");
    expect(mocks.findMany).toHaveBeenCalled();
    expect(mocks.findMany).not.toHaveBeenCalledWith(expect.objectContaining({
      include: expect.objectContaining({ aprobador: expect.anything() }),
    }));
  });

  it("does not return unknown stock types", async () => {
    mocks.requirePermission.mockResolvedValue({
      userId: 42,
      role: "ENCARGADO_STOCK",
      permissions: ["solicitudes.ver", "productos.restar_stock"],
    });
    const stockRows = [
      {
        id: 1,
        tipo: "RESTA",
        solicitanteId: 42,
        solicitante: { nombreCompleto: "Stock" },
        producto: {
          id: 10,
          nombre: "Known",
          codigo: null,
          imagen: null,
          marca: null,
          precioCompra: 10,
          precioVenta: 20,
          cantidad: 1,
          activo: true,
          categoria: null,
          proveedor: null,
        },
        createdAt: new Date("2026-01-02"),
        estado: "PENDIENTE",
        motivo: "Known",
        cantidad: 1,
      },
      {
        id: 2,
        tipo: "FUTURO",
        solicitanteId: 42,
        solicitante: { nombreCompleto: "Stock" },
        producto: {
          id: 11,
          nombre: "Unknown",
          codigo: null,
          imagen: null,
          marca: null,
          precioCompra: 10,
          precioVenta: 20,
          cantidad: 1,
          activo: true,
          categoria: null,
          proveedor: null,
        },
        createdAt: new Date("2026-01-01"),
        estado: "PENDIENTE",
        motivo: "Unknown",
        cantidad: 1,
      },
    ];
    mocks.findMany.mockImplementation((query: { include?: { producto?: unknown; proveedor?: unknown; aprobador?: unknown } }) =>
      query.include?.producto && !query.include.proveedor && !query.include.aprobador ? stockRows : []
    );

    const result = await getSolicitudesUnificadas();

    expect(result.data).toHaveLength(1);
    expect(result.data?.[0].tipo).toBe("Producto-Resta");
  });

  it("does not return unknown cash types", async () => {
    mocks.requirePermission.mockResolvedValue({
      userId: 42,
      role: "ENCARGADO_VENTAS",
      permissions: ["solicitudes.ver", "caja.ver"],
    });
    mocks.findMany.mockResolvedValue([
      {
        id: 1,
        tipo: "APERTURA",
        solicitanteId: 42,
        solicitante: { nombreCompleto: "Caja" },
        fechaSolicitud: new Date("2026-01-02"),
        estado: "PENDIENTE",
        motivo: "Known",
        datosExtra: null,
        monto: 100,
      },
      {
        id: 2,
        tipo: "FUTURO",
        solicitanteId: 42,
        solicitante: { nombreCompleto: "Caja" },
        fechaSolicitud: new Date("2026-01-01"),
        estado: "PENDIENTE",
        motivo: "Unknown",
        datosExtra: null,
        monto: 100,
      },
    ]);

    const result = await getSolicitudesUnificadas();

    expect(result.data).toHaveLength(1);
    expect(result.data?.[0].tipo).toBe("Caja-Apertura");
  });

  it("uses stored category and provider snapshots for product edit requests", async () => {
    mocks.requirePermission.mockResolvedValue({ userId: 1, role: "ADMINISTRADOR", permissions: ["solicitudes.ver"] });
    mocks.solicitudEdicionProductoFindMany.mockResolvedValue([{
      id: 7, solicitanteId: 1, solicitante: { nombreCompleto: "Stock" }, aprobador: null,
      fechaSolicitud: new Date("2026-01-03"), estado: "PENDIENTE", motivo: "Corrección",
      nombreActual: "Filtro", nombrePropuesto: "Filtro nuevo", marcaActual: "Honda", marcaPropuesta: "Honda",
      categoriaActualNombre: "Categoría histórica", categoriaPropuesta: { nombre: "Categoría nueva" },
      proveedorActualNombre: "Proveedor histórico", proveedorPropuesto: { nombre: "Proveedor nuevo" },
      stockMinimoActual: 4, stockMinimoPropuesto: 5,
      producto: { id: 5, nombre: "Filtro", codigo: null, imagen: null, marca: "Honda", precioCompra: 10, precioVenta: 20, cantidad: 1, activo: true, categoria: { id: 2, nombre: "Categoría renombrada" }, proveedor: { id: 3, nombre: "Proveedor renombrado" } },
    }]);

    const result = await getSolicitudesUnificadas();

    expect(result.data?.find((solicitud) => solicitud.origenTabla === "solicitud_edicion_producto")).toMatchObject({
      categoriaActual: "Categoría histórica",
      proveedorActual: "Proveedor histórico",
      categoriaPropuesta: "Categoría nueva",
      proveedorPropuesto: "Proveedor nuevo",
    });
  });
});

describe("cancelarSolicitudUnificada visibility authorization", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.getSession.mockResolvedValue({ userId: 42, role: "ENCARGADO_VENTAS" });
    mocks.requirePermission.mockResolvedValue({
      userId: 42,
      role: "ENCARGADO_VENTAS",
      permissions: ["solicitudes.ver", "caja.ver"],
    });
    mocks.updateMany.mockResolvedValue({ count: 1 });
  });

  it("rejects a reposicion the owner cannot see", async () => {
    mocks.solicitudReposicionFindUnique.mockResolvedValue({
      solicitanteId: 42,
      estado: "PENDIENTE",
    });

    const result = await cancelarSolicitudUnificada(10, "solicitud_reposicion");

    expect(result).toEqual({ error: "No tiene permisos para cancelar esta solicitud." });
    expect(mocks.update).not.toHaveBeenCalled();
  });

  it("rejects a cash request of an unknown or disallowed type", async () => {
    mocks.requirePermission.mockResolvedValue({
      userId: 42,
      role: "CUSTOM",
      permissions: ["solicitudes.ver"],
    });
    mocks.solicitudCajaFindUnique.mockResolvedValue({
      tipo: "GASTO",
      solicitanteId: 42,
      estado: "PENDIENTE",
    });

    const result = await cancelarSolicitudUnificada(10, "solicitud_caja");

    expect(result).toEqual({ error: "No tiene permisos para cancelar esta solicitud." });
    expect(mocks.update).not.toHaveBeenCalled();
  });

  it("keeps allowed owner cancellation for cash requests", async () => {
    mocks.requirePermission.mockResolvedValue({
      userId: 42,
      role: "ENCARGADO_VENTAS",
      permissions: ["solicitudes.ver", "caja.ver"],
    });
    mocks.solicitudCajaFindUnique.mockResolvedValue({
      tipo: "GASTO",
      solicitanteId: 42,
      estado: "PENDIENTE",
    });
    mocks.updateMany.mockResolvedValue({ count: 1 });

    const result = await cancelarSolicitudUnificada(10, "solicitud_caja");

    expect(result).toEqual({ success: true });
    expect(mocks.updateMany).toHaveBeenCalledWith(expect.objectContaining({ where: { id: 10, estado: "PENDIENTE" } }));
  });

  it("keeps administrator visibility for known price requests", async () => {
    mocks.requirePermission.mockResolvedValue({
      userId: 99,
      role: "ADMINISTRADOR",
      permissions: [],
    });
    mocks.solicitudPrecioFindUnique.mockResolvedValue({ id: 10 });
    mocks.cancelarSolicitudPrecio.mockResolvedValue({ success: true });

    const result = await cancelarSolicitudUnificada(10, "solicitud_precio");

    expect(result).toEqual({ success: true });
    expect(mocks.cancelarSolicitudPrecio).toHaveBeenCalledWith(10);
  });

  it("allows an administrator to cancel another user's pending reposicion", async () => {
    mocks.requirePermission.mockResolvedValue({
      userId: 99,
      role: "ADMINISTRADOR",
      permissions: [],
    });
    mocks.solicitudReposicionFindUnique.mockResolvedValue({
      solicitanteId: 42,
      estado: "PENDIENTE",
    });

    const result = await cancelarSolicitudUnificada(10, "solicitud_reposicion");

    expect(result).toEqual({ success: true });
    expect(mocks.updateMany).toHaveBeenCalledWith(expect.objectContaining({
      where: { id: 10, estado: "PENDIENTE" },
      data: expect.objectContaining({ estado: "CANCELADA" }),
    }));
  });

  it("allows an administrator to cancel another user's pending cash request", async () => {
    mocks.requirePermission.mockResolvedValue({
      userId: 99,
      role: "ADMINISTRADOR",
      permissions: [],
    });
    mocks.solicitudCajaFindUnique.mockResolvedValue({
      tipo: "EGRESO",
      solicitanteId: 42,
      estado: "PENDIENTE",
    });
    mocks.updateMany.mockResolvedValue({ count: 1 });

    const result = await cancelarSolicitudUnificada(10, "solicitud_caja");

    expect(result).toEqual({ success: true });
    expect(mocks.updateMany).toHaveBeenCalledWith(expect.objectContaining({
      where: { id: 10, estado: "PENDIENTE" },
      data: expect.objectContaining({ estado: "CANCELADA" }),
    }));
  });
});
