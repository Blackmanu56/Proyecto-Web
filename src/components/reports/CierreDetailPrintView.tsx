"use client";

import React, { useEffect, useState } from "react";
import { getDetalleCierre } from "@/actions/informes";
import type { DetalleCierreCompleto } from "@/actions/informes";
import { formatCurrency } from "@/lib/utils";
import { formatMovimientoDescripcion } from "@/lib/movimiento-format";
import { formatArqueoDiferencia } from "@/lib/caja-arqueo-display";
import { crearModeloImpresionCierre } from "@/lib/cierre-print";

interface CierreDetailPrintViewProps {
  cajaId: number;
}

function fechaHora(fecha: string): { fecha: string; hora: string } {
  const [dia, hora = ""] = fecha.split(" ");
  return { fecha: dia, hora };
}

function estadoDiferencia(diferencia: number | null): string {
  if (diferencia === null) return "Sin arqueo";
  if (diferencia === 0) return "Balance correcto";
  return diferencia < 0 ? "Faltante" : "Sobrante";
}

export default function CierreDetailPrintView({ cajaId }: CierreDetailPrintViewProps) {
  const [detalleData, setDetalleData] = useState<DetalleCierreCompleto | null>(null);

  useEffect(() => {
    getDetalleCierre(cajaId).then(setDetalleData);
  }, [cajaId]);

  useEffect(() => {
    if (!detalleData) return;
    const style = document.createElement("style");
    style.id = "informes-cierre-print-page-style";
    style.textContent = "@page { size: A4 landscape; margin: 9mm; }";
    document.head.appendChild(style);
    const timer = setTimeout(() => window.print(), 150);
    return () => {
      clearTimeout(timer);
      style.remove();
    };
  }, [detalleData]);

  if (!detalleData) return null;

  const modelo = crearModeloImpresionCierre(detalleData);
  const impreso = new Date();
  const diferenciaClass = detalleData.diferencia === null
    ? "cierre-print-muted"
    : detalleData.diferencia === 0
      ? "cierre-print-positive"
      : "cierre-print-negative";

  return (
    <section className="informes-cierre-print" aria-label={`Impresión del cierre ${cajaId}`}>
      <header className="cierre-print-header">
        {/* eslint-disable-next-line @next/next/no-img-element -- Print markup uses the existing direct logo asset. */}
        <img src="/logo.png" alt="Logo de Chopper Repuestos" />
        <div>
          <p className="cierre-print-kicker">Informes · Cierres</p>
          <h1>Detalle de cierre de caja</h1>
        </div>
        <div className="cierre-print-header-id">Caja #{String(cajaId).padStart(4, "0")}</div>
      </header>

      <div className="cierre-print-meta">
        <div><span>Caja</span><strong>#{String(cajaId).padStart(4, "0")}</strong></div>
        <div><span>Cajero / usuario</span><strong>{detalleData.usuario}</strong></div>
        <div><span>Apertura</span><strong>{detalleData.fechaApertura}</strong></div>
        <div><span>Cierre</span><strong>{detalleData.fechaCierre || "—"}</strong></div>
        <div><span>Estado</span><strong>{detalleData.estado}</strong></div>
        <div><span>Impreso</span><strong>{impreso.toLocaleDateString("es-AR")} {impreso.toLocaleTimeString("es-AR", { hour: "2-digit", minute: "2-digit" })}</strong></div>
      </div>
      {detalleData.usuarioCierre && <p className="cierre-print-note"><b>Cerró:</b> @{detalleData.usuarioCierre}</p>}
      {detalleData.observacionCierre && <p className="cierre-print-note"><b>Observación:</b> {detalleData.observacionCierre}</p>}

      <section className="cierre-print-section">
        <h2>Arqueo</h2>
        <div className="cierre-print-cards">
          <div><span>Monto inicial</span><strong>{formatCurrency(detalleData.montoInicial)}</strong></div>
          <div><span>Total esperado</span><strong>{formatCurrency(detalleData.totalEsperado)}</strong></div>
          <div><span>Total contado real</span><strong>{detalleData.totalContado === null ? "Sin arqueo" : formatCurrency(detalleData.totalContado)}</strong></div>
          <div className={diferenciaClass}><span>Diferencia</span><strong>{estadoDiferencia(detalleData.diferencia)}</strong><small>{formatArqueoDiferencia(detalleData.diferencia)}</small></div>
        </div>
      </section>

      <section className="cierre-print-section">
        <h2>Resumen de operaciones</h2>
        <div className="cierre-print-summary">
          <div className="cierre-print-positive"><span>Ingresos ({modelo.ingresos.length})</span><strong>{formatCurrency(modelo.totalIngresos)}</strong></div>
          <div className="cierre-print-negative"><span>Egresos ({modelo.egresos.length})</span><strong>{formatCurrency(modelo.totalEgresos)}</strong></div>
          <div className={modelo.resultadoNeto >= 0 ? "cierre-print-positive" : "cierre-print-negative"}><span>Resultado neto</span><strong>{modelo.resultadoNeto >= 0 ? "+" : ""}{formatCurrency(modelo.resultadoNeto)}</strong></div>
        </div>
      </section>

      <section className="cierre-print-section">
        <h2>Detalle cronológico de movimientos</h2>
        {modelo.movimientos.length === 0 ? (
          <p className="cierre-print-empty">Sin movimientos registrados.</p>
        ) : (
          <table className="cierre-print-table">
            <thead><tr><th>Fecha</th><th>Hora</th><th>Concepto</th><th>Tipo</th><th className="cierre-print-number">Monto</th><th>Usuario</th></tr></thead>
            <tbody>{modelo.movimientos.map((movimiento) => {
              const partes = fechaHora(movimiento.fecha);
              const ingreso = movimiento.tipo === "INGRESO";
              return <tr key={movimiento.id} className={ingreso ? "cierre-print-income" : "cierre-print-expense"}>
                <td>{partes.fecha}</td><td>{partes.hora}</td><td>{formatMovimientoDescripcion(movimiento.descripcion)}</td>
                <td>{ingreso ? "Ingreso" : movimiento.tipo === "EGRESO" ? "Egreso" : movimiento.tipo}</td>
                <td className="cierre-print-number">{ingreso ? "+" : "-"}{formatCurrency(movimiento.monto)}</td><td>@{movimiento.usuario}</td>
              </tr>;
            })}</tbody>
          </table>
        )}
      </section>

      <footer className="cierre-print-footer">Chopper Repuestos · Informe generado desde Informes · Caja #{cajaId}</footer>
    </section>
  );
}
