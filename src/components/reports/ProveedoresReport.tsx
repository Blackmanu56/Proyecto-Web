"use client";

import React, { useEffect, useMemo, useState, useRef } from "react";
import type { ProveedoresDashboard, ProveedorTablaRow } from "@/actions/informes";
import { filtrarProveedoresDetalle, filtrosDetalleIniciales, paginaDetalleTrasCambiarFiltros, type ProveedoresDetalleFiltros } from "@/lib/proveedores-filtros";
import ChartWrapper, { CHART_COLORS } from "@/components/ui/ChartWrapper";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from "@/components/ui/select";
import { formatCurrency, formatDate, formatDateShort } from "@/lib/utils";
import {
  ArrowDown, ArrowUp, ArrowUpDown, ChevronLeft, ChevronRight, ChevronsLeft, ChevronsRight, Eye, Printer,
} from "lucide-react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart as RePie,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import DetalleProveedorModal from "./DetalleProveedorModal";

const inputClass =
  "w-full bg-[var(--card)] border border-[var(--border)] rounded-lg px-3 py-2 text-sm text-[var(--text)] placeholder-[var(--text-secondary)] focus:outline-none focus:ring-2 focus:ring-[var(--brand)]/40 focus:border-[var(--brand)] transition";

const sectionHeaderClass =
  "text-xs font-bold text-[var(--text-muted)] uppercase tracking-wider";

const tableCellHeader =
  "px-4 py-3 print:px-1.5 print:py-1.5 text-xs print:text-[10px] font-bold text-[var(--text-muted)] print:text-gray-800 uppercase tracking-wider";

const tooltipStyle = {
  contentStyle: {
    backgroundColor: "var(--card)",
    border: "1px solid var(--border)",
    borderRadius: "8px",
    color: "var(--text)",
    fontSize: 12,
    padding: "10px 14px",
  },
  itemStyle: { color: "var(--text)" },
  labelStyle: { color: "var(--text-muted)" },
};

type SubViewId = "analisis" | "detalle";

interface Props {
  initialData: ProveedoresDashboard;
  userRole?: string;
}

// Estado de stock de un producto: Sin stock / Stock bajo / Normal
// ── Fragmento: tarjeta KPI ─────────────────────────────────────────────
function KpiCard({
  label,
  value,
  sub,
}: {
  label: string;
  value: React.ReactNode;
  sub?: string;
}) {
  return (
    <div className="bg-[var(--card)] border border-[var(--border)] rounded-lg px-2 py-1.5 desk:p-3 text-center flex flex-col items-center justify-center">
      <div className="text-[11px] desk:text-xs font-semibold text-[var(--text-muted)] mb-0.5 desk:mb-1">{label}</div>
      <div className="text-xs desk:text-sm font-bold text-[var(--text)] break-words">{value}</div>
      {sub && <div className="text-[10px] text-[var(--text-secondary)] mt-0.5">{sub}</div>}
    </div>
  );
}

function FilterSelect({
  label,
  value,
  onChange,
  options,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  options: [string, string][];
}) {
  return (
    <div>
      <label className="block text-xs font-semibold text-[var(--text-muted)] mb-1">{label}</label>
      <Select value={value} onValueChange={onChange}>
        <SelectTrigger className={inputClass}><SelectValue /></SelectTrigger>
        <SelectContent>{options.map(([optionValue, optionLabel]) => <SelectItem key={optionValue} value={optionValue}>{optionLabel}</SelectItem>)}</SelectContent>
      </Select>
    </div>
  );
}

// ── Tooltip del pie: "{nombre}: {porcentaje}% del catálogo" ────────────
// eslint-disable-next-line @typescript-eslint/no-explicit-any
function PieTooltip({ active, payload }: any) {
  if (!active || !payload?.length) return null;
  const p = payload[0].payload;
  return (
    <div style={tooltipStyle.contentStyle}>
      <p style={{ ...tooltipStyle.labelStyle, marginBottom: 2 }}>{p.nombre}</p>
      <p style={tooltipStyle.itemStyle}>
        <strong>{p.porcentaje}%</strong> del catálogo
      </p>
    </div>
  );
}


type SortKeyProveedor =
  | "nombre"
  | "contacto"
  | "totalProductos"
  | "aReponer"
  | "sinStock"
  | "totalGastado"
  | "ultimaCompra"
  | "activo";

const DEFAULT_SORT_DIR_PROV: Record<SortKeyProveedor, "asc" | "desc"> = {
  nombre: "asc",
  contacto: "asc",
  totalProductos: "desc",
  aReponer: "desc",
  sinStock: "desc",
  totalGastado: "desc",
  ultimaCompra: "desc",
  activo: "asc",
};

// ── Vista: tabla de proveedores con detalle en modal ───────────────────
function TablaProveedoresSection({ data, page, onPageChange, onViewDetail, isPrint }: {
  data: ProveedoresDashboard;
  page: number;
  onPageChange: (page: number) => void;
  onViewDetail: (r: ProveedorTablaRow) => void;
  isPrint?: boolean;
}) {
  const [pageSize, setPageSize] = useState(20);
  const tableRef = useRef<HTMLDivElement>(null);

  const handlePageChange = (newPage: number) => {
    onPageChange(newPage);
    tableRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
  };
  const [sortKey, setSortKey] = useState<SortKeyProveedor | null>(null);
  const [sortDir, setSortDir] = useState<"asc" | "desc">("asc");

  const handleSort = (key: SortKeyProveedor) => {
    if (sortKey !== key) {
      setSortKey(key);
      setSortDir(DEFAULT_SORT_DIR_PROV[key]);
    } else {
      const defaultDir = DEFAULT_SORT_DIR_PROV[key];
      if (sortDir === defaultDir) {
        setSortDir(defaultDir === "desc" ? "asc" : "desc");
      } else {
        setSortKey(null);
        setSortDir(defaultDir);
      }
    }
  };

  const renderSortIndicator = (key: SortKeyProveedor) => {
    if (sortKey !== key) {
      return <ArrowUpDown size={12} className="text-[var(--text-muted)] opacity-50 print:hidden" />;
    }
    return sortDir === "asc" ? (
      <ArrowUp size={12} className="text-[var(--brand)] print:hidden" />
    ) : (
      <ArrowDown size={12} className="text-[var(--brand)] print:hidden" />
    );
  };

  const filtered = data.proveedores;

  // Lookups para columnas "A reponer"/"Sin stock" y valor de inventario a costo
  const repoMap = useMemo(
    () => new Map(data.reposicionResumen.map((r) => [r.proveedorId, r])),
    [data]
  );
  const sorted = useMemo(() => {
    if (!sortKey) return filtered;
    return [...filtered].sort((a, b) => {
      let cmp = 0;
      switch (sortKey) {
        case "nombre":
          cmp = a.nombre.localeCompare(b.nombre);
          break;
        case "contacto": {
          const contactoA = a.email === "—" ? a.telefono : a.email;
          const contactoB = b.email === "—" ? b.telefono : b.email;
          cmp = contactoA.localeCompare(contactoB);
          break;
        }
        case "totalProductos":
          cmp = a.totalProductos - b.totalProductos;
          break;
        case "aReponer": {
          const repA = repoMap.get(a.proveedorId)?.aReponer ?? 0;
          const repB = repoMap.get(b.proveedorId)?.aReponer ?? 0;
          cmp = repA - repB;
          break;
        }
        case "sinStock": {
          const sinA = repoMap.get(a.proveedorId)?.sinStock ?? 0;
          const sinB = repoMap.get(b.proveedorId)?.sinStock ?? 0;
          cmp = sinA - sinB;
          break;
        }
        case "totalGastado":
          cmp = a.totalGastado - b.totalGastado;
          break;
        case "ultimaCompra": {
          if (!a.ultimaCompra && !b.ultimaCompra) return 0;
          if (!a.ultimaCompra) return 1;
          if (!b.ultimaCompra) return -1;
          cmp = new Date(a.ultimaCompra).getTime() - new Date(b.ultimaCompra).getTime();
          break;
        }
        case "activo":
          cmp = (a.activo ? 0 : 1) - (b.activo ? 0 : 1);
          break;
      }
      return sortDir === "desc" ? -cmp : cmp;
    });
  }, [filtered, sortKey, sortDir, repoMap]);

  const totalPages = Math.max(1, Math.ceil(sorted.length / pageSize));
  const paginaActual = Math.min(page, totalPages);
  const filas = isPrint ? sorted : sorted.slice((paginaActual - 1) * pageSize, paginaActual * pageSize);

  if (data.proveedores.length === 0) {
    return (
      <div className="bg-[var(--panel)] border border-[var(--border)] rounded-xl p-4">
        <h3 className={sectionHeaderClass + " mb-3"}>Detalle de Proveedores</h3>
        <p className="text-sm text-[var(--text-secondary)]">No hay proveedores cargados.</p>
      </div>
    );
  }

  return (
    <div ref={tableRef} className="bg-[var(--panel)] print:bg-white border border-[var(--border)] print:border-gray-300 rounded-xl overflow-hidden">
      <div className="overflow-x-auto scrollbar-thin print:overflow-visible">
        <table className="w-full text-sm min-w-[780px] print:min-w-0 print:w-full print:text-[10px]">
          <thead>
            <tr className="border-b border-[var(--border)] print:border-gray-300 whitespace-nowrap print:whitespace-normal bg-[var(--card)] print:bg-gray-100">
              <th onClick={() => handleSort("nombre")} className={tableCellHeader + " text-left cursor-pointer select-none hover:text-[var(--text)] transition-colors"}>
                <span className="inline-flex items-center gap-1">
                  Proveedor
                  {renderSortIndicator("nombre")}
                </span>
              </th>
              <th onClick={() => handleSort("contacto")} className={tableCellHeader + " text-left cursor-pointer select-none hover:text-[var(--text)] transition-colors print:hidden"}>
                <span className="inline-flex items-center gap-1">
                  Contacto
                  {renderSortIndicator("contacto")}
                </span>
              </th>
              <th onClick={() => handleSort("totalProductos")} className={tableCellHeader + " text-right cursor-pointer select-none hover:text-[var(--text)] transition-colors"}>
                <span className="inline-flex items-center justify-end gap-1">
                  Productos
                  {renderSortIndicator("totalProductos")}
                </span>
              </th>
              <th onClick={() => handleSort("aReponer")} className={tableCellHeader + " text-right cursor-pointer select-none hover:text-[var(--text)] transition-colors"}>
                <span className="inline-flex items-center justify-end gap-1">
                  A reponer
                  {renderSortIndicator("aReponer")}
                </span>
              </th>
              <th onClick={() => handleSort("sinStock")} className={tableCellHeader + " text-right cursor-pointer select-none hover:text-[var(--text)] transition-colors"}>
                <span className="inline-flex items-center justify-end gap-1">
                  Sin stock
                  {renderSortIndicator("sinStock")}
                </span>
              </th>
              <th onClick={() => handleSort("totalGastado")} className={tableCellHeader + " text-right cursor-pointer select-none hover:text-[var(--text)] transition-colors"}>
                <span className="inline-flex items-center justify-end gap-1">
                  Total Gastado
                  {renderSortIndicator("totalGastado")}
                </span>
              </th>
              <th onClick={() => handleSort("ultimaCompra")} className={tableCellHeader + " text-left cursor-pointer select-none hover:text-[var(--text)] transition-colors"}>
                <span className="inline-flex items-center gap-1">
                  Última Compra
                  {renderSortIndicator("ultimaCompra")}
                </span>
              </th>
              <th onClick={() => handleSort("activo")} className={tableCellHeader + " text-center cursor-pointer select-none hover:text-[var(--text)] transition-colors"}>
                <span className="inline-flex items-center justify-center gap-1">
                  Estado
                  {renderSortIndicator("activo")}
                </span>
              </th>
              <th className={tableCellHeader + " text-center print:hidden"}>Det.</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[var(--border)] print:divide-gray-300">
            {filas.map((r) => {
              const repo = repoMap.get(r.proveedorId);
              return (
                <tr
                  key={r.proveedorId}
                  className="hover:bg-[var(--card)] cursor-pointer transition-colors"
                  onClick={() => onViewDetail(r)}
                >
                  <td className="px-4 py-3 print:px-1.5 print:py-1 font-semibold text-[var(--text)] print:text-black print:text-[10px] print:break-words">{r.nombre}</td>
                  <td className="px-4 py-3 print:hidden text-[var(--text-secondary)]">{r.email === "—" ? r.telefono : r.email}</td>
                  <td className="px-4 py-3 print:px-1.5 print:py-1 text-right text-[var(--text)] print:text-gray-800 print:text-[10px]">{r.totalProductos}</td>
                  <td className="px-4 py-3 print:px-1.5 print:py-1 text-right text-[var(--text)] print:text-gray-800 print:text-[10px]">{repo?.aReponer ?? 0}</td>
                  <td className="px-4 py-3 print:px-1.5 print:py-1 text-right text-[var(--text)] print:text-gray-800 print:text-[10px]">{repo?.sinStock ?? 0}</td>
                  <td className="px-4 py-3 print:px-1.5 print:py-1 text-right font-semibold text-[var(--text)] print:text-black print:text-[10px]">{formatCurrency(r.totalGastado)}</td>
                  <td className="px-4 py-3 print:px-1.5 print:py-1 text-[var(--text-secondary)] print:text-gray-700 print:text-[10px] whitespace-nowrap">
                    {r.ultimaCompra ? formatDateShort(new Date(r.ultimaCompra)) : "—"}
                  </td>
                  <td className="px-4 py-3 print:px-1.5 print:py-1 text-center">
                    <Badge variant={r.activo ? "success" : "danger"} className="print:text-[9px] print:px-1 print:py-0">{r.activo ? "Activo" : "Inactivo"}</Badge>
                  </td>
                  <td className="px-4 py-3 text-center print:hidden">
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={(e) => {
                        e.stopPropagation();
                        onViewDetail(r);
                      }}
                      className="h-8 w-8 p-0 hover:bg-[var(--border)] text-[var(--text-muted)] hover:text-[var(--text)]"
                      title="Ver detalle del proveedor"
                    >
                      <Eye size={14} />
                    </Button>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      {/* Barra de Paginación */}
      {filtered.length > 0 && (
        <div className="print:hidden flex items-center justify-between px-4 py-3 border-t border-[var(--border)] bg-[var(--card)]/50 gap-4 flex-wrap text-xs text-[var(--text-muted)]">
          <div className="flex items-center gap-2">
            <span>
              Mostrando{" "}
              <strong className="text-[var(--text)]">
                {Math.min((paginaActual - 1) * pageSize + 1, filtered.length)}
              </strong>{" "}
              a{" "}
              <strong className="text-[var(--text)]">
                {Math.min(paginaActual * pageSize, filtered.length)}
              </strong>{" "}
              de <strong className="text-[var(--text)]">{filtered.length}</strong> proveedores
            </span>
          </div>

          <div className="flex items-center gap-4">
            <div className="flex items-center gap-2">
              <span>Filas por página:</span>
              <select
                value={pageSize}
                onChange={(e) => {
                  setPageSize(Number(e.target.value));
                  handlePageChange(1);
                }}
                className="bg-[var(--card)] border border-[var(--border)] rounded px-2 py-1 text-xs text-[var(--text)] focus:outline-none"
              >
                <option value={10}>10</option>
                <option value={20}>20</option>
                <option value={50}>50</option>
              </select>
            </div>

            <div className="flex items-center gap-1">
              <button
                onClick={() => handlePageChange(1)}
                disabled={paginaActual <= 1}
                className="p-1.5 rounded bg-[var(--card)] border border-[var(--border)] text-[var(--text)] hover:bg-[var(--panel)] disabled:opacity-40 disabled:cursor-not-allowed transition"
                title="Primera página"
              >
                <ChevronsLeft size={14} />
              </button>
              <button
                onClick={() => handlePageChange(Math.max(1, paginaActual - 1))}
                disabled={paginaActual <= 1}
                className="p-1.5 rounded bg-[var(--card)] border border-[var(--border)] text-[var(--text)] hover:bg-[var(--panel)] disabled:opacity-40 disabled:cursor-not-allowed transition"
                title="Página anterior"
              >
                <ChevronLeft size={14} />
              </button>
              <span className="px-2">
                Página <strong>{paginaActual}</strong> de <strong>{totalPages}</strong>
              </span>
              <button
                onClick={() => handlePageChange(Math.min(totalPages, paginaActual + 1))}
                disabled={paginaActual >= totalPages}
                className="p-1.5 rounded bg-[var(--card)] border border-[var(--border)] text-[var(--text)] hover:bg-[var(--panel)] disabled:opacity-40 disabled:cursor-not-allowed transition"
                title="Página siguiente"
              >
                <ChevronRight size={14} />
              </button>
              <button
                onClick={() => handlePageChange(totalPages)}
                disabled={paginaActual >= totalPages}
                className="p-1.5 rounded bg-[var(--card)] border border-[var(--border)] text-[var(--text)] hover:bg-[var(--panel)] disabled:opacity-40 disabled:cursor-not-allowed transition"
                title="Última página"
              >
                <ChevronsRight size={14} />
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

// ── Componente principal ───────────────────────────────────────────────
export default function ProveedoresReport({ initialData }: Props) {
  // Sub-módulos: Análisis | Detalle de proveedores | Reposición
  const [activeSubView, setActiveSubView] = useState<SubViewId>("analisis");

  // Analysis always renders this immutable, global snapshot. Detail filtering
  // is local to the detail submodule and cannot contaminate analysis state.
  const data = initialData;
  const [filtrosDetalle, setFiltrosDetalle] = useState<ProveedoresDetalleFiltros>(filtrosDetalleIniciales);
  const [paginaDetalle, setPaginaDetalle] = useState(1);
  const [selectedProveedor, setSelectedProveedor] = useState<ProveedorTablaRow | null>(null);
  const [printSection, setPrintSection] = useState<string | null>(null);

  useEffect(() => {
    if (printSection) {
      const t = setTimeout(() => {
        window.print();
        setPrintSection(null);
      }, 100);
      return () => clearTimeout(t);
    }
  }, [printSection]);

  const detalleData = useMemo(() => ({
    ...data,
    proveedores: filtrarProveedoresDetalle(data.proveedores, filtrosDetalle, data.filtros.categorias, data.filtros.marcas),
  }), [data, filtrosDetalle]);

  const actualizarFiltrosDetalle = (patch: Partial<ProveedoresDetalleFiltros>) => {
    setFiltrosDetalle((filtros) => ({ ...filtros, ...patch }));
    setPaginaDetalle(paginaDetalleTrasCambiarFiltros(paginaDetalle));
  };

  const { resumen } = data;

  return (
    <div className="space-y-4">
      {/* Selector de sub-vista */}
      <div className="print:hidden flex flex-wrap gap-1 bg-[var(--panel)] border border-[var(--border)] rounded-xl p-1">
        {(["analisis", "detalle"] as SubViewId[]).map((v) => (
          <button
            key={v}
            onClick={() => setActiveSubView(v)}
            className={`px-3 py-1.5 text-xs font-semibold rounded-lg transition-all ${
              activeSubView === v
                ? "bg-[var(--brand)] text-white"
                : "bg-[var(--card)] text-[var(--text-muted)] hover:text-[var(--text)] border border-[var(--border)]"
            }`}
          >
            {v === "analisis"
              ? "Análisis"
              : "Detalle de proveedores"}
          </button>
        ))}
      </div>

      <div className="print:bg-white print:text-black space-y-4">
        {/* Encabezado de impresión */}
        <div className="hidden print:block text-center mb-6">
          <h2 className="text-xl font-black uppercase">CHOPPER REPUESTOS</h2>
          <p className="text-sm">
            Informe de Proveedores —{" "}
            {activeSubView === "analisis"
              ? "Análisis"
              : "Detalle de Proveedores"}
          </p>
          <p className="text-xs text-gray-500">Generado: {formatDate(new Date())}</p>
          <hr className="my-2 border-gray-300" />
        </div>

        {/* ── 1. SUBMÓDULO ANÁLISIS ── */}
        {activeSubView === "analisis" && (
          <>
            {/* Resumen KPI */}
            <div className="print:hidden bg-[var(--panel)] border border-[var(--border)] rounded-xl p-2 desk:p-4">
              <h3 className={sectionHeaderClass + " mb-1.5 desk:mb-3"}>Resumen</h3>
              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-1.5 desk:gap-3">
                <KpiCard
                  label="Total de Proveedores"
                  value={resumen.totalProveedores}
                />
                <KpiCard
                  label="Activos"
                  value={resumen.activos}
                />
                <KpiCard
                  label="Inactivos"
                  value={resumen.inactivos}
                />
                <KpiCard
                  label="Productos con Proveedor"
                  value={resumen.productosConProveedor}
                />
                <KpiCard
                  label="Proveedores sin Compras"
                  value={resumen.proveedoresSinCompras}
                  sub={resumen.proveedoresSinCompras > 0 ? "requieren atención" : "al día"}
                />
                <KpiCard
                  label="Proveedor Principal"
                  value={resumen.proveedorPrincipal ? resumen.proveedorPrincipal.nombre : "—"}
                  sub={resumen.proveedorPrincipal ? `${resumen.proveedorPrincipal.productos} producto(s)` : undefined}
                />
              </div>
            </div>

            {/* Fila de gráficos */}
            <div>
              <div className="grid grid-cols-1 lg:grid-cols-3 gap-4 min-w-0">
                <ChartWrapper title="Productos por Proveedor" height={260}>
                  {data.productosPorProveedor.length > 0 ? (
                    <BarChart data={data.productosPorProveedor} layout="vertical" margin={{ left: 24, right: 16 }}>
                      <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" />
                      <XAxis type="number" stroke="var(--text-muted)" fontSize={11} allowDecimals={false} />
                      <YAxis type="category" dataKey="nombre" width={110} stroke="var(--text-muted)" fontSize={11} tickFormatter={(v: string) => (v.length > 14 ? v.slice(0, 13) + "…" : v)} />
                      <Tooltip {...tooltipStyle} cursor={false} />
                      <Bar dataKey="cantidad" name="Productos" fill={CHART_COLORS[0]} radius={[0, 4, 4, 0]} />
                    </BarChart>
                  ) : (
                    <div className="h-[260px] flex items-center justify-center text-sm text-[var(--text-secondary)]">
                      Sin productos para los filtros seleccionados.
                    </div>
                  )}
                </ChartWrapper>

                <ChartWrapper title="Participación del Catálogo" height={260}>
                  {data.participacion.length > 0 ? (
                    <RePie>
                      <Pie
                        data={data.participacion}
                        dataKey="totalProductos"
                        nameKey="nombre"
                        innerRadius={55}
                        outerRadius={85}
                        paddingAngle={2}
                      >
                        {data.participacion.map((entry, i) => (
                          <Cell key={entry.proveedorId} fill={CHART_COLORS[i % CHART_COLORS.length]} />
                        ))}
                      </Pie>
                      <Tooltip content={<PieTooltip />} />
                    </RePie>
                  ) : (
                    <div className="h-[260px] flex items-center justify-center text-sm text-[var(--text-secondary)]">
                      Sin datos para los filtros seleccionados.
                    </div>
                  )}
                </ChartWrapper>

                <ChartWrapper title="Valor en Costo por Proveedor" height={260}>
                  {data.valorCostoPorProveedor.length > 0 ? (
                    <BarChart data={data.valorCostoPorProveedor} layout="vertical" margin={{ left: 24, right: 16 }}>
                      <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" />
                      <XAxis type="number" stroke="var(--text-muted)" fontSize={11} tickFormatter={(v: number) => `$${v}`} />
                      <YAxis type="category" dataKey="nombre" width={110} stroke="var(--text-muted)" fontSize={11} tickFormatter={(v: string) => (v.length > 14 ? v.slice(0, 13) + "…" : v)} />
                      <Tooltip {...tooltipStyle} cursor={false} formatter={(value: number) => formatCurrency(value)} />
                      <Bar dataKey="valor" name="Valor a costo" fill={CHART_COLORS[1]} radius={[0, 4, 4, 0]} />
                    </BarChart>
                  ) : (
                    <div className="h-[260px] flex items-center justify-center text-sm text-[var(--text-secondary)]">
                      Sin inventario a costo para los filtros seleccionados.
                    </div>
                  )}
                </ChartWrapper>
              </div>
            </div>
          </>
        )}

        {/* ── 2. SUBMÓDULO DETALLE DE PROVEEDORES ── */}
        {activeSubView === "detalle" && (
          <div
            className="report-section space-y-4"
            data-section-id="tabla"
            data-print-active={printSection === "tabla" || printSection === null ? "true" : null}
          >
            <div className="flex items-center justify-between mb-2 print:hidden">
              <h3 className={sectionHeaderClass}>
                Detalle de Proveedores ({detalleData.proveedores.length} proveedores)
              </h3>
              <button
                type="button"
                className="p-1.5 rounded-lg bg-[var(--card)] text-[var(--text-muted)] hover:text-[var(--brand)] hover:bg-[var(--border)] transition print:hidden"
                onClick={() => setPrintSection("tabla")}
                title="Imprimir tabla"
              >
                <Printer size={12} />
              </button>
            </div>
            <div className="print:hidden bg-[var(--panel)] border border-[var(--border)] rounded-xl p-4 space-y-3">
              <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-[var(--text-muted)] mb-1">Buscar proveedor</label>
                   <input value={filtrosDetalle.search} onChange={(e) => actualizarFiltrosDetalle({ search: e.target.value })} placeholder="Buscar por nombre..." className={inputClass} />
                 </div>
                 <FilterSelect label="Estado" value={filtrosDetalle.estado} onChange={(value) => actualizarFiltrosDetalle({ estado: value as ProveedoresDetalleFiltros["estado"] })} options={[["todos", "Todos"], ["activos", "Activos"], ["inactivos", "Inactivos"]]} />
                 <FilterSelect label="Categoría" value={filtrosDetalle.categoriaId} onChange={(value) => actualizarFiltrosDetalle({ categoriaId: value })} options={[["TODAS", "Todas las categorías"], ...data.filtros.categorias.map((item) => [String(item.id), item.nombre] as [string, string])]} />
                 <FilterSelect label="Marca" value={filtrosDetalle.marcaId} onChange={(value) => actualizarFiltrosDetalle({ marcaId: value })} options={[["TODAS", "Todas las marcas"], ...data.filtros.marcas.map((item) => [String(item.id), item.nombre] as [string, string])]} />
              </div>
              <div className="flex items-center justify-between text-xs text-[var(--text-muted)]">
                <span>Mostrando <strong>{detalleData.proveedores.length}</strong> de <strong>{data.proveedores.length}</strong> proveedores</span>
                 {JSON.stringify(filtrosDetalle) !== JSON.stringify(filtrosDetalleIniciales()) && <button type="button" onClick={() => { setFiltrosDetalle(filtrosDetalleIniciales()); setPaginaDetalle(paginaDetalleTrasCambiarFiltros(paginaDetalle)); }} className="text-[var(--brand)] hover:underline font-semibold">Limpiar filtros</button>}
              </div>
            </div>
            <TablaProveedoresSection
              data={detalleData}
              page={paginaDetalle}
              onPageChange={setPaginaDetalle}
              onViewDetail={(r) => setSelectedProveedor(r)}
              isPrint={printSection === "tabla"}
            />
          </div>
        )}

        
      </div>

      {/* Modal de Detalle de Proveedor */}
      {selectedProveedor && (
        <DetalleProveedorModal
          proveedor={selectedProveedor}
          onClose={() => setSelectedProveedor(null)}
        />
      )}

      
    </div>
  );
}
