-- CreateTable
CREATE TABLE "solicitudes_estado_producto" (
    "id" SERIAL NOT NULL,
    "producto_id" INTEGER NOT NULL,
    "solicitante_id" INTEGER NOT NULL,
    "aprobador_id" INTEGER,
    "estado_actual" "EstadoProducto" NOT NULL,
    "estado_solicitado" "EstadoProducto" NOT NULL,
    "motivo" TEXT NOT NULL,
    "estado" "EstadoSolicitud" NOT NULL DEFAULT 'PENDIENTE',
    "observacion_resolucion" TEXT,
    "fecha_solicitud" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "fecha_resolucion" TIMESTAMP(3),
    CONSTRAINT "solicitudes_estado_producto_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "solicitudes_estado_producto_producto_id_idx" ON "solicitudes_estado_producto"("producto_id");
CREATE INDEX "solicitudes_estado_producto_solicitante_id_idx" ON "solicitudes_estado_producto"("solicitante_id");
CREATE INDEX "solicitudes_estado_producto_estado_idx" ON "solicitudes_estado_producto"("estado");
CREATE INDEX "solicitudes_estado_producto_fecha_solicitud_idx" ON "solicitudes_estado_producto"("fecha_solicitud");
CREATE UNIQUE INDEX "solicitudes_estado_producto_producto_pendiente_key"
    ON "solicitudes_estado_producto"("producto_id")
    WHERE "estado" = 'PENDIENTE';
ALTER TABLE "notificaciones" ADD COLUMN "solicitud_estado_producto_id" INTEGER;
ALTER TABLE "solicitudes_estado_producto" ADD CONSTRAINT "solicitudes_estado_producto_producto_id_fkey" FOREIGN KEY ("producto_id") REFERENCES "productos"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "solicitudes_estado_producto" ADD CONSTRAINT "solicitudes_estado_producto_solicitante_id_fkey" FOREIGN KEY ("solicitante_id") REFERENCES "usuarios"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "solicitudes_estado_producto" ADD CONSTRAINT "solicitudes_estado_producto_aprobador_id_fkey" FOREIGN KEY ("aprobador_id") REFERENCES "usuarios"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "notificaciones" ADD CONSTRAINT "notificaciones_solicitud_estado_producto_id_fkey" FOREIGN KEY ("solicitud_estado_producto_id") REFERENCES "solicitudes_estado_producto"("id") ON DELETE SET NULL ON UPDATE CASCADE;
