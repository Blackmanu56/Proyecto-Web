import { describe, expect, it } from "vitest";
import {
  filterProveedorProductos,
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
});
