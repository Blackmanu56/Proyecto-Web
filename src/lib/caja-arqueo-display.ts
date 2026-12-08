import { formatCurrency } from "@/lib/utils";

export type ArqueoEstado = "Faltante" | "Sobrante" | "Balance correcto" | "Sin arqueo";

export function getArqueoEstado(diferencia: number | null): ArqueoEstado {
  if (diferencia === null) return "Sin arqueo";
  if (diferencia < 0) return "Faltante";
  if (diferencia > 0) return "Sobrante";
  return "Balance correcto";
}

export function formatArqueoDiferencia(diferencia: number | null): string {
  if (diferencia === null) return "Sin arqueo";
  return `${diferencia > 0 ? "+" : ""}${formatCurrency(diferencia)}`;
}
