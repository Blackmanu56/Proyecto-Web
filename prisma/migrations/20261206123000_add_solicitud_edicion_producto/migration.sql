CREATE TABLE "solicitudes_edicion_producto" (
    "id" SERIAL NOT NULL,
    "producto_id" INTEGER NOT NULL,
    "solicitante_id" INTEGER NOT NULL,
    "aprobador_id" INTEGER,
    "nombre_propuesto" TEXT NOT NULL,
    "marca_propuesta" TEXT,
    "categoria_id_propuesta" INTEGER NOT NULL,
    "proveedor_id_propuesto" INTEGER NOT NULL,
    "stock_minimo_propuesto" INTEGER NOT NULL,
    "nombre_actual" TEXT NOT NULL,
    "marca_actual" TEXT,
    "categoria_id_actual" INTEGER NOT NULL,
    "categoria_actual_nombre" TEXT NOT NULL,
    "proveedor_id_actual" INTEGER NOT NULL,
    "proveedor_actual_nombre" TEXT NOT NULL,
    "stock_minimo_actual" INTEGER NOT NULL,
    "motivo" TEXT NOT NULL,
    "estado" "EstadoSolicitud" NOT NULL DEFAULT 'PENDIENTE',
    "observacion_resolucion" TEXT,
    "fecha_solicitud" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "fecha_resolucion" TIMESTAMP(3),
    CONSTRAINT "solicitudes_edicion_producto_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "solicitudes_edicion_producto_producto_id_idx" ON "solicitudes_edicion_producto"("producto_id");
CREATE INDEX "solicitudes_edicion_producto_solicitante_id_idx" ON "solicitudes_edicion_producto"("solicitante_id");
CREATE INDEX "solicitudes_edicion_producto_estado_idx" ON "solicitudes_edicion_producto"("estado");
CREATE INDEX "solicitudes_edicion_producto_fecha_solicitud_idx" ON "solicitudes_edicion_producto"("fecha_solicitud");
CREATE UNIQUE INDEX "solicitudes_edicion_producto_producto_pendiente_key"
    ON "solicitudes_edicion_producto"("producto_id") WHERE "estado" = 'PENDIENTE';

ALTER TABLE "notificaciones" ADD COLUMN "solicitud_edicion_producto_id" INTEGER;
ALTER TABLE "solicitudes_edicion_producto" ADD CONSTRAINT "solicitudes_edicion_producto_producto_id_fkey" FOREIGN KEY ("producto_id") REFERENCES "productos"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "solicitudes_edicion_producto" ADD CONSTRAINT "solicitudes_edicion_producto_solicitante_id_fkey" FOREIGN KEY ("solicitante_id") REFERENCES "usuarios"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "solicitudes_edicion_producto" ADD CONSTRAINT "solicitudes_edicion_producto_aprobador_id_fkey" FOREIGN KEY ("aprobador_id") REFERENCES "usuarios"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "solicitudes_edicion_producto" ADD CONSTRAINT "solicitudes_edicion_producto_categoria_id_propuesta_fkey" FOREIGN KEY ("categoria_id_propuesta") REFERENCES "categorias"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "solicitudes_edicion_producto" ADD CONSTRAINT "solicitudes_edicion_producto_proveedor_id_propuesto_fkey" FOREIGN KEY ("proveedor_id_propuesto") REFERENCES "proveedores"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "notificaciones" ADD CONSTRAINT "notificaciones_solicitud_edicion_producto_id_fkey" FOREIGN KEY ("solicitud_edicion_producto_id") REFERENCES "solicitudes_edicion_producto"("id") ON DELETE SET NULL ON UPDATE CASCADE;
