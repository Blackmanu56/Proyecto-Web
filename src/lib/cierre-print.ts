import type { DetalleCierreCompleto } from "@/actions/informes";

export interface CierrePrintModel {
  ingresos: DetalleCierreCompleto["movimientos"];
  egresos: DetalleCierreCompleto["movimientos"];
  movimientos: DetalleCierreCompleto["movimientos"];
  totalIngresos: number;
  totalEgresos: number;
  resultadoNeto: number;
}

function fechaComparable(fecha: string): number {
  const match = fecha.match(/^(\d{2})\/(\d{2})\/(\d{4})(?: (\d{2}):(\d{2}))?/);
  if (match) {
    return new Date(
      Number(match[3]), Number(match[2]) - 1, Number(match[1]),
      Number(match[4] ?? 0), Number(match[5] ?? 0)
    ).getTime();
  }
  return new Date(fecha).getTime();
}

export function crearModeloImpresionCierre(
  detalle: DetalleCierreCompleto
): CierrePrintModel {
  const movimientos = [...detalle.movimientos].sort((a, b) => {
    const porFecha = fechaComparable(a.fecha) - fechaComparable(b.fecha);
    return porFecha !== 0 ? porFecha : a.id - b.id;
  });
  const ingresos = movimientos.filter((movimiento) => movimiento.tipo === "INGRESO");
  const egresos = movimientos.filter((movimiento) => movimiento.tipo === "EGRESO");
  const totalIngresos = ingresos.reduce((total, movimiento) => total + movimiento.monto, 0);
  const totalEgresos = egresos.reduce((total, movimiento) => total + movimiento.monto, 0);

  return {
    ingresos,
    egresos,
    movimientos,
    totalIngresos,
    totalEgresos,
    resultadoNeto: totalIngresos - totalEgresos,
  };
}
