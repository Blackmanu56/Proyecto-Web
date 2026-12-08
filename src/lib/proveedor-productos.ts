import type { ProveedorProductoRow } from "@/actions/informes";
import { PROVEEDOR_DETALLE_SEARCH_FIELDS } from "@/lib/proveedor-detalle-table";

export type ProveedorProductoSortKey = "marca" | "cantidad";
export type ProveedorProductoSortDir = "asc" | "desc";

export function filterProveedorProductos(
  productos: ProveedorProductoRow[],
  search: string,
): ProveedorProductoRow[] {
  const q = search.trim().toLowerCase();
  if (!q) return productos;

  return productos.filter(
    (producto) => PROVEEDOR_DETALLE_SEARCH_FIELDS.some((field) =>
      producto[field].toLowerCase().includes(q),
    ),
  );
}

export function sortProveedorProductos(
  productos: ProveedorProductoRow[],
  sortKey: ProveedorProductoSortKey | null,
  sortDir: ProveedorProductoSortDir,
): ProveedorProductoRow[] {
  if (!sortKey) return productos;

  return [...productos].sort((a, b) => {
    const cmp =
      sortKey === "marca"
        ? a.marca.localeCompare(b.marca)
        : a.cantidad - b.cantidad;

    return sortDir === "desc" ? -cmp : cmp;
  });
}
