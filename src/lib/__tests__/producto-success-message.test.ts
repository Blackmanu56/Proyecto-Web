import { describe, expect, it } from "vitest";
import { getProductoSuccessMessage } from "../producto-success-message";

describe("getProductoSuccessMessage", () => {
  it("maps an edit request to the approval message", () => {
    expect(
      getProductoSuccessMessage({ esSolicitud: true }, true)
    ).toBe("Solicitud de edición enviada para aprobación.");
  });

  it("maps a direct edit to the update message", () => {
    expect(getProductoSuccessMessage({ esSolicitud: false }, true)).toBe(
      "Producto actualizado exitosamente."
    );
  });

  it("maps creation to the create message", () => {
    expect(getProductoSuccessMessage({ esSolicitud: false }, false)).toBe(
      "Producto creado exitosamente."
    );
  });
});
