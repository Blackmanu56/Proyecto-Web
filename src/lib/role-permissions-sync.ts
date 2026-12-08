import {
  BUILT_IN_ROLE_NAMES,
  DEFAULT_ROLE_PERMISSIONS,
  serializeRoleData,
} from "./permissions";

export type BuiltInRoleRecord = {
  nombre: string;
  permisos: string | null;
};

/** Build the only field changed by the controlled built-in-role sync. */
export function buildSynchronizedRolePermissions(
  role: BuiltInRoleRecord,
): string | null {
  if (!BUILT_IN_ROLE_NAMES.includes(role.nombre as (typeof BUILT_IN_ROLE_NAMES)[number])) {
    return null;
  }

  const current = parseStoredRoleData(role);
  return serializeRoleData({
    activo: current.activo,
    descripcion: current.descripcion,
    permisos: DEFAULT_ROLE_PERMISSIONS[role.nombre],
  });
}

function parseStoredRoleData(role: BuiltInRoleRecord): {
  activo: boolean;
  descripcion: string;
} {
  if (!role.permisos?.trim()) {
    throw new Error(`Built-in role "${role.nombre}" has missing permisos JSON.`);
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(role.permisos);
  } catch {
    throw new Error(`Built-in role "${role.nombre}" has invalid permisos JSON.`);
  }

  if (Array.isArray(parsed)) {
    if (!parsed.every((permission) => typeof permission === "string")) {
      throw new Error(`Built-in role "${role.nombre}" has invalid permisos JSON: permissions must be strings.`);
    }
    return { activo: true, descripcion: "" };
  }

  const roleData = parsed as Record<string, unknown>;

  if (
    typeof parsed !== "object" ||
    parsed === null ||
    Array.isArray(parsed) ||
    typeof roleData.activo !== "boolean" ||
    typeof roleData.descripcion !== "string" ||
    !Array.isArray(roleData.permisos) ||
    !roleData.permisos.every((permission) => typeof permission === "string")
  ) {
    throw new Error(
      `Built-in role "${role.nombre}" has invalid permisos JSON: expected an object with activo, descripcion, and string permissions.`,
    );
  }

  return {
    activo: roleData.activo as boolean,
    descripcion: roleData.descripcion as string,
  };
}
