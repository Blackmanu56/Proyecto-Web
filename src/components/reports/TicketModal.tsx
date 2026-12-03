"use client";

import React, { useState, useEffect, useRef } from "react";
import { getDetalleVenta } from "@/actions/informes";
import type { DetalleVentaCompleto } from "@/actions/informes";
import { formatCurrency } from "@/lib/utils";
import { X, Loader2, Printer, FileText } from "lucide-react";

interface Props {
  ventaId: number;
  onClose: () => void;
}

const getPaymentLabel = (m: string | null, cuotas?: number | null) => {
  if (!m) return "No especificado";
  const map: Record<string, string> = {
    EFECTIVO: "Efectivo",
    TRANSFERENCIA: "Transferencia",
    TARJETA_DEBITO: "Débito",
    TARJETA_CREDITO: cuotas ? `Crédito (${cuotas} cuotas)` : "Crédito",
    CUENTA_CORRIENTE: "Cuenta Corriente",
  };
  return map[m] || m;
};

const getComprobanteLabel = (t?: string | null) => {
  if (!t) return "FACTURA B";
  const map: Record<string, string> = {
    FACTURA_A: "FACTURA A",
    FACTURA_B: "FACTURA B",
    FACTURA_C: "FACTURA C",
    RECIBO_X: "RECIBO X",
  };
  return map[t] || t.replace("_", " ");
};

export default function TicketModal({ ventaId, onClose }: Props) {
  const [data, setData] = useState<DetalleVentaCompleto | null>(null);
  const [loading, setLoading] = useState(true);
  const ticketRef = useRef<HTMLDivElement>(null);
  const modalRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    getDetalleVenta(ventaId).then((res) => {
      setData(res);
      setLoading(false);
    });
  }, [ventaId]);

  // Bloquear scroll de fondo, enfocar y cerrar con Escape
  useEffect(() => {
    const originalOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    modalRef.current?.focus();

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", handleKeyDown);

    return () => {
      document.body.style.overflow = originalOverflow;
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [onClose]);

  const handlePrint = () => {
    const content = ticketRef.current;
    if (!content) return;

    // Remove old overlay if exists
    const old = document.getElementById("print-overlay");
    if (old) old.remove();

    // Create overlay at body level with receipt content
    const overlay = document.createElement("div");
    overlay.id = "print-overlay";
    overlay.setAttribute(
      "style",
      "background:#fff;color:#000;padding:20px;margin:0;width:100%;max-width:none;font-family:Arial,Helvetica,sans-serif;-webkit-print-color-adjust:exact;print-color-adjust:exact;color-adjust:exact;"
    );
    overlay.innerHTML = content.innerHTML;
    document.body.appendChild(overlay);

    // Add class to body to hide other elements during print
    document.body.classList.add("print-active");

    // Print then cleanup
    setTimeout(() => {
      window.print();
      setTimeout(() => {
        overlay.remove();
        document.body.classList.remove("print-active");
      }, 500);
    }, 100);
  };

  const subtotal = data?.detalles.reduce((acc, d) => acc + d.subtotal, 0) ?? 0;
  const descuento = data?.montoDescuento ?? 0;

  return (
    <div
      className="fixed inset-0 bg-black/80 backdrop-blur-sm flex items-center justify-center z-[110] p-4 print:hidden"
      onClick={onClose}
    >
      <div
        ref={modalRef}
        tabIndex={-1}
        className="bg-[var(--card)] border border-[var(--border)] w-full max-w-2xl rounded-[var(--radius-xl)] shadow-2xl relative animate-in zoom-in-95 duration-200 max-h-[95vh] flex flex-col outline-none overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between p-4 sm:p-5 border-b border-[var(--border)] shrink-0">
          <div className="flex items-center space-x-2 text-[var(--brand)]">
            <FileText size={18} />
            <h3 className="text-base font-bold text-[var(--text)]">Comprobante de Venta</h3>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 rounded-[var(--radius-md)] text-[var(--text-secondary)] hover:text-[var(--text)] hover:bg-[var(--bg)] transition"
            title="Cerrar comprobante"
          >
            <X size={16} />
          </button>
        </div>

        {loading ? (
          <div className="flex items-center justify-center py-20">
            <Loader2 size={28} className="animate-spin text-[var(--brand)]" />
          </div>
        ) : data ? (
          <>
            {/* Receipt Content */}
            <div className="flex-1 overflow-y-auto p-4 sm:p-6 bg-[var(--bg)]/40 scrollbar-thin">
              <div
                ref={ticketRef}
                className="bg-white text-gray-900 p-6 sm:p-8 rounded font-sans text-xs shadow-sm border border-gray-200"
                style={{ maxWidth: "750px", margin: "0 auto" }}
              >
                {/* ── HEADER ── */}
                <div
                  style={{
                    display: "flex",
                    justifyContent: "space-between",
                    alignItems: "flex-start",
                    borderBottom: "2px solid #D62828",
                    paddingBottom: "16px",
                    marginBottom: "16px",
                  }}
                >
                  <div style={{ flex: 1 }}>
                    <div style={{ display: "flex", alignItems: "center", gap: "10px", marginBottom: "6px" }}>
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img src="/logo.png" alt="Logo de Chopper Repuestos" style={{ height: "48px", width: "auto" }} />
                      <span
                        style={{
                          fontSize: "20px",
                          fontWeight: 800,
                          color: "#D62828",
                          textTransform: "uppercase",
                          letterSpacing: "1px",
                        }}
                      >
                        Chopper Repuestos
                      </span>
                    </div>
                    <div style={{ fontSize: "9px", color: "#555", lineHeight: 1.5 }}>
                      Av. Roque Saenz Peña 1500<br />
                      Posadas, Misiones<br />
                      Tel: (0376) 444-5555<br />
                      Email: info@chopperrepuestos.com.ar<br />
                      CUIT: 37-32340054-6<br />
                      Condición IVA: Responsable Inscripto
                    </div>
                  </div>
                  <div style={{ textAlign: "right", minWidth: "180px" }}>
                    <div
                      style={{
                        fontSize: "16px",
                        fontWeight: 800,
                        color: "#D62828",
                        border: "2px solid #D62828",
                        padding: "6px 14px",
                        display: "inline-block",
                        marginBottom: "6px",
                      }}
                    >
                      {getComprobanteLabel(data.tipoComprobante)}
                    </div>
                    <div style={{ fontSize: "9px", color: "#555", lineHeight: 1.6, textAlign: "right" }}>
                      <div>
                        Nº: <strong>#{data.id.toString().padStart(6, "0")}</strong>
                      </div>
                      <div>
                        Fecha: <strong>{data.fecha}</strong>
                      </div>
                    </div>
                  </div>
                </div>

                {/* ── CLIENT + EMPLOYEE ── */}
                <div style={{ display: "flex", gap: "24px", marginBottom: "14px" }}>
                  <div style={{ flex: 1 }}>
                    <div
                      style={{
                        fontSize: "10px",
                        fontWeight: 700,
                        color: "#D62828",
                        textTransform: "uppercase",
                        letterSpacing: "1px",
                        borderBottom: "1px solid #e0e0e0",
                        paddingBottom: "4px",
                        marginBottom: "8px",
                      }}
                    >
                      Datos del Cliente
                    </div>
                    <div style={{ display: "flex", justifyContent: "space-between", padding: "2px 0", fontSize: "9px" }}>
                      <span style={{ color: "#1a1a1a", fontWeight: 600 }}>Nombre:</span>
                      <span style={{ color: "#1a1a1a" }}>{data.cliente.nombre}</span>
                    </div>
                    <div style={{ display: "flex", justifyContent: "space-between", padding: "2px 0", fontSize: "9px" }}>
                      <span style={{ color: "#1a1a1a", fontWeight: 600 }}>DNI/CUIT:</span>
                      <span style={{ color: "#1a1a1a" }}>
                        {data.cliente.dni}
                        {data.cliente.cuit ? ` / ${data.cliente.cuit}` : ""}
                      </span>
                    </div>
                    {data.cliente.telefono && (
                      <div style={{ display: "flex", justifyContent: "space-between", padding: "2px 0", fontSize: "9px" }}>
                        <span style={{ color: "#1a1a1a", fontWeight: 600 }}>Teléfono:</span>
                        <span style={{ color: "#1a1a1a" }}>{data.cliente.telefono}</span>
                      </div>
                    )}
                    {data.cliente.email && (
                      <div style={{ display: "flex", justifyContent: "space-between", padding: "2px 0", fontSize: "9px" }}>
                        <span style={{ color: "#1a1a1a", fontWeight: 600 }}>Email:</span>
                        <span style={{ color: "#1a1a1a" }}>{data.cliente.email}</span>
                      </div>
                    )}
                  </div>
                  <div style={{ flex: 1 }}>
                    <div
                      style={{
                        fontSize: "10px",
                        fontWeight: 700,
                        color: "#D62828",
                        textTransform: "uppercase",
                        letterSpacing: "1px",
                        borderBottom: "1px solid #e0e0e0",
                        paddingBottom: "4px",
                        marginBottom: "8px",
                      }}
                    >
                      Empleado
                    </div>
                    <div style={{ display: "flex", justifyContent: "space-between", padding: "2px 0", fontSize: "9px" }}>
                      <span style={{ color: "#1a1a1a", fontWeight: 600 }}>Vendedor:</span>
                      <span style={{ color: "#1a1a1a" }}>{data.usuario.nombreCompleto || data.usuario.username}</span>
                    </div>
                    <div style={{ display: "flex", justifyContent: "space-between", padding: "2px 0", fontSize: "9px" }}>
                      <span style={{ color: "#1a1a1a", fontWeight: 600 }}>Usuario:</span>
                      <span style={{ color: "#1a1a1a" }}>{data.usuario.username}</span>
                    </div>
                  </div>
                </div>

                {/* ── PRODUCTS TABLE ── */}
                <table style={{ width: "100%", borderCollapse: "collapse", marginBottom: "14px" }}>
                  <thead>
                    <tr>
                      <th
                        style={{
                          background: "#D62828",
                          color: "#fff",
                          fontSize: "8px",
                          fontWeight: 700,
                          textTransform: "uppercase",
                          letterSpacing: "0.5px",
                          padding: "6px 8px",
                          textAlign: "left",
                          width: "10%",
                        }}
                      >
                        Código
                      </th>
                      <th
                        style={{
                          background: "#D62828",
                          color: "#fff",
                          fontSize: "8px",
                          fontWeight: 700,
                          textTransform: "uppercase",
                          letterSpacing: "0.5px",
                          padding: "6px 8px",
                          textAlign: "left",
                          width: "38%",
                        }}
                      >
                        Producto
                      </th>
                      <th
                        style={{
                          background: "#D62828",
                          color: "#fff",
                          fontSize: "8px",
                          fontWeight: 700,
                          textTransform: "uppercase",
                          letterSpacing: "0.5px",
                          padding: "6px 8px",
                          textAlign: "center",
                          width: "10%",
                        }}
                      >
                        Cant.
                      </th>
                      <th
                        style={{
                          background: "#D62828",
                          color: "#fff",
                          fontSize: "8px",
                          fontWeight: 700,
                          textTransform: "uppercase",
                          letterSpacing: "0.5px",
                          padding: "6px 8px",
                          textAlign: "right",
                          width: "14%",
                        }}
                      >
                        P. Unit.
                      </th>
                      <th
                        style={{
                          background: "#D62828",
                          color: "#fff",
                          fontSize: "8px",
                          fontWeight: 700,
                          textTransform: "uppercase",
                          letterSpacing: "0.5px",
                          padding: "6px 8px",
                          textAlign: "right",
                          width: "12%",
                        }}
                      >
                        Descuento
                      </th>
                      <th
                        style={{
                          background: "#D62828",
                          color: "#fff",
                          fontSize: "8px",
                          fontWeight: 700,
                          textTransform: "uppercase",
                          letterSpacing: "0.5px",
                          padding: "6px 8px",
                          textAlign: "right",
                          width: "16%",
                        }}
                      >
                        Subtotal
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {data.detalles.map((det, idx) => (
                      <tr
                        key={idx}
                        style={{
                          borderBottom: "1px solid #eee",
                          background: idx % 2 === 0 ? "#fff" : "#fafafa",
                        }}
                      >
                        <td style={{ padding: "5px 8px", fontSize: "9px", color: "#1a1a1a" }}>{det.codigo || "-"}</td>
                        <td style={{ padding: "5px 8px", fontSize: "9px" }}>{det.producto}</td>
                        <td style={{ padding: "5px 8px", fontSize: "9px", textAlign: "center" }}>{det.cantidad}</td>
                        <td
                          style={{
                            padding: "5px 8px",
                            fontSize: "9px",
                            textAlign: "right",
                            fontFamily: "Consolas, monospace",
                          }}
                        >
                          {formatCurrency(det.precioUnitario)}
                        </td>
                        <td
                          style={{
                            padding: "5px 8px",
                            fontSize: "9px",
                            textAlign: "right",
                            fontFamily: "Consolas, monospace",
                          }}
                        >
                          -
                        </td>
                        <td
                          style={{
                            padding: "5px 8px",
                            fontSize: "9px",
                            textAlign: "right",
                            fontFamily: "Consolas, monospace",
                          }}
                        >
                          {formatCurrency(det.subtotal)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>

                {/* ── SUMMARY ── */}
                <div style={{ display: "flex", justifyContent: "flex-end", marginBottom: "14px" }}>
                  <div style={{ width: "280px" }}>
                    <div
                      style={{
                        display: "flex",
                        justifyContent: "space-between",
                        padding: "3px 0",
                        fontSize: "9px",
                      }}
                    >
                      <span style={{ color: "#1a1a1a" }}>Subtotal:</span>
                      <span style={{ fontFamily: "Consolas, monospace" }}>{formatCurrency(subtotal)}</span>
                    </div>
                    {descuento > 0 && (
                      <div
                        style={{
                          display: "flex",
                          justifyContent: "space-between",
                          padding: "3px 0",
                          fontSize: "9px",
                        }}
                      >
                        <span style={{ color: "#1a1a1a" }}>Descuento:</span>
                        <span
                          style={{
                            fontFamily: "Consolas, monospace",
                            color: "#D62828",
                            fontWeight: 600,
                          }}
                        >
                          -{formatCurrency(descuento)}
                        </span>
                      </div>
                    )}
                    <div
                      style={{
                        borderTop: "2px solid #D62828",
                        marginTop: "4px",
                        paddingTop: "6px",
                        display: "flex",
                        justifyContent: "space-between",
                        fontSize: "13px",
                        fontWeight: 800,
                      }}
                    >
                      <span>TOTAL:</span>
                      <span style={{ color: "#D62828", fontFamily: "Consolas, monospace" }}>
                        {formatCurrency(data.total)}
                      </span>
                    </div>
                  </div>
                </div>

                {/* ── PAYMENT ── */}
                <div
                  style={{
                    border: "1px solid #ddd",
                    borderRadius: "4px",
                    padding: "8px 12px",
                    marginBottom: "14px",
                  }}
                >
                  <div
                    style={{
                      display: "flex",
                      justifyContent: "space-between",
                      fontSize: "9px",
                      padding: "2px 0",
                    }}
                  >
                    <span style={{ color: "#1a1a1a", fontWeight: 600 }}>Forma de Pago:</span>
                    <span style={{ fontWeight: 700, color: "#1a1a1a" }}>
                      {getPaymentLabel(data.metodoPago, data.cuotas)}
                    </span>
                  </div>
                </div>

                {/* ── OBSERVATIONS ── */}
                <div
                  style={{
                    border: "1px dashed #ccc",
                    borderRadius: "4px",
                    padding: "8px 12px",
                    minHeight: "36px",
                    marginBottom: "14px",
                    fontSize: "9px",
                    color: "#1a1a1a",
                  }}
                >
                  Observaciones: _______________
                </div>

                {/* ── FOOTER ── */}
                <div
                  style={{
                    textAlign: "center",
                    borderTop: "2px solid #D62828",
                    paddingTop: "12px",
                    marginTop: "16px",
                  }}
                />
              </div>
            </div>

            {/* Footer Actions */}
            <div className="p-4 sm:p-5 border-t border-[var(--border)] flex gap-3 shrink-0">
              <button
                onClick={handlePrint}
                className="flex-1 py-2.5 bg-[var(--brand)] text-white font-semibold rounded-[var(--radius-md)] transition text-sm hover:opacity-90 flex items-center justify-center space-x-1.5 shadow-sm"
              >
                <Printer size={16} />
                <span>Imprimir Comprobante</span>
              </button>
              <button
                onClick={onClose}
                className="px-5 py-2.5 bg-[var(--panel)] border border-[var(--border)] text-[var(--text)] font-semibold rounded-[var(--radius-md)] hover:bg-[var(--border)] transition text-sm"
              >
                Cerrar
              </button>
            </div>
          </>
        ) : (
          <p className="text-center text-red-500 py-12 font-sans text-sm">Error al cargar el comprobante.</p>
        )}
      </div>
    </div>
  );
}
