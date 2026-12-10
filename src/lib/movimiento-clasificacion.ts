export interface MovimientoClasificacionBanco {
  descripcion?: string | null;
  ventaId?: number | null;
  venta?: unknown;
  compraId?: number | null;
  compra?: unknown;
  impactaCaja?: boolean;
  esAjusteBanco?: boolean;
}

/** Detects only explicit bank-adjustment signals for precedence decisions. */
export function esAjusteBancoExplicitoVisual(mov: MovimientoClasificacionBanco): boolean {
  const desc = (mov.descripcion ?? "").toLowerCase().trim();

  return (
    mov.esAjusteBanco === true ||
    desc.includes("ajuste_banco") ||
    desc.includes("[ajuste_banco]") ||
    desc.includes("ajuste banco") ||
    desc.includes("ajustar banco")
  );
}

/** Classifies bank movements for presentation without treating expenses as adjustments. */
export function esAjusteBancoVisual(mov: MovimientoClasificacionBanco): boolean {
  const desc = (mov.descripcion ?? "").toLowerCase().trim();

  // Expenses have the highest visual priority, including when a legacy flag is set.
  if (desc.startsWith("gasto:")) return false;

  // Persisted flags remain authoritative for non-expense descriptions.
  if (mov.esAjusteBanco === true) return true;

  if (
    desc.includes("[ajuste_banco]") ||
    desc.startsWith("ajuste_banco") ||
    desc.startsWith("ajuste banco") ||
    desc.startsWith("ajustar banco")
  ) {
    return true;
  }

  return (
    (!desc.includes("acreditac") &&
      !desc.startsWith("saldo inicial") &&
      mov.impactaCaja === false &&
      mov.ventaId == null &&
      mov.venta == null &&
      mov.compraId == null &&
      mov.compra == null)
  );
}
