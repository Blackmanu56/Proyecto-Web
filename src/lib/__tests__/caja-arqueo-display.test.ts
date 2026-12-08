import { describe, expect, it } from "vitest";
import { formatArqueoDiferencia, getArqueoEstado } from "@/lib/caja-arqueo-display";
import { formatCurrency } from "@/lib/utils";

describe("caja arqueo display", () => {
  it.each([
    [-1, "Faltante"],
    [1, "Sobrante"],
    [0, "Balance correcto"],
    [null, "Sin arqueo"],
  ] as const)("classifies diferencia %s as %s", (diferencia, expected) => {
    expect(getArqueoEstado(diferencia)).toBe(expected);
  });

  it.each([
    [-1_000, `-${formatCurrency(1_000)}`],
    [1_000, `+${formatCurrency(1_000)}`],
    [0, formatCurrency(0)],
    [null, "Sin arqueo"],
  ] as const)("formats diferencia %s as %s", (diferencia, expected) => {
    expect(formatArqueoDiferencia(diferencia)).toBe(expected);
  });
});
