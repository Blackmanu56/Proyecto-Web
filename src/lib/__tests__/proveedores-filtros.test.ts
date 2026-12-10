import { describe, expect, it } from "vitest";
import type { ProveedorTablaRow } from "@/actions/informes";
import { filtrarProveedoresDetalle, filtrosDetalleIniciales, paginaDetalleTrasCambiarFiltros } from "../proveedores-filtros";

function proveedor(overrides: Partial<ProveedorTablaRow> = {}): ProveedorTablaRow {
  return {
    proveedorId: 1,
    nombre: "Acme",
    cuit: "30-123",
    telefono: "11-555",
    email: "ventas@acme.test",
    direccion: "Calle 1",
    contactoResponsable: "Ana",
    activo: true,
    totalProductos: 2,
    totalCompras: 1,
    totalGastado: 100,
    ultimaCompra: null,
    acciones: [],
    productos: [
      { id: 1, nombre: "Filtro", codigo: "F1", categoria: "Filtros", marca: "Bosch", cantidad: 2, stockMinimo: 1 },
      { id: 2, nombre: "Correa", codigo: "C1", categoria: "Correas", marca: "Gates", cantidad: 1, stockMinimo: 1 },
    ],
    ...overrides,
  };
}

const categorias = [{ id: 10, nombre: "Filtros" }, { id: 20, nombre: "Correas" }];
const marcas = [{ id: 30, nombre: "Bosch" }, { id: 40, nombre: "Gates" }];

describe("filtros del detalle de proveedores", () => {
  it("busca solo por nombre y filtra por estado", () => {
    const rows = [proveedor(), proveedor({ proveedorId: 2, nombre: "Beta", cuit: "30-999", email: "contacto@beta.test", activo: false })];
    expect(filtrarProveedoresDetalle(rows, { ...filtrosDetalleIniciales(), search: "beta" }, categorias, marcas).map((r) => r.nombre)).toEqual(["Beta"]);
    expect(filtrarProveedoresDetalle(rows, { ...filtrosDetalleIniciales(), search: "30-999" }, categorias, marcas)).toHaveLength(0);
    expect(filtrarProveedoresDetalle(rows, { ...filtrosDetalleIniciales(), search: "contacto@beta" }, categorias, marcas)).toHaveLength(0);
    expect(filtrarProveedoresDetalle(rows, { ...filtrosDetalleIniciales(), estado: "activos" }, categorias, marcas).map((r) => r.nombre)).toEqual(["Acme"]);
  });

  it("matches category and brand against current products and omits zero matches", () => {
    const rows = [proveedor(), proveedor({ proveedorId: 2, nombre: "Empty", productos: [] })];
    const result = filtrarProveedoresDetalle(rows, { ...filtrosDetalleIniciales(), categoriaId: "10", marcaId: "30" }, categorias, marcas);
    expect(result).toHaveLength(1);
    expect(result[0].nombre).toBe("Acme");
    expect(result[0].productos.map((p) => p.nombre)).toEqual(["Filtro"]);
    expect(result[0].totalProductos).toBe(1);
  });

  it("detail filters do not mutate the global snapshot used by analysis", () => {
    const rows = [proveedor()];
    const source = structuredClone(rows);
    expect(filtrarProveedoresDetalle(rows, { ...filtrosDetalleIniciales(), categoriaId: "10" }, categorias, marcas)).toHaveLength(1);
    expect(rows).toEqual(source);
    expect(rows[0].totalProductos).toBe(2);
  });

  it("reset returns the complete detail set", () => {
    const rows = [proveedor()];
    expect(filtrarProveedoresDetalle(rows, filtrosDetalleIniciales(), categorias, marcas)).toEqual(rows);
  });

  it("resets detail pagination to page one after changing or clearing filters", () => {
    expect(paginaDetalleTrasCambiarFiltros(4)).toBe(1);
    expect(paginaDetalleTrasCambiarFiltros(1)).toBe(1);
  });

  it("has no period/date filter in its contract", () => {
    expect(Object.keys(filtrosDetalleIniciales())).toEqual(["search", "estado", "categoriaId", "marcaId"]);
  });
});
