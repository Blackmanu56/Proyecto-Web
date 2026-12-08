import { describe, expect, it } from "vitest";
import { obtenerFechaArgentina, validarCajaHabilitadaParaVenta } from "../caja-status";

describe("validarCajaHabilitadaParaVenta", () => {
  const baseNow = new Date("2026-09-24T16:00:00.000Z");

  it("rechaza si no existe ninguna caja (null o undefined)", () => {
    const resNull = validarCajaHabilitadaParaVenta(null, baseNow);
    expect(resNull.habilitada).toBe(false);
    expect(resNull.motivo).toBe("SIN_CAJA");
    expect(resNull.mensaje).toBe(
      "No hay una caja abierta en el sistema para realizar ventas."
    );

    const resUndef = validarCajaHabilitadaParaVenta(undefined, baseNow);
    expect(resUndef.habilitada).toBe(false);
    expect(resUndef.motivo).toBe("SIN_CAJA");
  });

  it("rechaza si la caja tiene estado CERRADA", () => {
    const res = validarCajaHabilitadaParaVenta(
      {
        id: 1,
        estado: "CERRADA",
        fechaApertura: new Date("2026-09-24T10:00:00.000Z"),
      },
      baseNow
    );

    expect(res.habilitada).toBe(false);
    expect(res.motivo).toBe("CAJA_CERRADA");
    expect(res.mensaje).toBe(
      "La caja se encuentra cerrada. Debe abrir una caja para comenzar a vender."
    );
  });

  it("rechaza si la caja tiene estado PENDIENTE", () => {
    const res = validarCajaHabilitadaParaVenta(
      {
        id: 2,
        estado: "PENDIENTE",
        fechaApertura: new Date("2026-09-24T14:00:00.000Z"),
      },
      baseNow
    );

    expect(res.habilitada).toBe(false);
    expect(res.motivo).toBe("CAJA_CERRADA");
  });

  it("permite la venta si la caja está ABIERTA y fue abierta recientemente (ej. 2 horas)", () => {
    const fechaApertura = new Date(baseNow.getTime() - 2 * 60 * 60 * 1000);
    const res = validarCajaHabilitadaParaVenta(
      {
        id: 3,
        estado: "ABIERTA",
        fechaApertura,
      },
      baseNow
    );

    expect(res.habilitada).toBe(true);
    expect(res.horasAbierta).toBe(2);
  });

  it("permite la venta mientras apertura y ahora son el mismo día argentino", () => {
    const fechaApertura = new Date("2026-09-24T12:00:00.000Z");
    const res = validarCajaHabilitadaParaVenta(
      {
        id: 4,
        estado: "ABIERTA",
        fechaApertura,
      },
      baseNow
    );

    expect(res.habilitada).toBe(true);
    expect(res.horasAbierta).toBe(4);
  });

  it("permite una caja abierta justo antes de medianoche argentina", () => {
    const fechaApertura = new Date("2026-09-24T02:58:00.000Z");
    const res = validarCajaHabilitadaParaVenta(
      {
        id: 5,
        estado: "ABIERTA",
        fechaApertura,
      },
      new Date("2026-09-24T02:59:00.000Z")
    );

    expect(res.habilitada).toBe(true);
  });

  it("rechaza exactamente al comenzar el siguiente día argentino", () => {
    const fechaApertura = new Date("2026-09-24T02:58:00.000Z");
    const res = validarCajaHabilitadaParaVenta(
      {
        id: 6,
        estado: "ABIERTA",
        fechaApertura,
      },
      new Date("2026-09-24T03:00:00.000Z")
    );

    expect(res.habilitada).toBe(false);
    expect(res.motivo).toBe("CAJA_VENCIDA");
    expect(res.mensaje).toBe(
      "La caja pertenece a un día anterior. Debe realizar el cierre de caja antes de registrar nuevas ventas."
    );
  });

  it("fails closed when apertura or ahora is invalid", () => {
    const caja = {
      id: 8,
      estado: "ABIERTA",
      fechaApertura: new Date("2026-09-24T12:00:00.000Z"),
    };

    expect(
      validarCajaHabilitadaParaVenta(
        { ...caja, fechaApertura: new Date("invalid") },
        baseNow
      )
    ).toEqual({
      habilitada: false,
      motivo: "SIN_CAJA",
      mensaje: "La fecha de apertura de la caja es inválida.",
    });
    expect(validarCajaHabilitadaParaVenta(caja, new Date("invalid"))).toEqual({
      habilitada: false,
      motivo: "SIN_CAJA",
      mensaje: "La fecha actual es inválida.",
    });
  });

  it("uses the Argentina IANA zone independently of the host timezone", () => {
    const previousTZ = process.env.TZ;

    try {
      for (const hostTZ of ["UTC", "Pacific/Auckland"]) {
        process.env.TZ = hostTZ;
        expect(obtenerFechaArgentina(new Date("2026-12-07T02:59:59.000Z"))).toBe("2026-12-06");
        expect(obtenerFechaArgentina(new Date("2026-12-07T03:00:00.000Z"))).toBe("2026-12-07");
      }
    } finally {
      if (previousTZ === undefined) {
        delete process.env.TZ;
      } else {
        process.env.TZ = previousTZ;
      }
    }
  });

  it("uses the Argentina zone for an opening at 21:29 and blocks after midnight", () => {
    const res = validarCajaHabilitadaParaVenta(
      {
        id: 7,
        estado: "ABIERTA",
        fechaApertura: new Date("2026-12-07T00:29:00.000Z"),
      },
      new Date("2026-12-07T03:00:00.000Z")
    );

    expect(res.habilitada).toBe(false);
    expect(res.motivo).toBe("CAJA_VENCIDA");
  });
});
