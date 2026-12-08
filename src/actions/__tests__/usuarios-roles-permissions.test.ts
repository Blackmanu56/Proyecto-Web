import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  requirePermission: vi.fn(),
  userFindMany: vi.fn(),
  roleFindMany: vi.fn(),
}));

vi.mock("@/lib/auth-permissions", () => ({
  requirePermission: mocks.requirePermission,
}));

vi.mock("@/lib/prisma", () => ({
  prisma: {
    usuario: { findMany: mocks.userFindMany },
    rol: { findMany: mocks.roleFindMany },
  },
}));

import { getRoles, getUsuarios } from "@/actions/usuarios";
import { getRolesCompletos } from "@/actions/roles";

beforeEach(() => {
  vi.clearAllMocks();
  mocks.requirePermission.mockResolvedValue({});
  mocks.userFindMany.mockResolvedValue([]);
  mocks.roleFindMany.mockResolvedValue([]);
});

describe("employee and role read actions", () => {
  it("requires usuarios.ver before reading users or role options", async () => {
    await getUsuarios();
    await getRoles();

    expect(mocks.requirePermission).toHaveBeenNthCalledWith(1, "usuarios.ver");
    expect(mocks.requirePermission).toHaveBeenNthCalledWith(2, "usuarios.ver");
    expect(mocks.userFindMany).toHaveBeenCalledTimes(1);
    expect(mocks.roleFindMany).toHaveBeenCalledTimes(1);
  });

  it("requires usuarios.roles before reading complete role permissions", async () => {
    await getRolesCompletos();

    expect(mocks.requirePermission).toHaveBeenCalledWith("usuarios.roles");
    expect(mocks.roleFindMany).toHaveBeenCalledTimes(1);
  });

  it("does not query when authorization rejects", async () => {
    mocks.requirePermission.mockRejectedValue(new Error("No tiene permisos"));

    await expect(getUsuarios()).rejects.toThrow("No tiene permisos");
    await expect(getRoles()).rejects.toThrow("No tiene permisos");
    await expect(getRolesCompletos()).rejects.toThrow("No tiene permisos");

    expect(mocks.userFindMany).not.toHaveBeenCalled();
    expect(mocks.roleFindMany).not.toHaveBeenCalled();
  });
});
