export type EstadoSolicitado = "ACTIVO" | "INACTIVO";

export function estadoToActivo(estado: EstadoSolicitado) {
  return estado === "ACTIVO";
}
