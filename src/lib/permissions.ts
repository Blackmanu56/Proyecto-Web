export const PERMISSIONS = {
  dashboard: {
    label: "Dashboard",
    icon: "LayoutDashboard",
    permissions: [
      { key: "dashboard.ver", label: "Ver dashboard" },
    ],
  },
  productos: {
    label: "Productos",
    icon: "Package",
    permissions: [
      { key: "productos.ver", label: "Ver productos" },
      { key: "productos.crear", label: "Crear productos" },
      { key: "productos.editar", label: "Editar productos" },
      { key: "productos.estado", label: "Cambiar estado" },
      { key: "productos.restar_stock", label: "Restar stock" },
      { key: "productos.ajuste_precios", label: "Ajuste de precios" },
      { key: "productos.reponer", label: "Solicitar reposición" },
      { key: "productos.aprobar_reposicion", label: "Aprobar reposición" },
      { key: "productos.solicitar_stock", label: "Solicitar modificación de stock" },
      { key: "productos.aprobar_solicitud_stock", label: "Aprobar solicitud de stock" },
      { key: "productos.categorias", label: "Administrar categorías" },
      { key: "productos.marcas", label: "Administrar marcas" },
      { key: "productos.historial", label: "Historial de movimientos" },
    ],
  },
  pedidos: {
    label: "Pedidos",
    icon: "ClipboardList",
    permissions: [
      { key: "pedidos.ver", label: "Ver pedidos" },
      { key: "pedidos.crear", label: "Crear pedidos" },
      { key: "pedidos.aprobar", label: "Aprobar pedidos" },
    ],
  },
  ventas: {
    label: "Ventas",
    icon: "ShoppingCart",
    permissions: [
      { key: "ventas.ver", label: "Ver ventas" },
      { key: "ventas.crear", label: "Crear venta" },
      { key: "ventas.descuentos", label: "Aplicar descuentos" },
      { key: "ventas.comprobantes", label: "Emitir comprobantes" },
      { key: "ventas.historial", label: "Ver historial" },
    ],
  },
  caja: {
    label: "Caja",
    icon: "Wallet",
    permissions: [
      { key: "caja.ver", label: "Ver caja" },
      { key: "caja.abrir", label: "Abrir caja" },
      { key: "caja.cerrar", label: "Cerrar caja" },
      { key: "caja.ingresos", label: "Registrar ingresos" },
      { key: "caja.egresos", label: "Registrar egresos" },
      { key: "caja.movimientos", label: "Ver movimientos" },
      { key: "caja.ajustes", label: "Ajustar saldos" },
    ],
  },
  solicitudes: {
    label: "Solicitudes",
    icon: "FileCheck",
    permissions: [
      { key: "solicitudes.ver", label: "Ver solicitudes" },
      { key: "solicitudes.stock_crear", label: "Solicitar stock" },
      { key: "solicitudes.stock_aprobar", label: "Aprobar stock" },
      { key: "solicitudes.precio_crear", label: "Solicitar precio" },
      { key: "solicitudes.precio_aprobar", label: "Aprobar precio" },
    ],
  },
  clientes: {
    label: "Clientes",
    icon: "Users",
    permissions: [
      { key: "clientes.ver", label: "Ver clientes" },
      { key: "clientes.crear", label: "Crear clientes" },
      { key: "clientes.editar", label: "Editar clientes" },
      { key: "clientes.estado", label: "Cambiar estado" },
      { key: "clientes.historial", label: "Historial de compras" },
    ],
  },
  proveedores: {
    label: "Proveedores",
    icon: "Truck",
    permissions: [
      { key: "proveedores.ver", label: "Ver proveedores" },
      { key: "proveedores.crear", label: "Crear proveedores" },
      { key: "proveedores.editar", label: "Editar proveedores" },
      { key: "proveedores.estado", label: "Cambiar estado" },
    ],
  },
  usuarios: {
    label: "Usuarios",
    icon: "UserCog",
    permissions: [
      { key: "usuarios.ver", label: "Ver usuarios" },
      { key: "usuarios.crear", label: "Crear usuarios" },
      { key: "usuarios.editar", label: "Editar usuarios" },
      { key: "usuarios.estado", label: "Cambiar estado" },
      { key: "usuarios.foto", label: "Cambiar fotografía" },
      { key: "usuarios.roles", label: "Administrar roles" },
    ],
  },
  informes: {
    label: "Informes",
    icon: "BarChart3",
    permissions: [
      { key: "informes.ver", label: "Ver informes" },
      { key: "informes.ventas", label: "Informes de ventas" },
      { key: "informes.caja", label: "Informes de caja" },
      { key: "informes.cierres", label: "Informes de cierres" },
      { key: "informes.productos", label: "Informes de productos" },
      { key: "informes.empleados", label: "Informes de empleados" },
      { key: "informes.clientes", label: "Informes de clientes" },
      { key: "informes.proveedores", label: "Informes de proveedores" },
    ],
  },
  notificaciones: {
    label: "Notificaciones",
    icon: "Bell",
    permissions: [
      { key: "notificaciones.ver", label: "Ver notificaciones" },
      { key: "notificaciones.configurar", label: "Configurar alertas" },
    ],
  },
};

export type PermissionKey = string;

export const LEGACY_PERMISSION_MAP: Record<string, string> = {
  "productos.reponer": "pedidos.crear",
  "productos.aprobar_reposicion": "pedidos.aprobar",
  "productos.solicitar_stock": "solicitudes.stock_crear",
  "productos.aprobar_solicitud_stock": "solicitudes.stock_aprobar",
  "informes.caja": "informes.cierres",
};

export const PERMISSION_ALIASES: Record<string, string[]> = {
  "productos.reponer": ["pedidos.crear"],
  "pedidos.crear": ["productos.reponer"],
  "productos.aprobar_reposicion": ["pedidos.aprobar"],
  "pedidos.aprobar": ["productos.aprobar_reposicion"],
  "productos.solicitar_stock": ["solicitudes.stock_crear"],
  "solicitudes.stock_crear": ["productos.solicitar_stock"],
  "productos.aprobar_solicitud_stock": ["solicitudes.stock_aprobar"],
  "solicitudes.stock_aprobar": ["productos.aprobar_solicitud_stock"],
  "informes.caja": ["informes.cierres"],
  "informes.cierres": ["informes.caja"],
  "productos.ajuste_precios": ["productos.editar"],
};

// These roles predate the explicit module permission. Keep the business-role
// authorization compatible with stored role records that have not been
// resaved with `solicitudes.ver` yet. This only grants module entry; request
// type visibility and action permissions remain independently enforced.
export const ROLE_PERMISSION_COMPATIBILITY: Record<string, string[]> = {
  "solicitudes.ver": ["ENCARGADO_VENTAS", "ENCARGADO_STOCK"],
};

export const DEFAULT_ROLE_PERMISSIONS: Record<string, string[]> = {
  ADMINISTRADOR: Object.values(PERMISSIONS).flatMap(m =>
    m.permissions.map(p => p.key)
  ),
  ENCARGADO_VENTAS: [
    "dashboard.ver",
    "ventas.ver", "ventas.crear", "ventas.descuentos", "ventas.comprobantes", "ventas.historial",
    "caja.ver", "caja.abrir", "caja.cerrar", "caja.ingresos", "caja.egresos", "caja.movimientos", "caja.ajustes",
    "solicitudes.ver",
    "clientes.ver", "clientes.crear", "clientes.editar", "clientes.estado", "clientes.historial",
    "informes.ver", "informes.ventas", "informes.caja", "informes.cierres", "informes.clientes",
    "notificaciones.ver",
  ],
  ENCARGADO_STOCK: [
    "dashboard.ver",
    "productos.ver", "productos.crear", "productos.editar", "productos.estado", "productos.restar_stock", "productos.ajuste_precios", "productos.reponer", "productos.categorias", "productos.marcas", "productos.historial", "productos.solicitar_stock",
    "pedidos.ver", "pedidos.crear",
    "solicitudes.ver", "solicitudes.stock_crear",
    "proveedores.ver", "proveedores.crear", "proveedores.editar", "proveedores.estado",
    "informes.ver", "informes.productos", "informes.proveedores",
    "notificaciones.ver",
  ],
};

export const BUILT_IN_ROLE_NAMES = [
  "ADMINISTRADOR",
  "ENCARGADO_VENTAS",
  "ENCARGADO_STOCK",
] as const;

export type BuiltInRoleName = (typeof BUILT_IN_ROLE_NAMES)[number];

export const ROLE_DESCRIPTIONS: Record<string, string> = {
  ADMINISTRADOR: "Acceso completo a todas las funcionalidades del sistema",
  ENCARGADO_VENTAS: "Gestión de Ventas, Caja, Clientes y Solicitudes de precios",
  ENCARGADO_STOCK: "Gestión de Inventario, Pedidos, Proveedores y Solicitudes de stock",
};

export function hasPermission(userPermissions: string[] | null, permission: string): boolean {
  if (!userPermissions) return false;
  if (userPermissions.includes(permission)) return true;
  const aliases = PERMISSION_ALIASES[permission];
  return aliases ? aliases.some(a => userPermissions.includes(a)) : false;
}

export function getAllPermissions(): string[] {
  return Object.values(PERMISSIONS).flatMap(m => m.permissions.map(p => p.key));
}

/**
 * Returns the permissions that are effective for display and role management.
 * Built-in roles intentionally follow the canonical catalog by name, even if
 * their persisted JSON is from before the latest role synchronization.
 * Custom roles remain driven by their stored permissions.
 */
export function getEffectiveRolePermissions(
  roleName: string,
  storedPermissions: string[] = [],
): string[] {
  if (roleName === "ADMINISTRADOR") return getAllPermissions();

  const builtIn = DEFAULT_ROLE_PERMISSIONS[roleName];
  if (builtIn) return Array.from(new Set(builtIn));

  return getAllPermissions().filter((permission) => hasPermission(storedPermissions, permission));
}

export function parseRoleData(permisosRaw: string | null): {
  activo: boolean;
  descripcion: string;
  permisos: string[];
} {
  if (!permisosRaw) {
    return { activo: true, descripcion: "", permisos: [] };
  }
  try {
    const parsed = JSON.parse(permisosRaw);
    let rawPerms: string[] = [];
    let activo = true;
    let descripcion = "";

    if (typeof parsed === "object" && parsed !== null && !Array.isArray(parsed)) {
      activo = parsed.activo ?? true;
      descripcion = parsed.descripcion ?? "";
      rawPerms = Array.isArray(parsed.permisos) ? parsed.permisos : [];
    } else if (Array.isArray(parsed)) {
      rawPerms = parsed;
    }

    const mappedPerms = new Set<string>();
    for (const p of rawPerms) {
      mappedPerms.add(p);
      if (LEGACY_PERMISSION_MAP[p]) {
        mappedPerms.add(LEGACY_PERMISSION_MAP[p]);
      }
    }

    return { activo, descripcion, permisos: Array.from(mappedPerms) };
  } catch {
    return { activo: true, descripcion: "", permisos: [] };
  }
}

export function serializeRoleData(data: {
  activo: boolean;
  descripcion?: string;
  permisos: string[];
}): string {
  return JSON.stringify({
    activo: data.activo,
    descripcion: data.descripcion ?? "",
    permisos: data.permisos,
  });
}
