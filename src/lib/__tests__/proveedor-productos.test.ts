import { describe, expect, it } from "vitest";
import {
  filterProveedorProductos,
  getProveedorProductoRowKey,
  sortProveedorProductos,
} from "@/lib/proveedor-productos";
import type { ProveedorProductoRow } from "@/actions/informes";

const productos: ProveedorProductoRow[] = [
  {
    id: 1,
    nombre: "Filtro de aceite",
    codigo: "COD-1",
    categoria: "Filtros",
    marca: "Zeta",
    cantidad: 2,
    stockMinimo: 1,
  },
  {
    id: 2,
    nombre: "Correa",
    codigo: "FILTRO-2",
    categoria: "Motor",
    marca: "Alpha",
    cantidad: 8,
    stockMinimo: 4,
  },
];

describe("proveedor product helpers", () => {
  it("searches only by product name and category", () => {
    expect(filterProveedorProductos(productos, "aceite")).toEqual([productos[0]]);
    expect(filterProveedorProductos(productos, "motor")).toEqual([productos[1]]);
    expect(filterProveedorProductos(productos, "filtro-2")).toEqual([]);
    expect(filterProveedorProductos(productos, "zeta")).toEqual([]);
  });

  it("sorts only by brand and current stock without mutating the input", () => {
    expect(sortProveedorProductos(productos, "marca", "asc").map((p) => p.id)).toEqual([2, 1]);
    expect(sortProveedorProductos(productos, "cantidad", "desc").map((p) => p.id)).toEqual([2, 1]);
    expect(productos.map((p) => p.id)).toEqual([1, 2]);
  });

  it("keeps every source row exactly once through repeated sort toggles", () => {
    const rows: ProveedorProductoRow[] = [
      { ...productos[0], id: 10, marca: "Same", cantidad: 4 },
      { ...productos[1], id: 20, marca: "Same", cantidad: 4 },
      { ...productos[0], id: 30, marca: "Other", cantidad: 1 },
    ];
    const sourceIds = rows.map((row) => row.id);
    const sortClicks: ["marca" | "cantidad", "asc" | "desc", number[]][] = [
      ["marca", "asc", [30, 10, 20]],
      ["marca", "desc", [10, 20, 30]],
      ["cantidad", "desc", [10, 20, 30]],
      ["cantidad", "asc", [30, 10, 20]],
      ["cantidad", "desc", [10, 20, 30]],
      ["marca", "asc", [30, 10, 20]],
    ];

    for (const [key, direction, expectedIds] of sortClicks) {
      const result = sortProveedorProductos(rows, key, direction);

      expect(result).toHaveLength(rows.length);
      expect(result.map((row) => row.id)).toEqual(expectedIds);
      expect(result.map((row) => row.id).sort((a, b) => a - b)).toEqual(sourceIds);
      expect(new Set(result.map((row) => row.id)).size).toBe(rows.length);
    }
  });

  it("uses the immutable product id for stable row keys", () => {
    expect(getProveedorProductoRowKey({ ...productos[0], nombre: "Same" })).toBe("1");
    expect(getProveedorProductoRowKey({ ...productos[0], id: 2, nombre: "Same", codigo: productos[0].codigo })).toBe("2");
  });
});
