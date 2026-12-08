"use client";

import { useState, useTransition } from "react";
import { format } from "date-fns";
import { es } from "date-fns/locale";
import { CheckCircle, Clock, Package, User, UserCheck, XCircle, Ban, AlertTriangle } from "lucide-react";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import {
  aprobarSolicitudUnificada,
  rechazarSolicitudUnificada,
  cancelarSolicitudUnificada,
} from "@/actions/solicitudes";
import { toast } from "sonner";

export interface SolicitudEstadoProductoData {
  id: number;
  estado: string;
  fecha: Date | string;
  solicitanteId: number;
  solicitanteNombre: string;
  estadoActual: string;
  estadoSolicitado: string;
  motivo?: string | null;
  observacionResolucion?: string | null;
  aprobadorNombre?: string | null;
  fechaResolucion?: Date | string | null;
  producto?: { id: number; nombre: string; codigo?: string | null; activo: boolean };
}

interface SolicitudEstadoProductoDetailProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  solicitud: SolicitudEstadoProductoData;
  currentUserId?: number;
  userRole?: string;
  onSuccess: () => void;
}

function formatDate(value: Date | string | null | undefined) {
  if (!value) return "—";
  try {
    return format(new Date(value), "dd/MM/yyyy HH:mm", { locale: es });
  } catch {
    return String(value);
  }
}

export default function SolicitudEstadoProductoDetail({
  open,
  onOpenChange,
  solicitud,
  currentUserId,
  userRole,
  onSuccess,
}: SolicitudEstadoProductoDetailProps) {
  const [rejectionReason, setRejectionReason] = useState("");
  const [showRejectInput, setShowRejectInput] = useState(false);
  const [showCancelConfirm, setShowCancelConfirm] = useState(false);
  const [error, setError] = useState("");
  const [isPending, startTransition] = useTransition();
  const isAdmin = userRole === "ADMINISTRADOR";
  const isPendingRequest = solicitud.estado === "PENDIENTE";
  const isOwnRequest = currentUserId !== undefined && solicitud.solicitanteId === currentUserId;

  const handleApprove = () => {
    startTransition(async () => {
      const result = await aprobarSolicitudUnificada(solicitud.id, "solicitud_estado_producto");
      if (result.error) setError(result.error);
      else { toast.success("Solicitud aprobada"); onOpenChange(false); onSuccess(); }
    });
  };

  const handleReject = () => {
    const reason = rejectionReason.trim();
    if (!reason) { setError("El motivo de rechazo es obligatorio."); return; }
    startTransition(async () => {
      const result = await rechazarSolicitudUnificada(solicitud.id, "solicitud_estado_producto", reason);
      if (result.error) setError(result.error);
      else { toast.success("Solicitud rechazada"); onOpenChange(false); onSuccess(); }
    });
  };

  const handleCancel = () => {
    startTransition(async () => {
      const result = await cancelarSolicitudUnificada(solicitud.id, "solicitud_estado_producto");
      if (result.error) setError(result.error);
      else { toast.success("Solicitud cancelada"); onOpenChange(false); onSuccess(); }
    });
  };

  return (
    <Dialog open={open} onOpenChange={(value) => !value && onOpenChange(false)}>
      <DialogContent className="sm:max-w-[560px] max-h-[90vh] overflow-y-auto bg-[var(--card)] border-[var(--border)] text-[var(--text)] p-6 shadow-2xl rounded-2xl">
        <DialogHeader className="space-y-3 pb-4 border-b border-[var(--border)]">
          <DialogTitle className="flex items-center gap-3 text-lg font-bold">
            <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-violet-500/15 text-violet-400 ring-1 ring-violet-500/25">
              <Package size={22} />
            </span>
            <span>Solicitud de estado #{solicitud.id}</span>
          </DialogTitle>
          <DialogDescription>
            {isPendingRequest ? "Revisá los detalles y aprobá o rechazá esta solicitud." : `Estado: ${solicitud.estado}`}
          </DialogDescription>
        </DialogHeader>

        <div className="grid grid-cols-2 gap-3 rounded-xl border border-[var(--border)] bg-[var(--bg)] p-3 text-xs">
          <div><span className="flex items-center gap-1 text-[10px] font-bold uppercase text-[var(--text-secondary)]"><User size={10} /> Solicitante</span><strong>{solicitud.solicitanteNombre}</strong></div>
          <div><span className="flex items-center gap-1 text-[10px] font-bold uppercase text-[var(--text-secondary)]"><Clock size={10} /> Fecha</span><strong>{formatDate(solicitud.fecha)}</strong></div>
          <div><span className="text-[10px] font-bold uppercase text-[var(--text-secondary)]">Estado actual</span><strong className="block">{solicitud.estadoActual}</strong></div>
          <div><span className="text-[10px] font-bold uppercase text-[var(--text-secondary)]">Estado solicitado</span><strong className="block text-emerald-400">{solicitud.estadoSolicitado}</strong></div>
        </div>

        <div className="space-y-2 rounded-xl border border-[var(--border)] bg-[var(--panel)] p-3.5">
          <p className="text-[10px] font-bold uppercase tracking-wider text-[var(--text-secondary)]">Producto</p>
          <p className="text-sm font-semibold">{solicitud.producto?.nombre ?? "Producto no encontrado"}</p>
          {solicitud.producto?.codigo && <p className="text-[11px] font-mono text-[var(--text-muted)]">Cód: {solicitud.producto.codigo}</p>}
          <div className="border-t border-[var(--border)]/70 pt-2">
            <p className="text-[10px] font-bold uppercase tracking-wider text-[var(--text-secondary)]">Motivo</p>
            <p className="text-xs leading-relaxed">{solicitud.motivo || "—"}</p>
          </div>
        </div>

        {(solicitud.aprobadorNombre || solicitud.fechaResolucion || solicitud.observacionResolucion) && (
          <div className="space-y-1 rounded-xl border border-[var(--border)] bg-[var(--bg)] p-3 text-xs">
            {solicitud.aprobadorNombre && <p className="flex items-center gap-1"><UserCheck size={12} /> Resuelto por: <strong>{solicitud.aprobadorNombre}</strong></p>}
            {solicitud.fechaResolucion && <p>Fecha de resolución: <strong>{formatDate(solicitud.fechaResolucion)}</strong></p>}
            {solicitud.observacionResolucion && <p>Observación: <strong>{solicitud.observacionResolucion}</strong></p>}
          </div>
        )}

        {error && <p className="flex items-center gap-2 rounded-xl bg-rose-500/10 p-3 text-xs text-rose-400"><AlertTriangle size={14} />{error}</p>}

        {isAdmin && isPendingRequest && showRejectInput && (
          <div className="space-y-2">
            <label htmlFor={`state-product-rejection-${solicitud.id}`} className="text-xs font-bold">Motivo del rechazo *</label>
            <textarea id={`state-product-rejection-${solicitud.id}`} value={rejectionReason} onChange={(event) => setRejectionReason(event.target.value)} rows={3} className="w-full resize-none rounded-xl border border-[var(--border)] bg-[var(--bg)] p-3 text-sm" />
          </div>
        )}

        <div className="flex flex-wrap justify-end gap-2 border-t border-[var(--border)] pt-4">
          {isAdmin && isPendingRequest && (
            showRejectInput ? <>
              <Button type="button" variant="secondary" onClick={() => setShowRejectInput(false)}>Volver</Button>
              <Button type="button" variant="danger" onClick={handleReject} disabled={isPending || !rejectionReason.trim()} loading={isPending} leftIcon={<XCircle size={14} />}>Confirmar rechazo</Button>
            </> : <>
              <Button type="button" variant="danger" onClick={() => setShowRejectInput(true)} disabled={isPending} leftIcon={<XCircle size={14} />}>Rechazar</Button>
              <Button type="button" variant="success" onClick={handleApprove} disabled={isPending} loading={isPending} leftIcon={<CheckCircle size={14} />}>Aprobar</Button>
            </>
          )}
          {!isAdmin && isPendingRequest && isOwnRequest && (
            showCancelConfirm ? <>
              <Button type="button" variant="secondary" onClick={() => setShowCancelConfirm(false)}>Volver</Button>
              <Button type="button" variant="danger" onClick={handleCancel} disabled={isPending} loading={isPending} leftIcon={<Ban size={14} />}>Sí, cancelar</Button>
            </> : <Button type="button" variant="danger" onClick={() => setShowCancelConfirm(true)} disabled={isPending} leftIcon={<Ban size={14} />}>Cancelar solicitud</Button>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}
