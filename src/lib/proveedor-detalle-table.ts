import type { ProveedorProductoRow } from "@/actions/informes";
import type { ProveedorProductoSortKey } from "@/lib/proveedor-productos";

export type ProveedorDetalleColumnKey =
  | "nombre"
  | "categoria"
  | "marca"
  | "cantidad"
  | "stockMinimo"
  | "estado";

export type ProveedorDetalleColumn = {
  key: ProveedorDetalleColumnKey;
  label: string;
  align: "left" | "right" | "center";
  sortKey?: ProveedorProductoSortKey;
};

export const PROVEEDOR_DETALLE_COLUMNS: readonly ProveedorDetalleColumn[] = [
  { key: "nombre", label: "Producto", align: "left" },
  { key: "categoria", label: "Categoría", align: "left" },
  { key: "marca", label: "Marca", align: "left", sortKey: "marca" },
  { key: "cantidad", label: "Stock Actual", align: "right", sortKey: "cantidad" },
  { key: "stockMinimo", label: "Mínimo", align: "right" },
  { key: "estado", label: "Estado", align: "center" },
];

export const PROVEEDOR_DETALLE_SEARCH_FIELDS = ["nombre", "categoria"] as const satisfies readonly (keyof Pick<ProveedorProductoRow, "nombre" | "categoria">)[];
