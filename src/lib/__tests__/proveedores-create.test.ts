import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  create: vi.fn(),
  findUnique: vi.fn(),
  findFirst: vi.fn(),
  requirePermission: vi.fn(),
  revalidatePath: vi.fn(),
}));

vi.mock("@/lib/auth-permissions", () => ({ requirePermission: mocks.requirePermission }));
vi.mock("@/lib/prisma", () => ({
  prisma: {
    proveedor: {
      create: mocks.create,
      findUnique: mocks.findUnique,
      findFirst: mocks.findFirst,
    },
  },
}));
vi.mock("next/cache", () => ({ revalidatePath: mocks.revalidatePath }));

import { crearProveedor } from "../../actions/proveedores";

function providerForm(overrides: Record<string, string> = {}) {
  const formData = new FormData();
  for (const [key, value] of Object.entries({
    nombre: "Proveedor Nuevo",
    cuit: "30123456789",
    email: "ventas@nuevo.test",
    contactoResponsable: "Ana",
    telefono: "123",
    direccion: "Calle 1",
    ...overrides,
  })) formData.set(key, value);
  return formData;
}

describe("crearProveedor", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.requirePermission.mockResolvedValue({ role: "ADMINISTRADOR" });
    mocks.findUnique.mockResolvedValue(null);
    mocks.findFirst.mockResolvedValue(null);
    mocks.create.mockResolvedValue({
      id: 42,
      nombre: "Proveedor Nuevo",
      cuit: "30123456789",
      activo: true,
    });
  });

  it("requires proveedores.crear and returns the created provider", async () => {
    const result = await crearProveedor(providerForm());

    expect(mocks.requirePermission).toHaveBeenCalledWith("proveedores.crear");
    expect(result).toEqual({
      success: true,
      proveedor: { id: 42, nombre: "Proveedor Nuevo", cuit: "30123456789", activo: true },
    });
    expect(mocks.revalidatePath).toHaveBeenCalledWith("/productos");
  });

  it("does not create when permission is denied", async () => {
    mocks.requirePermission.mockRejectedValueOnce(new Error("No tiene permisos para realizar esta acción."));

    const result = await crearProveedor(providerForm());

    expect(result.error).toBe("Error interno al crear el proveedor.");
    expect(mocks.create).not.toHaveBeenCalled();
  });

  it("returns validation errors before database writes", async () => {
    const result = await crearProveedor(providerForm({ nombre: "", cuit: "" }));

    expect(result.error).toBe("El nombre y el CUIT son obligatorios.");
    expect(mocks.create).not.toHaveBeenCalled();
  });
});
