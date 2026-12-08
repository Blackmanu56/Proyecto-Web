import { describe, expect, it } from "vitest";
import {
  ALL_SOLICITUD_TYPES,
  getAllowedSolicitudTypes,
  SOLICITUD_TYPES,
} from "@/lib/solicitudes-visibility";

describe("Solicitudes visibility policy", () => {
  it("allows administrators to see every request type", () => {
    expect(getAllowedSolicitudTypes({ role: "ADMINISTRADOR", permissions: [] })).toEqual(
      ALL_SOLICITUD_TYPES
    );
  });

  it("gives sales all cash types, but no product types or price requests", () => {
    expect(
      getAllowedSolicitudTypes({
        role: "ENCARGADO_VENTAS",
        permissions: ["caja.ver"],
      })
    ).toEqual([
      SOLICITUD_TYPES.CAJA_APERTURA,
      SOLICITUD_TYPES.CAJA_CIERRE,
      SOLICITUD_TYPES.CAJA_AJUSTE_EFECTIVO,
      SOLICITUD_TYPES.CAJA_AJUSTE_BANCO,
      SOLICITUD_TYPES.CAJA_EGRESO,
    ]);
  });

  it("gives stock replenishment, stock-rest and price types", () => {
    expect(
      getAllowedSolicitudTypes({
        role: "ENCARGADO_STOCK",
        permissions: ["productos.reponer", "productos.restar_stock", "productos.editar"],
      })
    ).toEqual([
      SOLICITUD_TYPES.STOCK_RESTA,
      SOLICITUD_TYPES.REPOSICION,
      SOLICITUD_TYPES.PRECIO,
      SOLICITUD_TYPES.ESTADO_PRODUCTO,
      SOLICITUD_TYPES.EDICION_PRODUCTO,
    ]);
  });

  it("fails closed for unknown roles even when they have unrelated permissions", () => {
    expect(
      getAllowedSolicitudTypes({
        role: "CUSTOM",
        permissions: ["productos.solicitar_stock", "caja.ajustes"],
      })
    ).toEqual([]);
  });

  it("does not let sales permissions expose product types", () => {
    expect(getAllowedSolicitudTypes({
      role: "ENCARGADO_VENTAS",
      permissions: ["productos.editar", "productos.solicitar_stock"],
    })).toEqual([
      SOLICITUD_TYPES.CAJA_APERTURA,
      SOLICITUD_TYPES.CAJA_CIERRE,
      SOLICITUD_TYPES.CAJA_AJUSTE_EFECTIVO,
      SOLICITUD_TYPES.CAJA_AJUSTE_BANCO,
      SOLICITUD_TYPES.CAJA_EGRESO,
    ]);

  });

  it("does not let stock permissions expose cash types", () => {
    expect(getAllowedSolicitudTypes({
      role: "ENCARGADO_STOCK",
      permissions: ["caja.ver", "caja.ajustes"],
    })).toEqual([
      SOLICITUD_TYPES.STOCK_RESTA,
      SOLICITUD_TYPES.REPOSICION,
      SOLICITUD_TYPES.PRECIO,
      SOLICITUD_TYPES.ESTADO_PRODUCTO,
      SOLICITUD_TYPES.EDICION_PRODUCTO,
    ]);
  });
});
