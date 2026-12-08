import "dotenv/config";
import { prisma } from "../src/lib/prisma";
import { BUILT_IN_ROLE_NAMES } from "../src/lib/permissions";
import { buildSynchronizedRolePermissions } from "../src/lib/role-permissions-sync";

/**
 * Controlled, idempotent repair for built-in role permission JSON.
 * It updates only exact role names and never creates roles or touches users.
 */
export async function synchronizeBuiltInRoles(db: typeof prisma = prisma) {
  const roleCount = await db.$transaction(async (tx) => {
    const roles = await tx.rol.findMany({
      where: { nombre: { in: [...BUILT_IN_ROLE_NAMES] } },
      select: { id: true, nombre: true, permisos: true },
    });

    // Validate every role before issuing any update so malformed data rolls
    // back without partially repairing the built-in role set.
    const synchronizedRoles = roles.map((role) => ({
      role,
      permisos: buildSynchronizedRolePermissions(role),
    }));

    for (const { role, permisos } of synchronizedRoles) {
      if (permisos === null) continue;

      const result = await tx.rol.updateMany({
        where: { id: role.id, nombre: role.nombre },
        data: { permisos },
      });

      if (result.count !== 1) {
        throw new Error(
          `Built-in role "${role.nombre}" changed before synchronization; transaction aborted.`,
        );
      }
    }

    return roles.length;
  });

  console.log(`Synchronized ${roleCount}/${BUILT_IN_ROLE_NAMES.length} built-in roles.`);
}

synchronizeBuiltInRoles()
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(async () => prisma.$disconnect());
