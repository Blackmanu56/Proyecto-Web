import type { ProveedorTablaRow } from "@/actions/informes";

export type ProveedoresDetalleFiltros = {
  search: string;
  estado: "todos" | "activos" | "inactivos";
  categoriaId: string;
  marcaId: string;
};

/**
 * Detail filters operate on the complete provider snapshot already loaded by
 * the report. Category/brand filters match a provider's current products;
 * providers with no matching product are omitted. Analysis fields are never
 * read or changed here.
 */
export function filtrarProveedoresDetalle(
  rows: ProveedorTablaRow[],
  filtros: ProveedoresDetalleFiltros,
  categorias: { id: number; nombre: string }[],
  marcas: { id: number; nombre: string }[] = [],
): ProveedorTablaRow[] {
  const query = filtros.search.trim().toLocaleLowerCase();
  const categoria = filtros.categoriaId === "TODAS"
    ? null
    : categorias.find((item) => String(item.id) === filtros.categoriaId)?.nombre.toLocaleLowerCase() ?? null;
  const marca = filtros.marcaId === "TODAS"
    ? null
    : marcas.find((item) => String(item.id) === filtros.marcaId)?.nombre.toLocaleLowerCase() ?? null;

  return rows.flatMap((row) => {
    if (filtros.estado === "activos" && !row.activo) return [];
    if (filtros.estado === "inactivos" && row.activo) return [];
    if (query && !row.nombre.toLocaleLowerCase().includes(query)) {
      return [];
    }

    const productos = row.productos.filter((producto) =>
      (!categoria || producto.categoria.toLocaleLowerCase() === categoria) &&
      (!marca || producto.marca.toLocaleLowerCase() === marca),
    );
    if ((categoria || marca) && productos.length === 0) return [];

    return [{
      ...row,
      productos,
      totalProductos: categoria || marca ? productos.length : row.totalProductos,
    }];
  });
}

export function filtrosDetalleIniciales(): ProveedoresDetalleFiltros {
  return { search: "", estado: "todos", categoriaId: "TODAS", marcaId: "TODAS" };
}

/** A changed detail filter always starts the filtered result at its first page. */
export function paginaDetalleTrasCambiarFiltros(_paginaActual: number): number {
  return _paginaActual > 1 ? 1 : _paginaActual;
}
