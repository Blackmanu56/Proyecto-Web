import { describe, expect, it } from "vitest";
import { getCierreDetailPrintTransition } from "@/lib/cierre-print-state";

describe("individual cierre print transition", () => {
  it("closes the interactive detail before rendering the print view", () => {
    expect(getCierreDetailPrintTransition(42)).toEqual({
      detalleCierreId: null,
      printingCajaId: 42,
    });
  });
});
