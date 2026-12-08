type ProductoSuccessResult = {
  esSolicitud: boolean;
};

export function getProductoSuccessMessage(
  result: ProductoSuccessResult,
  isEditing: boolean
): string {
  if (isEditing && result.esSolicitud === true) {
    return "Solicitud de edición enviada para aprobación.";
  }

  return isEditing
    ? "Producto actualizado exitosamente."
    : "Producto creado exitosamente.";
}
