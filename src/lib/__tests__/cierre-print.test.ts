import { describe, expect, it } from "vitest";
import { crearModeloImpresionCierre } from "@/lib/cierre-print";
import type { DetalleCierreCompleto } from "@/actions/informes";

const detalle = (movimientos: DetalleCierreCompleto["movimientos"]): DetalleCierreCompleto => ({
  id: 4, fechaApertura: "01/01/2026 08:00", fechaCierre: "01/01/2026 18:00", usuario: "cajero",
  montoInicial: 100, totalVentas: 0, estado: "CERRADA", totalEsperado: 150, totalContado: 150,
  ingresos: 0, egresos: 0, gastosManuales: 0, diferencia: 0, usuarioCierre: null,
  observacionCierre: null, movimientos,
});

describe("crearModeloImpresionCierre", () => {
  it("orders movements chronologically and calculates operation totals", () => {
    const model = crearModeloImpresionCierre(detalle([
      { id: 2, tipo: "EGRESO", monto: 20, descripcion: "Compra", fecha: "01/01/2026 12:00", usuario: "ana", ventaId: null },
      { id: 1, tipo: "INGRESO", monto: 70, descripcion: "Venta", fecha: "01/01/2026 10:00", usuario: "ana", ventaId: 3 },
    ]));

    expect(model.movimientos.map(({ id }) => id)).toEqual([1, 2]);
    expect(model.totalIngresos).toBe(70);
    expect(model.totalEgresos).toBe(20);
    expect(model.resultadoNeto).toBe(50);
  });
});
