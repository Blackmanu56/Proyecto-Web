export interface CierrePrintState {
  detalleCierreId: number | null;
  printingCajaId: number | null;
}

export function getCierreDetailPrintTransition(cajaId: number): CierrePrintState {
  return {
    detalleCierreId: null,
    printingCajaId: cajaId,
  };
}
