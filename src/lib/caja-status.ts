export const ARGENTINA_TIME_ZONE = "America/Argentina/Buenos_Aires";

export interface CajaParaValidar {
  id?: number;
  estado: string;
  fechaApertura: Date | string;
}

export type MotivoCajaInhabilitada = "SIN_CAJA" | "CAJA_CERRADA" | "CAJA_VENCIDA";

export interface ResultadoValidacionCaja {
  habilitada: boolean;
  motivo?: MotivoCajaInhabilitada;
  mensaje?: string;
  horasAbierta?: number;
}

/**
 * Valida si una caja está habilitada para operar ventas:
 * 1. Debe existir y tener estado "ABIERTA".
 * 2. Su fecha de apertura debe pertenecer al día calendario actual en
 *    Argentina. El cambio de día inhabilita las ventas, aunque no hayan
 *    transcurrido 24 horas.
 */
export function validarCajaHabilitadaParaVenta(
  caja: CajaParaValidar | null | undefined,
  ahora: Date = new Date()
): ResultadoValidacionCaja {
  if (!caja) {
    return {
      habilitada: false,
      motivo: "SIN_CAJA",
      mensaje: "No hay una caja abierta en el sistema para realizar ventas.",
    };
  }

  if (caja.estado !== "ABIERTA") {
    return {
      habilitada: false,
      motivo: "CAJA_CERRADA",
      mensaje: "La caja se encuentra cerrada. Debe abrir una caja para comenzar a vender.",
    };
  }

  const fechaApertura = new Date(caja.fechaApertura);
  if (isNaN(fechaApertura.getTime())) {
    return resultadoFechaInvalida();
  }

  if (isNaN(ahora.getTime())) {
    return resultadoFechaInvalida("La fecha actual es inválida.");
  }

  const diffMs = ahora.getTime() - fechaApertura.getTime();
  const horasAbierta = diffMs / (1000 * 60 * 60);
  const fechaActualArgentina = obtenerFechaArgentina(ahora);
  const fechaAperturaArgentina = obtenerFechaArgentina(fechaApertura);

  if (fechaActualArgentina !== fechaAperturaArgentina) {
    return {
      habilitada: false,
      motivo: "CAJA_VENCIDA",
      mensaje:
        "La caja pertenece a un día anterior. Debe realizar el cierre de caja antes de registrar nuevas ventas.",
      horasAbierta: Number(horasAbierta.toFixed(1)),
    };
  }

  return {
    habilitada: true,
    horasAbierta: Number(horasAbierta.toFixed(1)),
  };
}

/** Returns the ISO calendar date in the business timezone, independent of the host timezone. */
export function obtenerFechaArgentina(fecha: Date): string {
  const partes = new Intl.DateTimeFormat("en", {
    timeZone: ARGENTINA_TIME_ZONE,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(fecha);

  const valores = Object.fromEntries(partes.map(({ type, value }) => [type, value]));
  return `${valores.year}-${valores.month}-${valores.day}`;
}

function resultadoFechaInvalida(
  mensaje = "La fecha de apertura de la caja es inválida."
): ResultadoValidacionCaja {
  return {
    habilitada: false,
    motivo: "SIN_CAJA",
    mensaje,
  };
}
