import { describe, expect, it } from "vitest";
import {
  DEFAULT_ROLE_PERMISSIONS,
  getAllPermissions,
  getEffectiveRolePermissions,
} from "../permissions";
import { buildSynchronizedRolePermissions } from "../role-permissions-sync";

describe("canonical role permissions", () => {
  it("keeps the catalog and administrator effective count at 59", () => {
    expect(getAllPermissions()).toHaveLength(59);
    expect(getEffectiveRolePermissions("ADMINISTRADOR")).toHaveLength(59);
  });

  it("derives built-in counts from DEFAULT_ROLE_PERMISSIONS", () => {
    for (const [role, permissions] of Object.entries(DEFAULT_ROLE_PERMISSIONS)) {
      expect(getEffectiveRolePermissions(role)).toEqual([...new Set(permissions)]);
    }
  });

  it("synchronizes only built-in roles and preserves role metadata", () => {
    const before = JSON.stringify({
      activo: false,
      descripcion: "Business role",
      permisos: ["ventas.ver"],
    });

    const synchronized = buildSynchronizedRolePermissions({
      nombre: "ENCARGADO_VENTAS",
      permisos: before,
    });

    expect(synchronized).toBe(
      JSON.stringify({
        activo: false,
        descripcion: "Business role",
        permisos: DEFAULT_ROLE_PERMISSIONS.ENCARGADO_VENTAS,
      }),
    );
    expect(buildSynchronizedRolePermissions({ nombre: "CUSTOM", permisos: before })).toBeNull();
    expect(buildSynchronizedRolePermissions({ nombre: "ENCARGADO_VENTAS", permisos: synchronized })).toBe(synchronized);
  });

  it("rejects malformed built-in role JSON instead of applying metadata defaults", () => {
    expect(() =>
      buildSynchronizedRolePermissions({
        nombre: "ENCARGADO_VENTAS",
        permisos: "not-json",
      }),
    ).toThrow('Built-in role "ENCARGADO_VENTAS" has invalid permisos JSON.');

    expect(() =>
      buildSynchronizedRolePermissions({
        nombre: "ENCARGADO_VENTAS",
        permisos: JSON.stringify({ permisos: [] }),
      }),
    ).toThrow("expected an object with activo, descripcion, and string permissions");
  });
});
