import { describe, expect, it } from "vitest";
import {
  PROVEEDOR_DETALLE_COLUMNS,
  PROVEEDOR_DETALLE_SEARCH_FIELDS,
} from "../proveedor-detalle-table";
import { filterProveedorProductos, sortProveedorProductos } from "../proveedor-productos";
import type { ProveedorProductoRow } from "@/actions/informes";

function producto(overrides: Partial<ProveedorProductoRow> = {}): ProveedorProductoRow {
  return {
    id: 1,
    nombre: "Filtro de aire",
    categoria: "Filtros",
    marca: "Bosch",
    codigo: "F-1",
    cantidad: 4,
    stockMinimo: 2,
    ...overrides,
  };
}

describe("contrato de la tabla de detalle del proveedor", () => {
  it("mantiene las seis columnas visibles y solo marca/cantidad son ordenables", () => {
    expect(PROVEEDOR_DETALLE_COLUMNS.map((column) => column.label)).toEqual([
      "Producto",
      "Categoría",
      "Marca",
      "Stock Actual",
      "Mínimo",
      "Estado",
    ]);
    expect(PROVEEDOR_DETALLE_COLUMNS.filter((column) => column.sortKey).map((column) => column.key)).toEqual([
      "marca",
      "cantidad",
    ]);
    expect(PROVEEDOR_DETALLE_COLUMNS.filter((column) => !column.sortKey).map((column) => column.key)).toEqual([
      "nombre",
      "categoria",
      "stockMinimo",
      "estado",
    ]);
  });

  it("busca exactamente por nombre y categoría", () => {
    expect(PROVEEDOR_DETALLE_SEARCH_FIELDS).toEqual(["nombre", "categoria"]);
    const rows = [producto(), producto({ categoria: "Correas", codigo: "C-1" })];

    expect(filterProveedorProductos(rows, "correas")).toEqual([rows[1]]);
    expect(filterProveedorProductos(rows, "F-1")).toEqual([]);
  });

  it("ignora búsquedas vacías o con solo espacios", () => {
    const rows = [producto(), producto({ codigo: "C-1" })];

    expect(filterProveedorProductos(rows, "")).toBe(rows);
    expect(filterProveedorProductos(rows, "   ")).toBe(rows);
  });

  it("ordena descendente y conserva el orden de empates", () => {
    const rows = [
      producto({ nombre: "Primero", cantidad: 3 }),
      producto({ nombre: "Segundo", cantidad: 3 }),
      producto({ nombre: "Tercero", cantidad: 1 }),
    ];

    expect(sortProveedorProductos(rows, "cantidad", "desc").map((row) => row.nombre)).toEqual([
      "Primero",
      "Segundo",
      "Tercero",
    ]);
  });
});
