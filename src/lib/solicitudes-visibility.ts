import { TokenPayload } from "@/lib/jwt";
import { hasPermission } from "@/lib/permissions";

export const SOLICITUD_TYPES = {
  STOCK_RESTA: "Producto-Resta",
  REPOSICION: "Producto-Reposición",
  PRECIO: "Producto-Precio",
  ESTADO_PRODUCTO: "Producto-Estado",
  EDICION_PRODUCTO: "Producto-Edición",
  CAJA_APERTURA: "Caja-Apertura",
  CAJA_CIERRE: "Caja-Cierre",
  CAJA_AJUSTE_EFECTIVO: "Caja-Ajuste efectivo",
  CAJA_AJUSTE_BANCO: "Caja-Ajuste banco",
  CAJA_EGRESO: "Caja-Egreso",
} as const;

export type SolicitudTipo = (typeof SOLICITUD_TYPES)[keyof typeof SOLICITUD_TYPES];
export const ALL_SOLICITUD_TYPES: readonly SolicitudTipo[] = Object.values(SOLICITUD_TYPES);

export function getAllowedStockSolicitudTypes(
  identity: Pick<TokenPayload, "role" | "permissions">
): SolicitudTipo[] {
  const roleTypes = getAllowedSolicitudTypes(identity);
  if (identity.role === "ADMINISTRADOR") return [
    SOLICITUD_TYPES.STOCK_RESTA,
    SOLICITUD_TYPES.REPOSICION,
  ];

  const hasRestaPermission = hasPermission(identity.permissions, "productos.restar_stock");
  const hasReposicionPermission = hasPermission(identity.permissions, "productos.reponer");
  if (!hasRestaPermission && !hasReposicionPermission) {
    // Keep the existing stock-role compatibility for the umbrella request
    // permission; explicit type permissions narrow the result below.
    return roleTypes.filter((type) =>
      type === SOLICITUD_TYPES.STOCK_RESTA || type === SOLICITUD_TYPES.REPOSICION
    );
  }

  return [
    ...(hasRestaPermission ? [SOLICITUD_TYPES.STOCK_RESTA] : []),
    ...(hasReposicionPermission ? [SOLICITUD_TYPES.REPOSICION] : []),
  ].filter((type) => roleTypes.includes(type));
}

export function getAllowedSolicitudTypes(
  identity: Pick<TokenPayload, "role" | "permissions">
): SolicitudTipo[] {
  if (identity.role === "ADMINISTRADOR") return [...ALL_SOLICITUD_TYPES];

  // Solicitudes are a business-role boundary, not a union of unrelated
  // permissions. This prevents a role with accidental extra permissions from
  // crossing between cash and product workflows.
  if (identity.role === "ENCARGADO_VENTAS") {
    return [
      SOLICITUD_TYPES.CAJA_APERTURA,
      SOLICITUD_TYPES.CAJA_CIERRE,
      SOLICITUD_TYPES.CAJA_AJUSTE_EFECTIVO,
      SOLICITUD_TYPES.CAJA_AJUSTE_BANCO,
      SOLICITUD_TYPES.CAJA_EGRESO,
    ];
  }

  if (identity.role === "ENCARGADO_STOCK") {
    return [
      SOLICITUD_TYPES.STOCK_RESTA,
      SOLICITUD_TYPES.REPOSICION,
      SOLICITUD_TYPES.PRECIO,
      SOLICITUD_TYPES.ESTADO_PRODUCTO,
      SOLICITUD_TYPES.EDICION_PRODUCTO,
    ];
  }

  // Unknown/custom roles fail closed. Their permissions do not implicitly
  // authorize a Solicitud type until the role is explicitly supported here.
  return [];
}
