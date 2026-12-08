"use client";

import React, { useState, useMemo, useCallback, useTransition, useEffect, useRef } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { format } from "date-fns";
import { es } from "date-fns/locale";
import { cn } from "@/lib/utils";
import {
  Boxes,
  Filter,
  TrendingUp,
  TrendingDown,
  Wallet,
  Check,
  X,
  Ban,
  Loader2,
  AlertTriangle,
  Search,
  Eraser,
  Layers,
  DollarSign,
  User,
  Edit3,
} from "lucide-react";
import * as SelectPrimitive from "@radix-ui/react-select";
import SolicitudStockDetail from "@/components/ui/SolicitudStockDetail";
import SolicitudPrecioDetail from "@/components/ui/SolicitudPrecioDetail";
import SolicitudEstadoProductoDetail from "@/components/ui/SolicitudEstadoProductoDetail";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  aprobarSolicitudUnificada,
  rechazarSolicitudUnificada,
  cancelarSolicitudUnificada,
} from "@/actions/solicitudes";
import {
  aprobarSolicitudCaja,
  rechazarSolicitudCaja,
} from "@/actions/caja";
import { toast } from "sonner";
import { SolicitudTipo } from "@/lib/solicitudes-visibility";

/* ────────────────────── Types ────────────────────── */

interface SolicitudUnificada {
  id: number;
  origen: "PRODUCTOS" | "CAJA";
  tipo: string;
  solicitanteId: number;
  solicitanteNombre: string;
  fecha: Date | string;
  estado: string;
  detalle: string;
  productoNombre?: string;
  cantidad?: number;
  monto?: number | null;
  motivo?: string | null;
  proveedorNombre?: string | null;
  precioCompraActual?: number | null;
  precioCompraNuevo?: number | null;
  precioVentaActual?: number | null;
  precioVentaNuevo?: number | null;
  estadoActual?: string;
  estadoSolicitado?: string;
  nombreActual?: string | null;
  nombrePropuesto?: string | null;
  marcaActual?: string | null;
  marcaPropuesta?: string | null;
  categoriaActual?: string | null;
  categoriaPropuesta?: string | null;
  proveedorActual?: string | null;
  proveedorPropuesto?: string | null;
  stockMinimoActual?: number | null;
  stockMinimoPropuesto?: number | null;
  observacionResolucion?: string | null;
  aprobadorNombre?: string | null;
  fechaResolucion?: Date | string | null;
  origenTabla?: "solicitud_stock" | "solicitud_reposicion" | "solicitud_caja" | "solicitud_precio" | "solicitud_estado_producto" | "solicitud_edicion_producto";
  producto?: {
    id: number;
    nombre: string;
    codigo?: string | null;
    imagen?: string | null;
    marca?: string | null;
    precioCompra: number;
    precioVenta: number;
    cantidad: number;
    activo: boolean;
    categoria?: { id: number; nombre: string };
    proveedor?: { id: number; nombre: string };
  };
}

interface SolicitudesTableProps {
  solicitudes: SolicitudUnificada[];
  userRole: string;
  userId: number;
  initialFilter?: string;
  allowedTypes: SolicitudTipo[];
}

type EstadoTab = "TODAS" | "PENDIENTE" | "APROBADA" | "RECHAZADA" | "CANCELADA";

type ModuloFilter = "TODOS" | "PRODUCTOS" | "CAJA";

type TipoFilter =
  | "TODOS"
  | "Producto-Resta"
  | "Producto-Reposición"
  | "Producto-Precio"
  | "Producto-Estado"
  | "Producto-Edición"
  | "Caja-Apertura"
  | "Caja-Cierre"
  | "Caja-Ajuste efectivo"
  | "Caja-Ajuste banco"
  | "Caja-Egreso";

/* ────────────────────── Helpers & Select ────────────────────── */

const ESTADO_TABS: { key: EstadoTab; label: string }[] = [
  { key: "TODAS", label: "Todas" },
  { key: "PENDIENTE", label: "Pendientes" },
  { key: "APROBADA", label: "Aprobadas" },
  { key: "RECHAZADA", label: "Rechazadas" },
  { key: "CANCELADA", label: "Canceladas" },
];

const MODULO_OPTIONS: { value: ModuloFilter; label: string; icon: React.ElementType }[] = [
  { value: "TODOS", label: "Todos los módulos", icon: Layers },
  { value: "PRODUCTOS", label: "Productos / Stock", icon: Boxes },
  { value: "CAJA", label: "Caja", icon: Wallet },
];

const SUBTIPO_BY_MODULO: Record<
  ModuloFilter,
  { value: TipoFilter; label: string; icon: React.ElementType }[]
> = {
  TODOS: [
    { value: "TODOS", label: "Todos los tipos", icon: Filter },
    { value: "Producto-Reposición", label: "Producto — Reposición", icon: TrendingUp },
    { value: "Producto-Resta", label: "Producto — Resta", icon: TrendingDown },
    { value: "Producto-Precio", label: "Producto — Cambio de precio", icon: DollarSign },
    { value: "Producto-Estado", label: "Producto — Cambio de estado", icon: Check },
    { value: "Producto-Edición", label: "Producto — Edición", icon: Edit3 },
    { value: "Caja-Apertura", label: "Caja — Apertura", icon: Wallet },
    { value: "Caja-Cierre", label: "Caja — Cierre", icon: Wallet },
    { value: "Caja-Ajuste efectivo", label: "Caja — Ajuste efectivo", icon: Wallet },
    { value: "Caja-Ajuste banco", label: "Caja — Ajuste banco", icon: Wallet },
    { value: "Caja-Egreso", label: "Caja — Egreso / Gasto", icon: Wallet },
  ],
  PRODUCTOS: [
    { value: "TODOS", label: "Todos de productos", icon: Boxes },
    { value: "Producto-Reposición", label: "Reposición de stock", icon: TrendingUp },
    { value: "Producto-Resta", label: "Resta de stock", icon: TrendingDown },
    { value: "Producto-Precio", label: "Cambio de precio", icon: DollarSign },
    { value: "Producto-Estado", label: "Cambio de estado", icon: Check },
    { value: "Producto-Edición", label: "Edición de producto", icon: Edit3 },
  ],
  CAJA: [
    { value: "TODOS", label: "Todos de caja", icon: Wallet },
    { value: "Caja-Apertura", label: "Apertura de caja", icon: Wallet },
    { value: "Caja-Cierre", label: "Cierre de caja", icon: Wallet },
    { value: "Caja-Ajuste efectivo", label: "Ajuste de efectivo", icon: Wallet },
    { value: "Caja-Ajuste banco", label: "Ajuste de banco", icon: Wallet },
    { value: "Caja-Egreso", label: "Egreso / Gasto", icon: Wallet },
  ],
};

const TIPO_ICON_BY_VALUE: Record<string, React.ElementType> = {
  "Producto-Reposición": TrendingUp,
  "Producto-Resta": TrendingDown,
  "Producto-Precio": DollarSign,
  "Producto-Estado": Check,
  "Producto-Edición": Edit3,
  "Caja-Apertura": Wallet,
  "Caja-Cierre": Wallet,
  "Caja-Ajuste efectivo": Wallet,
  "Caja-Ajuste banco": Wallet,
  "Caja-Egreso": Wallet,
};

function solicitudTipoIcon(tipo: string) {
  const Icon = TIPO_ICON_BY_VALUE[tipo];
  return Icon ? <Icon size={13} className="shrink-0 text-violet-400" /> : null;
}

const MODULO_TONE = {
  trigger: "border-[#0284C7]/25 hover:border-[#0284C7]/60 focus-visible:border-[#0284C7] focus-visible:ring-[#0284C7]/20 data-[state=open]:border-[#0284C7]/70 data-[state=open]:ring-[#0284C7]/20",
  icon: "bg-[#0284C7]/15 text-[#38BDF8] ring-[#0284C7]/20",
  content: "border-[#0284C7]/30",
  itemFocus: "focus:bg-[#0284C7]/10",
  selected: "data-[state=checked]:bg-[#0284C7]/12 data-[state=checked]:text-[#BAE6FD]",
  check: "text-[#38BDF8]",
  chevron: "text-[#38BDF8]",
};

const TIPO_TONE = {
  trigger: "border-[#8B5CF6]/30 hover:border-[#8B5CF6]/60 focus-visible:border-[#8B5CF6] focus-visible:ring-[#8B5CF6]/20 data-[state=open]:border-[#8B5CF6]/70 data-[state=open]:ring-[#8B5CF6]/20",
  icon: "bg-[#8B5CF6]/15 text-[#A78BFA] ring-[#8B5CF6]/25",
  content: "border-[#8B5CF6]/30",
  itemFocus: "focus:bg-[#8B5CF6]/10",
  selected: "data-[state=checked]:bg-[#8B5CF6]/15 data-[state=checked]:text-[#DDD6FE]",
  check: "text-[#A78BFA]",
  chevron: "text-[#A78BFA]",
};

function ModuloFilterSelect({
  value,
  onValueChange,
}: {
  value: ModuloFilter;
  onValueChange: (v: ModuloFilter) => void;
}) {
  const selectedOption = MODULO_OPTIONS.find((o) => o.value === value) ?? MODULO_OPTIONS[0];
  const IconComponent = selectedOption.icon;

  return (
    <div className="flex flex-col gap-1">
      <label className="text-[11px] font-semibold text-[var(--text-secondary)] uppercase tracking-wider">
        Módulo
      </label>
      <SelectPrimitive.Root value={value} onValueChange={(v) => onValueChange(v as ModuloFilter)}>
        <SelectPrimitive.Trigger
          className={cn(
            "group flex h-10 min-w-[155px] max-w-[195px] items-center justify-between gap-2 rounded-xl border bg-[var(--bg)] px-3 text-sm font-semibold text-[var(--text)] shadow-[var(--shadow-sm)] outline-none transition-all duration-200",
            MODULO_TONE.trigger
          )}
        >
          <span className="flex items-center gap-2 truncate">
            <span className={cn("flex h-6 w-6 shrink-0 items-center justify-center rounded-lg ring-1", MODULO_TONE.icon)}>
              <IconComponent size={13} />
            </span>
            <span className="truncate">{selectedOption.label}</span>
          </span>
          <SelectPrimitive.Icon asChild>
            <svg
              className={cn("h-4 w-4 shrink-0 transition-transform duration-200 group-data-[state=open]:rotate-180", MODULO_TONE.chevron)}
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2.2"
            >
              <path d="m6 9 6 6 6-6" />
            </svg>
          </SelectPrimitive.Icon>
        </SelectPrimitive.Trigger>
        <SelectPrimitive.Portal>
          <SelectPrimitive.Content
            position="popper"
            sideOffset={6}
            className={cn(
              "z-50 min-w-[170px] overflow-hidden rounded-xl border bg-[var(--card)] p-1.5 shadow-[var(--shadow-md)] animate-in fade-in-80",
              MODULO_TONE.content
            )}
          >
            <SelectPrimitive.Viewport className="space-y-1">
              {MODULO_OPTIONS.map((option) => {
                const OptionIcon = option.icon;
                return (
                  <SelectPrimitive.Item
                    key={option.value}
                    value={option.value}
                    className={cn(
                      "relative flex cursor-pointer select-none items-center justify-between gap-2 rounded-lg px-2.5 py-2 text-xs font-semibold text-[var(--text)] outline-none transition-colors",
                      MODULO_TONE.itemFocus,
                      MODULO_TONE.selected
                    )}
                  >
                    <span className="flex items-center gap-2">
                      <span className={cn("flex h-5 w-5 items-center justify-center rounded-md ring-1", MODULO_TONE.icon)}>
                        <OptionIcon size={12} />
                      </span>
                      <SelectPrimitive.ItemText>{option.label}</SelectPrimitive.ItemText>
                    </span>
                    <SelectPrimitive.ItemIndicator>
                      <Check size={14} className={cn("shrink-0", MODULO_TONE.check)} />
                    </SelectPrimitive.ItemIndicator>
                  </SelectPrimitive.Item>
                );
              })}
            </SelectPrimitive.Viewport>
          </SelectPrimitive.Content>
        </SelectPrimitive.Portal>
      </SelectPrimitive.Root>
    </div>
  );
}

function TipoFilterSelect({
  value,
  onValueChange,
  modulo,
  allowedTypes,
}: {
  value: TipoFilter;
  onValueChange: (v: TipoFilter) => void;
  modulo: ModuloFilter;
  allowedTypes: SolicitudTipo[];
}) {
  const allowed = new Set(allowedTypes);
  const options = (SUBTIPO_BY_MODULO[modulo] || SUBTIPO_BY_MODULO.TODOS).filter(
    (option) => option.value === "TODOS" || allowed.has(option.value as SolicitudTipo)
  );
  const selectedOption = options.find((o) => o.value === value) ?? options[0];
  const IconComponent = selectedOption.icon;

  return (
    <div className="flex flex-col gap-1">
      <label className="text-[11px] font-semibold text-[var(--text-secondary)] uppercase tracking-wider">
        Tipo de solicitud
      </label>
      <SelectPrimitive.Root value={value} onValueChange={(v) => onValueChange(v as TipoFilter)}>
        <SelectPrimitive.Trigger
          className={cn(
            "group flex h-10 min-w-[170px] max-w-[215px] items-center justify-between gap-2 rounded-xl border bg-[var(--bg)] px-3 text-sm font-semibold text-[var(--text)] shadow-[var(--shadow-sm)] outline-none transition-all duration-200",
            TIPO_TONE.trigger
          )}
        >
          <span className="flex items-center gap-2 truncate">
            <span className={cn("flex h-6 w-6 shrink-0 items-center justify-center rounded-lg ring-1", TIPO_TONE.icon)}>
              <IconComponent size={13} />
            </span>
            <span className="truncate">{selectedOption.label}</span>
          </span>
          <SelectPrimitive.Icon asChild>
            <svg
              className={cn("h-4 w-4 shrink-0 transition-transform duration-200 group-data-[state=open]:rotate-180", TIPO_TONE.chevron)}
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2.2"
            >
              <path d="m6 9 6 6 6-6" />
            </svg>
          </SelectPrimitive.Icon>
        </SelectPrimitive.Trigger>
        <SelectPrimitive.Portal>
          <SelectPrimitive.Content
            position="popper"
            sideOffset={6}
            className={cn(
              "z-50 min-w-[190px] overflow-hidden rounded-xl border bg-[var(--card)] p-1.5 shadow-[var(--shadow-md)] animate-in fade-in-80",
              TIPO_TONE.content
            )}
          >
            <SelectPrimitive.Viewport className="space-y-1">
              {options.map((option) => {
                const OptionIcon = option.icon;
                return (
                  <SelectPrimitive.Item
                    key={option.value}
                    value={option.value}
                    className={cn(
                      "relative flex cursor-pointer select-none items-center justify-between gap-2 rounded-lg px-2.5 py-2 text-xs font-semibold text-[var(--text)] outline-none transition-colors",
                      TIPO_TONE.itemFocus,
                      TIPO_TONE.selected
                    )}
                  >
                    <span className="flex items-center gap-2">
                      <span className={cn("flex h-5 w-5 items-center justify-center rounded-md ring-1", TIPO_TONE.icon)}>
                        <OptionIcon size={12} />
                      </span>
                      <SelectPrimitive.ItemText>{option.label}</SelectPrimitive.ItemText>
                    </span>
                    <SelectPrimitive.ItemIndicator>
                      <Check size={14} className={cn("shrink-0", TIPO_TONE.check)} />
                    </SelectPrimitive.ItemIndicator>
                  </SelectPrimitive.Item>
                );
              })}
            </SelectPrimitive.Viewport>
          </SelectPrimitive.Content>
        </SelectPrimitive.Portal>
      </SelectPrimitive.Root>
    </div>
  );
}

const USUARIO_TONE = {
  trigger: "border-[#10B981]/25 hover:border-[#10B981]/60 focus-visible:border-[#10B981] focus-visible:ring-[#10B981]/20 data-[state=open]:border-[#10B981]/70 data-[state=open]:ring-[#10B981]/20",
  icon: "bg-[#10B981]/15 text-[#34D399] ring-[#10B981]/20",
  content: "border-[#10B981]/30",
  itemFocus: "focus:bg-[#10B981]/10",
  selected: "data-[state=checked]:bg-[#10B981]/12 data-[state=checked]:text-[#A7F3D0]",
  check: "text-[#34D399]",
  chevron: "text-[#34D399]",
};

function UsuarioFilterSelect({
  value,
  onValueChange,
  usuarios,
  currentUserId,
}: {
  value: string;
  onValueChange: (v: string) => void;
  usuarios: { id: number; nombre: string }[];
  currentUserId?: number;
}) {
  const selectedOption =
    value === "TODOS"
      ? { id: "TODOS", nombre: "Todos los usuarios" }
      : usuarios.find((u) => String(u.id) === value) ?? { id: "TODOS", nombre: "Todos los usuarios" };

  return (
    <div className="flex flex-col gap-1">
      <label className="text-[11px] font-semibold text-[var(--text-secondary)] uppercase tracking-wider">
        Usuario
      </label>
      <SelectPrimitive.Root value={value} onValueChange={onValueChange}>
        <SelectPrimitive.Trigger
          className={cn(
            "group flex h-10 min-w-[155px] max-w-[200px] items-center justify-between gap-2 rounded-xl border bg-[var(--bg)] px-3 text-sm font-semibold text-[var(--text)] shadow-[var(--shadow-sm)] outline-none transition-all duration-200",
            USUARIO_TONE.trigger
          )}
        >
          <span className="flex items-center gap-2 truncate">
            <span className={cn("flex h-6 w-6 shrink-0 items-center justify-center rounded-lg ring-1", USUARIO_TONE.icon)}>
              <User size={13} />
            </span>
            <span className="truncate">{selectedOption.nombre}</span>
          </span>
          <SelectPrimitive.Icon asChild>
            <svg
              className={cn("h-4 w-4 shrink-0 transition-transform duration-200 group-data-[state=open]:rotate-180", USUARIO_TONE.chevron)}
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2.2"
            >
              <path d="m6 9 6 6 6-6" />
            </svg>
          </SelectPrimitive.Icon>
        </SelectPrimitive.Trigger>
        <SelectPrimitive.Portal>
          <SelectPrimitive.Content
            position="popper"
            sideOffset={6}
            className={cn(
              "z-50 min-w-[190px] max-h-[280px] overflow-y-auto rounded-xl border bg-[var(--card)] p-1.5 shadow-[var(--shadow-md)] animate-in fade-in-80",
              USUARIO_TONE.content
            )}
          >
            <SelectPrimitive.Viewport className="space-y-1">
              <SelectPrimitive.Item
                value="TODOS"
                className={cn(
                  "relative flex cursor-pointer select-none items-center justify-between gap-2 rounded-lg px-2.5 py-2 text-xs font-semibold text-[var(--text)] outline-none transition-colors",
                  USUARIO_TONE.itemFocus,
                  USUARIO_TONE.selected
                )}
              >
                <span className="flex items-center gap-2 truncate">
                  <span className={cn("flex h-5 w-5 items-center justify-center rounded-md ring-1", USUARIO_TONE.icon)}>
                    <User size={12} />
                  </span>
                  <SelectPrimitive.ItemText>Todos los usuarios</SelectPrimitive.ItemText>
                </span>
                <SelectPrimitive.ItemIndicator>
                  <Check size={14} className={cn("shrink-0", USUARIO_TONE.check)} />
                </SelectPrimitive.ItemIndicator>
              </SelectPrimitive.Item>

              {usuarios.map((user) => (
                <SelectPrimitive.Item
                  key={user.id}
                  value={String(user.id)}
                  className={cn(
                    "relative flex cursor-pointer select-none items-center justify-between gap-2 rounded-lg px-2.5 py-2 text-xs font-semibold text-[var(--text)] outline-none transition-colors",
                    USUARIO_TONE.itemFocus,
                    USUARIO_TONE.selected
                  )}
                >
                  <span className="flex items-center gap-2 truncate">
                    <span className={cn("flex h-5 w-5 items-center justify-center rounded-md ring-1", USUARIO_TONE.icon)}>
                      <User size={12} />
                    </span>
                    <SelectPrimitive.ItemText>
                      {user.nombre}
                      {currentUserId === user.id ? " (Tú)" : ""}
                    </SelectPrimitive.ItemText>
                  </span>
                  <SelectPrimitive.ItemIndicator>
                    <Check size={14} className={cn("shrink-0", USUARIO_TONE.check)} />
                  </SelectPrimitive.ItemIndicator>
                </SelectPrimitive.Item>
              ))}
            </SelectPrimitive.Viewport>
          </SelectPrimitive.Content>
        </SelectPrimitive.Portal>
      </SelectPrimitive.Root>
    </div>
  );
}

function estadoBadge(estado: string) {
  switch (estado) {
    case "PENDIENTE":
      return (
        <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold bg-[#78350F]/40 text-[#FBBF24] border border-[#D97706]/30">
          <span className="h-1.5 w-1.5 rounded-full bg-[#FBBF24]" />
          Pendiente
        </span>
      );
    case "APROBADA":
      return (
        <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold bg-[#064E3B]/40 text-[#34D399] border border-[#059669]/30">
          <span className="h-1.5 w-1.5 rounded-full bg-[#34D399]" />
          Aprobada
        </span>
      );
    case "RECHAZADA":
      return (
        <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold bg-[#450A0A]/40 text-[#F87171] border border-[#DC2626]/30">
          <span className="h-1.5 w-1.5 rounded-full bg-[#F87171]" />
          Rechazada
        </span>
      );
    case "CANCELADA":
      return (
        <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold bg-[#1F2937]/50 text-gray-400 border border-gray-600/30">
          <span className="h-1.5 w-1.5 rounded-full bg-gray-400" />
          Cancelada
        </span>
      );
    default:
      return (
        <span className="inline-flex items-center px-3 py-1 rounded-full text-xs font-semibold bg-[var(--panel)] text-[var(--text-muted)] border border-[var(--border)]">
          {estado}
        </span>
      );
  }
}

function origenBadge(origen: "PRODUCTOS" | "CAJA") {
  if (origen === "CAJA") {
    return (
      <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[11px] font-black uppercase tracking-wider bg-[#5B21B6]/15 text-[#A78BFA] border border-[#7C3AED]/25">
        <Wallet size={11} strokeWidth={2.5} />
        CAJA
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[11px] font-black uppercase tracking-wider bg-[#047857]/15 text-[#34D399] border border-[#059669]/25">
      <TrendingUp size={11} strokeWidth={2.5} />
      PRODUCTOS
    </span>
  );
}

function formatDateOnly(d: Date | string) {
  try {
    return format(new Date(d), "dd/MM/yy", { locale: es });
  } catch {
    return "—";
  }
}

function formatTimeOnly(d: Date | string) {
  try {
    return format(new Date(d), "HH:mm", { locale: es });
  } catch {
    return "";
  }
}

/* ────────────────────── Caja Detail Modal ────────────────────── */

function CajaDetailModal({
  open,
  onOpenChange,
  solicitud,
  userRole,
  currentUserId,
  onSuccess,
}: {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  solicitud: SolicitudUnificada;
  userRole: string;
  currentUserId?: number;
  onSuccess: () => void;
}) {
  const [isPending, startTransition] = useTransition();
  const [motivoRechazo, setMotivoRechazo] = useState("");
  const [showRechazo, setShowRechazo] = useState(false);
  const [showCancelConfirm, setShowCancelConfirm] = useState(false);

  const isAdmin = userRole === "ADMINISTRADOR";
  const isPendiente = solicitud.estado === "PENDIENTE";
  const isOwnSolicitud = currentUserId !== undefined && solicitud.solicitanteId === currentUserId;

  const handleAprobar = () => {
    startTransition(async () => {
      const res = await aprobarSolicitudCaja(solicitud.id);
      if ("error" in res && res.error) {
        toast.error(res.error);
        return;
      }
      toast.success(`Solicitud de caja #${solicitud.id} aprobada`);
      onOpenChange(false);
      onSuccess();
    });
  };

  const handleRechazar = () => {
    if (!motivoRechazo.trim()) {
      toast.error("El motivo de rechazo es obligatorio.");
      return;
    }
    startTransition(async () => {
      const res = await rechazarSolicitudCaja(solicitud.id, motivoRechazo.trim());
      if ("error" in res && res.error) {
        toast.error(res.error);
        return;
      }
      toast.success(`Solicitud de caja #${solicitud.id} rechazada`);
      onOpenChange(false);
      onSuccess();
    });
  };

  const handleCancelar = () => {
    startTransition(async () => {
      const res = await cancelarSolicitudUnificada(solicitud.id, "solicitud_caja");
      if ("error" in res && res.error) {
        toast.error(res.error);
        return;
      }
      toast.success(`Solicitud de caja #${solicitud.id} cancelada`);
      onOpenChange(false);
      onSuccess();
    });
  };

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-sm p-4 animate-in fade-in duration-150"
      onClick={() => onOpenChange(false)}
    >
      <div
        className="bg-[#111318] border border-[#232734] rounded-2xl p-6 w-full max-w-lg max-h-[90dvh] overflow-y-auto shadow-2xl space-y-4"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-4">
          <div>
            <h3 className="text-lg font-bold text-white">
              Solicitud de caja #{solicitud.id}
            </h3>
            <p className="text-xs text-[#94A3B8] mt-1">{solicitud.tipo}</p>
          </div>
          <div className="flex items-center gap-2">
            {estadoBadge(solicitud.estado)}
            <button
              type="button"
              onClick={() => onOpenChange(false)}
              className="p-1.5 rounded-lg text-gray-400 hover:text-white hover:bg-white/10 transition-colors"
              title="Cerrar"
            >
              <X size={18} />
            </button>
          </div>
        </div>

        <div className="space-y-2 rounded-xl border border-[var(--border)] bg-[var(--bg)] p-4">
          <div className="flex justify-between text-sm">
            <span className="text-[var(--text-secondary)]">Tipo</span>
            <span className="font-medium text-[var(--text)]">
              {solicitud.tipo}
            </span>
          </div>
          <div className="flex justify-between text-sm">
            <span className="text-[var(--text-secondary)]">Solicitante</span>
            <span className="font-medium text-[var(--text)]">
              {solicitud.solicitanteNombre}
            </span>
          </div>
          {solicitud.monto != null && (
            <div className="flex justify-between text-sm">
              <span className="text-[var(--text-secondary)]">Monto</span>
              <span className="font-medium text-[var(--text)]">
                ${solicitud.monto.toLocaleString("es-AR")}
              </span>
            </div>
          )}
          {solicitud.motivo && (
            <div className="flex justify-between text-sm">
              <span className="text-[var(--text-secondary)]">Motivo</span>
              <span className="font-medium text-[var(--text)] text-right max-w-[250px]">
                {solicitud.motivo}
              </span>
            </div>
          )}
          <div className="flex justify-between text-sm">
            <span className="text-[var(--text-secondary)]">Fecha</span>
            <span className="font-medium text-[var(--text)]">
              {formatDateOnly(solicitud.fecha)}{" "}
              {formatTimeOnly(solicitud.fecha)}
            </span>
          </div>
        </div>

        {/* Admin Pending Actions */}
        {isAdmin && isPendiente && !showRechazo && (
          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setShowRechazo(true)}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-bold border border-[var(--danger)]/50 bg-[var(--danger)]/10 text-[var(--danger)] hover:bg-[var(--danger)]/20 transition-colors"
            >
              <X size={14} />
              Rechazar
            </button>
            <button
              type="button"
              onClick={handleAprobar}
              disabled={isPending}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-bold bg-[#047857] hover:bg-[#065F46] text-white shadow-sm transition-colors disabled:opacity-50"
            >
              <Check size={14} />
              {isPending ? "Aprobando..." : "Aprobar"}
            </button>
          </div>
        )}

        {/* Admin Reject Form */}
        {isAdmin && isPendiente && showRechazo && (
          <div className="space-y-3 pt-2">
            <div>
              <label className="block text-xs font-bold text-white uppercase tracking-wider mb-1.5">
                Motivo del rechazo <span className="text-[#EF4444]">*</span>
              </label>
              <textarea
                value={motivoRechazo}
                onChange={(e) => setMotivoRechazo(e.target.value)}
                placeholder="Indicá el motivo del rechazo..."
                rows={3}
                className="w-full px-3 py-2 bg-[#161922] border border-[#232734] rounded-xl text-sm text-white focus:outline-none focus:border-[#7C3AED] resize-none transition-colors"
                autoFocus
              />
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => {
                  setShowRechazo(false);
                  setMotivoRechazo("");
                }}
                className="px-4 py-2 rounded-xl text-xs font-bold border border-[var(--border)] text-[var(--text-secondary)] hover:bg-[var(--panel)] transition-colors"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={handleRechazar}
                disabled={isPending || !motivoRechazo.trim()}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-bold bg-[var(--danger)] hover:bg-[var(--danger)]/80 text-white shadow-sm transition-colors disabled:opacity-50"
              >
                <X size={14} />
                {isPending ? "Rechazando..." : "Confirmar rechazo"}
              </button>
            </div>
          </div>
        )}

        {/* Employee Cancel Confirm */}
        {!isAdmin && isPendiente && isOwnSolicitud && showCancelConfirm && (
          <div className="space-y-3 pt-2">
            <p className="text-xs text-[var(--text-secondary)]">
              ¿Estás seguro de que deseás cancelar tu solicitud? Esta acción no se puede deshacer.
            </p>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowCancelConfirm(false)}
                className="px-4 py-2 rounded-xl text-xs font-semibold border border-[var(--border)] text-[var(--text-secondary)] hover:bg-[var(--panel)] transition-colors"
              >
                Volver
              </button>
              <button
                type="button"
                onClick={handleCancelar}
                disabled={isPending}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-bold bg-amber-600 hover:bg-amber-500 text-white shadow-sm transition-colors disabled:opacity-50"
              >
                <Ban size={14} />
                {isPending ? "Cancelando..." : "Sí, Cancelar"}
              </button>
            </div>
          </div>
        )}

        {/* Non-Admin Normal Pending View */}
        {!isAdmin && isPendiente && isOwnSolicitud && !showCancelConfirm && (
          <div className="flex justify-end pt-2">
            <button
              type="button"
              onClick={() => setShowCancelConfirm(true)}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-bold border border-amber-500/50 bg-amber-500/10 text-amber-400 hover:bg-amber-500/20 transition-colors"
            >
              <Ban size={14} />
              Cancelar solicitud
            </button>
          </div>
        )}
      </div>
    </div>
  );
}

/* ────────────────────── Component ────────────────────── */

function SolicitudEdicionDetail({ solicitud, userRole, onClose, onSuccess }: { solicitud: SolicitudUnificada; userRole: string; onClose: () => void; onSuccess: () => void }) {
  const [pending, startTransition] = useTransition();
  const [rejectionReason, setRejectionReason] = useState("");
  const [error, setError] = useState("");
  const approve = () => startTransition(async () => { const result = await aprobarSolicitudUnificada(solicitud.id, "solicitud_edicion_producto"); if (result.error) toast.error(result.error); else { toast.success("Solicitud aprobada"); onSuccess(); } });
  const reject = () => {
    const reason = rejectionReason.trim();
    if (!reason) {
      setError("El motivo de rechazo es obligatorio.");
      return;
    }
    setError("");
    startTransition(async () => {
      const result = await rechazarSolicitudUnificada(solicitud.id, "solicitud_edicion_producto", reason);
      if (result.error) setError(result.error);
      else { toast.success("Solicitud rechazada"); onSuccess(); }
    });
  };
  const TypeIcon = TIPO_ICON_BY_VALUE[solicitud.tipo] ?? Edit3;
  const comparisonRows = [
    ["Nombre", solicitud.nombreActual, solicitud.nombrePropuesto],
    ["Marca", solicitud.marcaActual || "—", solicitud.marcaPropuesta || "—"],
    ["Categoría", solicitud.categoriaActual, solicitud.categoriaPropuesta],
    ["Proveedor", solicitud.proveedorActual, solicitud.proveedorPropuesto],
    ["Stock mínimo", solicitud.stockMinimoActual, solicitud.stockMinimoPropuesto],
  ] as const;

  return (
    <Dialog open={true} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="sm:max-w-[620px] max-h-[90vh] overflow-y-auto scrollbar-thin bg-[var(--card)] border-[var(--border)] text-[var(--text)] p-6 shadow-2xl rounded-2xl">
        <DialogHeader className="space-y-3 pb-4 border-b border-[var(--border)]">
          <div className="flex items-start justify-between gap-4">
            <div className="flex min-w-0 items-center gap-3">
              <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-violet-500/15 text-violet-400 ring-1 ring-violet-500/25">
                <TypeIcon size={22} />
              </div>
              <div className="min-w-0">
                <DialogTitle className="flex items-center gap-2 text-lg font-bold text-[var(--text)]">
                  <span>Edición de producto #{solicitud.id}</span>
                </DialogTitle>
                <DialogDescription className="mt-0.5 break-words text-xs text-[var(--text-secondary)]">
                  {solicitud.productoNombre} · {solicitud.solicitanteNombre}
                </DialogDescription>
              </div>
            </div>
          </div>
        </DialogHeader>

        <div className="mt-2 overflow-x-auto rounded-xl border border-[var(--border)]">
          <div className="grid min-w-[20rem] grid-cols-[minmax(5rem,0.7fr)_minmax(0,1fr)_minmax(0,1fr)] gap-x-2 bg-[var(--bg)] px-2 py-2 text-[10px] font-bold uppercase text-[var(--text-secondary)] sm:px-3">
            <span>Campo</span>
            <span>Actual</span>
            <span>Propuesto</span>
          </div>
          {comparisonRows.map(([label, current, proposed]) => (
            <div
              key={label}
              className="grid min-w-[20rem] grid-cols-[minmax(5rem,0.7fr)_minmax(0,1fr)_minmax(0,1fr)] gap-x-2 border-t border-[var(--border)] px-2 py-2 text-xs sm:px-3 sm:text-sm"
            >
              <span className="min-w-0 break-words font-semibold text-[var(--text-secondary)]">{label}</span>
              <span className="min-w-0 break-words text-[var(--text)]">{current ?? "—"}</span>
              <span className="min-w-0 break-words font-bold text-emerald-400">{proposed ?? "—"}</span>
            </div>
          ))}
        </div>

        {userRole === "ADMINISTRADOR" && solicitud.estado === "PENDIENTE" && (
          <div className="mt-4 space-y-3">
            <div className="space-y-1.5">
              <label htmlFor={`product-edit-rejection-${solicitud.id}`} className="text-xs font-bold text-[var(--text-secondary)]">
                Motivo de rechazo
              </label>
              <textarea
                id={`product-edit-rejection-${solicitud.id}`}
                value={rejectionReason}
                onChange={(event) => { setRejectionReason(event.target.value); if (error) setError(""); }}
                rows={3}
                disabled={pending}
                placeholder="Describe el motivo del rechazo"
                className="w-full resize-y rounded-xl border border-[var(--border)] bg-[var(--bg)] px-3 py-2 text-sm text-[var(--text)] outline-none transition focus:border-rose-500 focus:ring-1 focus:ring-rose-500 disabled:opacity-50"
              />
              {error && <p className="text-xs font-semibold text-rose-400" role="alert">{error}</p>}
            </div>
            <div className="flex flex-wrap justify-end gap-2">
              <button type="button" disabled={pending} onClick={reject} className="rounded-xl bg-rose-600 px-4 py-2 text-sm font-bold text-white disabled:opacity-50">
                Rechazar
              </button>
              <button type="button" disabled={pending} onClick={approve} className="rounded-xl bg-emerald-600 px-4 py-2 text-sm font-bold text-white disabled:opacity-50">
                Aprobar
              </button>
            </div>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}

export default function SolicitudesTable({
  solicitudes,
  userRole,
  userId,
  initialFilter,
  allowedTypes,
}: SolicitudesTableProps) {
  const router = useRouter();
  const searchParams = useSearchParams();

  const [filter, setFilter] = useState<EstadoTab>(() => {
    const estadoParam = searchParams.get("estado") || searchParams.get("filter") || initialFilter;
    if (
      estadoParam === "PENDIENTE" ||
      estadoParam === "APROBADA" ||
      estadoParam === "RECHAZADA" ||
      estadoParam === "CANCELADA" ||
      estadoParam === "TODAS"
    ) {
      return estadoParam;
    }
    return "PENDIENTE";
  });
  const [search, setSearch] = useState("");
  const [moduloFilter, setModuloFilter] = useState<ModuloFilter>(() => {
    if (userRole !== "ADMINISTRADOR") return "TODOS";
    if (initialFilter === "PRODUCTOS") return "PRODUCTOS";
    if (initialFilter === "CAJA") return "CAJA";
    return "TODOS";
  });
  const [tipoFilter, setTipoFilter] = useState<TipoFilter>("TODOS");
  const [usuarioFilter, setUsuarioFilter] = useState<string>("TODOS");
  const [highlightedSolicitudId, setHighlightedSolicitudId] = useState<number | null>(() => {
    const idParam = searchParams.get("solicitudId") || searchParams.get("highlight") || searchParams.get("id");
    const parsed = Number(idParam);
    return !Number.isNaN(parsed) && parsed > 0 ? parsed : null;
  });
  const [selectedSolicitud, setSelectedSolicitud] =
    useState<SolicitudUnificada | null>(null);
  const [rejectModalSolicitud, setRejectModalSolicitud] =
    useState<SolicitudUnificada | null>(null);
  const [cancelModalSolicitud, setCancelModalSolicitud] =
    useState<SolicitudUnificada | null>(null);
  const [rejectionReason, setRejectionReason] = useState("");
  const [actionPendingId, setActionPendingId] = useState<number | null>(null);
  const [, startActionTransition] = useTransition();
  const isAdmin = userRole === "ADMINISTRADOR";
  const effectiveModuloFilter = isAdmin ? moduloFilter : "TODOS";

  const lastProcessedParamsRef = useRef<string | null>(null);

  const usuariosOptions = useMemo(() => {
    const map = new Map<number, string>();
    for (const s of solicitudes) {
      if (s.solicitanteId && s.solicitanteNombre) {
        map.set(s.solicitanteId, s.solicitanteNombre);
      }
    }
    return Array.from(map.entries())
      .map(([id, nombre]) => ({ id, nombre }))
      .sort((a, b) => a.nombre.localeCompare(b.nombre));
  }, [solicitudes]);

  /* ── Sincronizar filtros y highlight con query params de la URL ── */
  useEffect(() => {
    const paramsStr = searchParams.toString();
    if (lastProcessedParamsRef.current === paramsStr) return;
    lastProcessedParamsRef.current = paramsStr;

    startActionTransition(() => {
      const estadoParam = searchParams.get("estado") || searchParams.get("filter");
      if (
        estadoParam === "PENDIENTE" ||
        estadoParam === "APROBADA" ||
        estadoParam === "RECHAZADA" ||
        estadoParam === "CANCELADA" ||
        estadoParam === "TODAS"
      ) {
        setFilter(estadoParam);
      }

      const idParam = searchParams.get("solicitudId") || searchParams.get("highlight") || searchParams.get("id");
      const parsed = Number(idParam);
      if (!Number.isNaN(parsed) && parsed > 0) {
        setHighlightedSolicitudId(parsed);
        setSearch("");
        setModuloFilter("TODOS");
        setTipoFilter("TODOS");
        setUsuarioFilter("TODOS");
      } else if (!idParam) {
        setHighlightedSolicitudId(null);
      }
    });
  }, [searchParams]);

  /* ── Auto-scroll a la solicitud resaltada ── */
  useEffect(() => {
    if (highlightedSolicitudId) {
      const timer = setTimeout(() => {
        const el = document.getElementById(`solicitud-row-${highlightedSolicitudId}`);
        if (el) {
          el.scrollIntoView({ behavior: "smooth", block: "center" });
        }
      }, 150);
      return () => clearTimeout(timer);
    }
  }, [highlightedSolicitudId, solicitudes]);

  const handleModuloChange = useCallback((newMod: ModuloFilter) => {
    setModuloFilter(newMod);
    setTipoFilter("TODOS");
  }, []);

  const hasActiveFilters =
    search !== "" ||
    effectiveModuloFilter !== "TODOS" ||
    tipoFilter !== "TODOS" ||
    usuarioFilter !== "TODOS" ||
    filter !== "PENDIENTE" ||
    highlightedSolicitudId !== null;

  const handleClearFilters = useCallback(() => {
    setSearch("");
    setModuloFilter("TODOS");
    setTipoFilter("TODOS");
    setUsuarioFilter("TODOS");
    setFilter("PENDIENTE");
    setHighlightedSolicitudId(null);
    lastProcessedParamsRef.current = "";
    if (searchParams.toString()) {
      router.replace("/solicitudes");
    }
  }, [router, searchParams]);

  const handleQuickApprove = (e: React.MouseEvent, sol: SolicitudUnificada) => {
    e.stopPropagation();
    if (!sol.origenTabla) return;
    if (
      sol.tipo === "Producto-Reposición" ||
      sol.origenTabla === "solicitud_reposicion" ||
      sol.origenTabla === undefined
    ) {
      // Reposición requiere definir forma de pago y verificar precio de compra
      handleVer(sol);
      return;
    }
    setActionPendingId(sol.id);
    startActionTransition(async () => {
      try {
        const res = await aprobarSolicitudUnificada(sol.id, sol.origenTabla);
        if ("error" in res && res.error) {
          toast.error(res.error);
        } else {
          toast.success(`Solicitud #${sol.id} aprobada`);
          router.refresh();
        }
      } catch {
        toast.error("Error inesperado al aprobar la solicitud");
      } finally {
        setActionPendingId(null);
      }
    });
  };

  const handleOpenRejectModal = (e: React.MouseEvent, sol: SolicitudUnificada) => {
    e.stopPropagation();
    setRejectModalSolicitud(sol);
    setRejectionReason("");
  };

  const handleConfirmReject = () => {
    if (!rejectModalSolicitud || !rejectModalSolicitud.origenTabla) return;
    if (!rejectionReason.trim()) {
      toast.error("Debe ingresar un motivo de rechazo");
      return;
    }
    setActionPendingId(rejectModalSolicitud.id);
    startActionTransition(async () => {
      try {
        const res = await rechazarSolicitudUnificada(
          rejectModalSolicitud.id,
          rejectModalSolicitud.origenTabla!,
          rejectionReason.trim()
        );
        if ("error" in res && res.error) {
          toast.error(res.error);
        } else {
          toast.success(`Solicitud #${rejectModalSolicitud.id} rechazada`);
          setRejectModalSolicitud(null);
          router.refresh();
        }
      } catch {
        toast.error("Error inesperado al rechazar la solicitud");
      } finally {
        setActionPendingId(null);
      }
    });
  };

  const handleOpenCancelModal = (e: React.MouseEvent, sol: SolicitudUnificada) => {
    e.stopPropagation();
    setCancelModalSolicitud(sol);
  };

  const handleConfirmCancel = () => {
    if (!cancelModalSolicitud || !cancelModalSolicitud.origenTabla) return;
    setActionPendingId(cancelModalSolicitud.id);
    startActionTransition(async () => {
      try {
        const res = await cancelarSolicitudUnificada(
          cancelModalSolicitud.id,
          cancelModalSolicitud.origenTabla!
        );
        if ("error" in res && res.error) {
          toast.error(res.error);
        } else {
          toast.success(`Solicitud #${cancelModalSolicitud.id} cancelada`);
          setCancelModalSolicitud(null);
          router.refresh();
        }
      } catch {
        toast.error("Error inesperado al cancelar la solicitud");
      } finally {
        setActionPendingId(null);
      }
    });
  };

  const filteredByCriteria = useMemo(() => {
    const allowed = new Set(allowedTypes);
    return solicitudes.filter((s) => {
      if (!allowed.has(s.tipo as SolicitudTipo)) return false;
      if (search) {
        const q = search.toLowerCase();
        const matchId = String(s.id).includes(q) || `#${s.id}`.includes(q);
        const matchSolicitante = s.solicitanteNombre?.toLowerCase().includes(q);
        const matchProducto = s.productoNombre?.toLowerCase().includes(q) ?? false;
        const matchProveedor = s.proveedorNombre?.toLowerCase().includes(q) ?? false;
        const matchDetalle = s.detalle?.toLowerCase().includes(q) ?? false;
        const matchTipo = s.tipo?.toLowerCase().includes(q);
        const matchMonto = s.monto != null ? String(s.monto).includes(q) : false;
        if (!matchId && !matchSolicitante && !matchProducto && !matchProveedor && !matchDetalle && !matchTipo && !matchMonto) {
          return false;
        }
      }
      if (effectiveModuloFilter !== "TODOS" && s.origen !== effectiveModuloFilter) {
        return false;
      }
      if (tipoFilter !== "TODOS" && s.tipo !== tipoFilter) {
        return false;
      }
      if (usuarioFilter !== "TODOS" && String(s.solicitanteId) !== usuarioFilter) {
        return false;
      }
      return true;
    });
  }, [solicitudes, allowedTypes, search, effectiveModuloFilter, tipoFilter, usuarioFilter]);

  const counts = useMemo(() => {
    return {
      TODAS: filteredByCriteria.length,
      PENDIENTE: filteredByCriteria.filter((s) => s.estado === "PENDIENTE").length,
      APROBADA: filteredByCriteria.filter((s) => s.estado === "APROBADA").length,
      RECHAZADA: filteredByCriteria.filter((s) => s.estado === "RECHAZADA").length,
      CANCELADA: filteredByCriteria.filter((s) => s.estado === "CANCELADA").length,
    };
  }, [filteredByCriteria]);

  const filtered = useMemo(() => {
    if (filter === "TODAS") return filteredByCriteria;
    return filteredByCriteria.filter((s) => s.estado === filter);
  }, [filteredByCriteria, filter]);

  const handleVer = (sol: SolicitudUnificada) => {
    setSelectedSolicitud(sol);
  };

  const handleCloseModal = () => {
    setSelectedSolicitud(null);
  };

  const mapToStockSolicitud = (sol: SolicitudUnificada) => ({
    id: sol.id,
    tipo: (sol.tipo === "Producto-Resta" ? "RESTA" : "REPOSICION") as
      | "RESTA"
      | "REPOSICION",
    cantidad: sol.cantidad ?? 0,
    stockAnterior: 0,
    motivo: sol.detalle,
    estado: sol.estado,
    createdAt: sol.fecha,
    producto: sol.producto ?? {
      id: 0,
      nombre: sol.productoNombre ?? "—",
      cantidad: sol.cantidad ?? 0,
      precioCompra: 0,
      precioVenta: 0,
      activo: true,
    },
    solicitante: { id: sol.solicitanteId, nombreCompleto: sol.solicitanteNombre },
    origenTabla:
      sol.origenTabla === "solicitud_stock" ||
      sol.origenTabla === "solicitud_reposicion" ||
      sol.origenTabla === "solicitud_precio" ||
      sol.origenTabla === "solicitud_caja"
        ? sol.origenTabla
        : undefined,
  });

  const showActionsColumn = filter === "TODAS" || filter === "PENDIENTE";

  const tableColumns = useMemo(() => {
    if (showActionsColumn) {
      return [
        { label: "ID", className: "w-[5%] text-left" },
        { label: "ORIGEN", className: "w-[8%] text-left" },
        { label: "TIPO", className: "w-[14%] text-left" },
        { label: "PRODUCTO / DETALLE", className: "w-[26%] text-left" },
        { label: "SOLICITANTE", className: "w-[13%] text-left" },
        { label: "FECHA", className: "w-[10%] text-left" },
        { label: "ESTADO", className: "w-[10%] text-center" },
        { label: "ACCIONES", className: "w-[14%] text-center" },
      ];
    }
    return [
      { label: "ID", className: "w-[6%] text-left" },
      { label: "ORIGEN", className: "w-[9%] text-left" },
      { label: "TIPO", className: "w-[16%] text-left" },
      { label: "PRODUCTO / DETALLE", className: "w-[30%] text-left" },
      { label: "SOLICITANTE", className: "w-[15%] text-left" },
      { label: "FECHA", className: "w-[12%] text-left" },
      { label: "ESTADO", className: "w-[12%] text-center" },
    ];
  }, [showActionsColumn]);

  return (
    <div className="space-y-3.5 flex flex-col h-auto desk:h-full min-h-0">
      {/* Top Bar: Centered Filters + Search */}
      <div className="shrink-0 flex items-end justify-center gap-3 bg-[var(--card)] p-3 min-h-[76px] rounded-2xl border border-[var(--border)] flex-wrap shadow-sm">
        {/* Estado tabs */}
        <div className="flex flex-col gap-1 max-w-full">
          <label className="text-[11px] font-semibold text-[var(--text-secondary)] uppercase tracking-wider">
            Estado
          </label>
          <div className="flex items-center justify-start sm:justify-center gap-1 p-1 bg-[var(--bg)] rounded-xl border border-[var(--border)] overflow-x-auto max-w-full scrollbar-thin">
            {ESTADO_TABS.map((tab) => {
              const count = counts[tab.key];
              const isActive = filter === tab.key;
              return (
                <button
                  key={tab.key}
                  type="button"
                  onClick={() => setFilter(tab.key)}
                  className={cn(
                    "px-3 py-1.5 rounded-lg text-xs font-bold transition-all duration-150 flex items-center gap-1.5",
                    isActive
                      ? "bg-[var(--brand)] text-white shadow-sm"
                      : "bg-transparent text-[var(--text-secondary)] hover:text-[var(--text)] hover:bg-white/[0.04]"
                  )}
                >
                  <span>{tab.label}</span>
                  <span
                    className={cn(
                      "px-1.5 py-0.5 rounded-full text-[10px] font-black",
                      isActive
                        ? "bg-white/20 text-white"
                        : "text-[var(--text-muted)] bg-[var(--panel)]"
                    )}
                  >
                    {count}
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Separator */}
        <div className="hidden xl:block w-px h-10 bg-[var(--border)]/70 mb-0.5" />

        {/* Search input */}
        <div className="flex flex-col gap-1 w-full sm:w-[260px] md:w-[280px] lg:w-[300px] xl:w-[320px] min-w-[200px]">
          <label className="text-[11px] font-semibold text-[var(--text-secondary)] uppercase tracking-wider">
            Búsqueda
          </label>
          <div className="relative">
            <Search size={15} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-[var(--text-muted)]" />
            <input
              type="text"
              placeholder="Buscar solicitud, producto, usuario..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="w-full h-10 pl-9 pr-8 bg-[var(--bg)] border border-[var(--border)] rounded-xl text-sm font-medium text-[var(--text)] placeholder:text-[var(--text-muted)] focus:outline-none focus:border-[var(--brand)] focus:ring-1 focus:ring-[var(--brand)]/30 hover:border-[var(--border-hover)] transition-all shadow-[var(--shadow-sm)]"
            />
            {search && (
              <button
                type="button"
                onClick={() => setSearch("")}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[var(--text-muted)] hover:text-[var(--text)] p-1 rounded-md transition-colors"
                title="Limpiar búsqueda"
              >
                <X size={14} />
              </button>
            )}
          </div>
        </div>

        {/* Separator */}
        <div className="hidden xl:block w-px h-10 bg-[var(--border)]/70 mb-0.5" />

        {/* Modulo Filter */}
        {isAdmin && (
          <ModuloFilterSelect value={moduloFilter} onValueChange={handleModuloChange} />
        )}

        {/* Tipo Filter */}
        <TipoFilterSelect
          value={tipoFilter}
          onValueChange={setTipoFilter}
          modulo={effectiveModuloFilter}
          allowedTypes={allowedTypes}
        />

        {/* Usuario Filter (Solo visible para Administrador) */}
        {userRole === "ADMINISTRADOR" && (
          <UsuarioFilterSelect
            value={usuarioFilter}
            onValueChange={setUsuarioFilter}
            usuarios={usuariosOptions}
            currentUserId={userId}
          />
        )}

        {/* Botón Limpiar (al final para no desplazar ni romper el orden de los filtros) */}
        {hasActiveFilters && (
          <div className="flex flex-col gap-1 shrink-0 animate-in fade-in duration-150">
            <span aria-hidden="true" className="h-[14px]" />
            <button
              type="button"
              onClick={handleClearFilters}
              className="group flex h-10 min-w-[100px] shrink-0 items-center justify-center gap-2 rounded-xl border border-[var(--brand)]/30 bg-[var(--bg)] py-2 px-3 text-xs font-semibold text-[var(--text)] shadow-[var(--shadow-sm)] outline-none transition-all duration-200 hover:border-[var(--brand)]/60 hover:bg-[var(--brand)]/10 hover:text-white focus-visible:border-[var(--brand)] active:scale-[0.98]"
              title="Limpiar filtros"
            >
              <Eraser size={13} className="text-[var(--brand)]" />
              <span>Limpiar</span>
            </button>
          </div>
        )}
      </div>

      {/* Table */}
      <div className="flex-1 min-h-[300px] max-h-[65dvh] desk:min-h-0 desk:max-h-none overflow-x-auto overflow-y-auto rounded-2xl border border-[var(--border)] bg-[var(--card)] scrollbar-thin">
        <table className="w-full text-sm border-collapse min-w-[960px] table-auto">
          <thead>
            <tr className="bg-[#17191f] whitespace-nowrap">
              {tableColumns.map((col) => (
                <th
                  key={col.label}
                  className={`sticky top-0 z-20 whitespace-nowrap bg-[#17191f] py-3.5 px-4 border-b border-[var(--border)] text-[11px] uppercase tracking-[0.08em] font-extrabold text-[#9DB2D6] ${col.className}`}
                >
                  {col.label}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {filtered.length === 0 ? (
              <tr>
                <td
                  colSpan={tableColumns.length}
                  className="px-4 py-20 text-center text-[var(--text-muted)] text-sm"
                >
                  No hay solicitudes para mostrar en este filtro.
                </td>
              </tr>
            ) : (
              filtered.map((sol) => {
                const isHighlighted = highlightedSolicitudId === sol.id;
                return (
                  <tr
                    key={`${sol.origen}-${sol.origenTabla || "tab"}-${sol.id}`}
                    id={`solicitud-row-${sol.id}`}
                    className={cn(
                      "border-b border-[var(--border)]/40 transition-colors duration-200 cursor-pointer relative",
                      isHighlighted
                        ? "bg-amber-500/[0.12] ring-2 ring-inset ring-amber-500/50 hover:bg-amber-500/[0.18]"
                        : "hover:bg-white/[0.02]"
                    )}
                    onClick={() => {
                      if (isHighlighted) {
                        setHighlightedSolicitudId(null);
                      }
                      handleVer(sol);
                    }}
                  >
                    {/* ID */}
                    <td className="relative px-4 py-3.5 font-mono text-xs font-bold text-[var(--text-muted)] whitespace-nowrap">
                      {isHighlighted && (
                        <span className="absolute left-0 top-1.5 bottom-1.5 w-[4px] rounded-r-full bg-amber-400 shadow-[0_0_12px_rgba(245,158,11,0.8)]" />
                      )}
                      #{sol.id}
                    </td>

                    {/* Origen badge */}
                    <td className="px-4 py-3.5 whitespace-nowrap">{origenBadge(sol.origen)}</td>

                  {/* Tipo */}
                  <td className="px-4 py-3.5 whitespace-nowrap">
                    <span className="inline-flex max-w-full items-center gap-1.5 text-xs font-bold text-[var(--text)]">
                      {solicitudTipoIcon(sol.tipo)}
                      {sol.tipo}
                    </span>
                  </td>

                  {/* Detalle / Producto */}
                  <td className="px-4 py-3.5 min-w-[200px]">
                    {sol.productoNombre ? (
                      <div className="min-w-0 max-w-[280px]">
                        <span className="font-semibold text-[var(--text)] text-xs truncate block" title={sol.productoNombre}>
                          {sol.productoNombre}
                        </span>
                      </div>
                    ) : (
                      <div className="min-w-0 max-w-[280px]">
                        <span className="text-xs font-semibold text-[var(--text)] block truncate" title={sol.detalle}>
                          {sol.detalle || "—"}
                        </span>
                      </div>
                    )}
                  </td>

                  {/* Solicitante */}
                  <td className="px-4 py-3.5 text-xs text-[var(--text-secondary)] truncate max-w-[130px] min-w-[120px]">
                    <span className="font-medium text-[var(--text)] block truncate">
                      {sol.solicitanteNombre}
                    </span>
                    {sol.solicitanteId === userId && (
                      <span className="inline-block mt-0.5 text-[10px] font-bold text-[#34D399]">
                        (Tú)
                      </span>
                    )}
                  </td>

                  {/* Fecha */}
                  <td className="px-4 py-3.5 whitespace-nowrap">
                    <div className="text-xs text-[var(--text-secondary)] whitespace-nowrap leading-tight">
                      <span className="text-[var(--text)] block font-medium">
                        {formatDateOnly(sol.fecha)}
                      </span>
                      <span className="text-[11px] text-[var(--text-muted)]">
                        {formatTimeOnly(sol.fecha)}
                      </span>
                    </div>
                  </td>

                  {/* Estado */}
                  <td className="px-4 py-3.5 text-center whitespace-nowrap">
                    {estadoBadge(sol.estado)}
                  </td>

                  {/* Acciones */}
                  {showActionsColumn && (
                    <td
                      className="px-4 py-3.5 text-center whitespace-nowrap"
                      onClick={(e) => e.stopPropagation()}
                    >
                      <div className="flex items-center justify-center gap-1.5">
                        {sol.estado === "PENDIENTE" && userRole === "ADMINISTRADOR" && (
                          <>
                            <button
                              type="button"
                              disabled={actionPendingId === sol.id}
                              onClick={(e) => handleQuickApprove(e, sol)}
                              className="inline-flex items-center justify-center gap-1 px-2.5 py-1 rounded-lg text-xs font-bold bg-emerald-500/15 text-emerald-400 border border-emerald-500/30 hover:bg-emerald-500/25 hover:border-emerald-500/60 hover:text-white transition-all shadow-sm active:scale-95 disabled:opacity-50"
                              title="Aprobar solicitud"
                            >
                              {actionPendingId === sol.id ? (
                                <Loader2 size={12} className="animate-spin" />
                              ) : (
                                <Check size={13} strokeWidth={2.5} />
                              )}
                              <span>Aprobar</span>
                            </button>

                            <button
                              type="button"
                              disabled={actionPendingId === sol.id}
                              onClick={(e) => handleOpenRejectModal(e, sol)}
                              className="inline-flex items-center justify-center gap-1 px-2.5 py-1 rounded-lg text-xs font-bold bg-rose-500/15 text-rose-400 border border-rose-500/30 hover:bg-rose-500/25 hover:border-rose-500/60 hover:text-white transition-all shadow-sm active:scale-95 disabled:opacity-50"
                              title="Rechazar solicitud"
                            >
                              <X size={13} strokeWidth={2.5} />
                              <span>Rechazar</span>
                            </button>
                          </>
                        )}

                        {sol.estado === "PENDIENTE" && sol.solicitanteId === userId && userRole !== "ADMINISTRADOR" && (
                          <button
                            type="button"
                            disabled={actionPendingId === sol.id}
                            onClick={(e) => handleOpenCancelModal(e, sol)}
                            className="inline-flex items-center justify-center gap-1 px-2.5 py-1 rounded-lg text-xs font-bold bg-amber-500/15 text-amber-400 border border-amber-500/30 hover:bg-amber-500/25 hover:border-amber-500/60 hover:text-white transition-all shadow-sm active:scale-95 disabled:opacity-50"
                            title="Cancelar mi solicitud"
                          >
                            {actionPendingId === sol.id ? (
                              <Loader2 size={12} className="animate-spin" />
                            ) : (
                              <Ban size={12} strokeWidth={2.2} />
                            )}
                            <span>Cancelar</span>
                          </button>
                        )}

                        {sol.estado !== "PENDIENTE" && (
                          <span className="text-xs text-[var(--text-muted)] font-mono">—</span>
                        )}
                      </div>
                    </td>
                  )}
                </tr>
              );
            }))}
          </tbody>
        </table>
      </div>

      {/* Modal: PRODUCTOS (Edición) */}
      {selectedSolicitud && selectedSolicitud.origen === "PRODUCTOS" && selectedSolicitud.origenTabla === "solicitud_edicion_producto" && (
        <SolicitudEdicionDetail solicitud={selectedSolicitud} userRole={userRole} onClose={handleCloseModal} onSuccess={() => { handleCloseModal(); router.refresh(); }} />
      )}

      {/* Modal: PRODUCTOS (Precio) → SolicitudPrecioDetail */}
      {selectedSolicitud &&
        selectedSolicitud.origen === "PRODUCTOS" &&
        (selectedSolicitud.origenTabla === "solicitud_precio" ||
          selectedSolicitud.tipo === "Producto-Precio") && (
          <SolicitudPrecioDetail
            open={true}
            onOpenChange={(open) => {
              if (!open) handleCloseModal();
            }}
            solicitud={selectedSolicitud}
            currentUserId={userId}
            userRole={userRole}
            onSuccess={() => {
              handleCloseModal();
              router.refresh();
            }}
          />
        )}

      {/* Modal: PRODUCTOS (Estado) → SolicitudEstadoProductoDetail */}
      {selectedSolicitud &&
        selectedSolicitud.origen === "PRODUCTOS" &&
        selectedSolicitud.origenTabla === "solicitud_estado_producto" && (
          <SolicitudEstadoProductoDetail
            open={true}
            onOpenChange={(open) => { if (!open) handleCloseModal(); }}
            solicitud={{
              id: selectedSolicitud.id,
              estado: selectedSolicitud.estado,
              fecha: selectedSolicitud.fecha,
              solicitanteId: selectedSolicitud.solicitanteId,
              solicitanteNombre: selectedSolicitud.solicitanteNombre,
              estadoActual: selectedSolicitud.estadoActual ?? "—",
              estadoSolicitado: selectedSolicitud.estadoSolicitado ?? "—",
              motivo: selectedSolicitud.motivo ?? selectedSolicitud.detalle,
              observacionResolucion: selectedSolicitud.observacionResolucion,
              aprobadorNombre: selectedSolicitud.aprobadorNombre,
              fechaResolucion: selectedSolicitud.fechaResolucion,
              producto: selectedSolicitud.producto,
            }}
            currentUserId={userId}
            userRole={userRole}
            onSuccess={() => { handleCloseModal(); router.refresh(); }}
          />
        )}

      {/* Modal: PRODUCTOS (Stock) → SolicitudStockDetail */}
      {selectedSolicitud &&
        selectedSolicitud.origen === "PRODUCTOS" &&
        selectedSolicitud.origenTabla !== "solicitud_precio" &&
        selectedSolicitud.tipo !== "Producto-Precio" &&
        selectedSolicitud.tipo !== "Producto-Edición" &&
        selectedSolicitud.tipo !== "Producto-Estado" && (
          <SolicitudStockDetail
            open={true}
            onOpenChange={(open) => {
              if (!open) handleCloseModal();
            }}
            solicitud={mapToStockSolicitud(selectedSolicitud)}
            currentUserId={userId}
            userRole={userRole}
            onSuccess={() => {
              handleCloseModal();
              router.refresh();
            }}
          />
        )}

      {/* Modal: CAJA → CajaDetailModal */}
      {selectedSolicitud && selectedSolicitud.origen === "CAJA" && (
        <CajaDetailModal
          open={true}
          onOpenChange={(open) => {
            if (!open) handleCloseModal();
          }}
          solicitud={selectedSolicitud}
          userRole={userRole}
          currentUserId={userId}
          onSuccess={() => {
            handleCloseModal();
            router.refresh();
          }}
        />
      )}

      {/* Modal: Confirmación de Rechazo */}
      {rejectModalSolicitud && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-sm p-4 animate-in fade-in-50"
          onClick={() => setRejectModalSolicitud(null)}
        >
          <div
            className="w-full max-w-md bg-[var(--card)] border border-[var(--border)] rounded-2xl p-5 shadow-2xl space-y-4 max-h-[90dvh] overflow-y-auto"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center gap-3">
              <div className="p-2.5 rounded-xl bg-rose-500/15 text-rose-400 ring-1 ring-rose-500/20">
                <AlertTriangle size={20} />
              </div>
              <div>
                <h3 className="text-base font-bold text-[var(--text)]">
                  Rechazar Solicitud #{rejectModalSolicitud.id}
                </h3>
                <p className="text-xs text-[var(--text-secondary)]">
                  {rejectModalSolicitud.tipo} — {rejectModalSolicitud.solicitanteNombre}
                </p>
              </div>
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-[var(--text-secondary)]">
                Motivo del rechazo <span className="text-rose-400">*</span>
              </label>
              <textarea
                value={rejectionReason}
                onChange={(e) => setRejectionReason(e.target.value)}
                placeholder="Explicá la razón por la cual se rechaza este pedido..."
                rows={3}
                className="w-full rounded-xl border border-[var(--border)] bg-[var(--bg)] p-3 text-xs text-[var(--text)] placeholder-[var(--text-muted)] outline-none focus:border-rose-500/60 focus:ring-1 focus:ring-rose-500/30 transition-all resize-none"
              />
            </div>

            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setRejectModalSolicitud(null)}
                className="px-4 py-2 rounded-xl text-xs font-semibold border border-[var(--border)] text-[var(--text-secondary)] hover:bg-[var(--panel)] transition-colors"
              >
                Cancelar
              </button>
              <button
                type="button"
                disabled={!rejectionReason.trim() || actionPendingId === rejectModalSolicitud.id}
                onClick={handleConfirmReject}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-bold bg-rose-600 hover:bg-rose-500 text-white transition-all shadow-md active:scale-95 disabled:opacity-50"
              >
                {actionPendingId === rejectModalSolicitud.id && (
                  <Loader2 size={13} className="animate-spin" />
                )}
                <span>Confirmar Rechazo</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal: Confirmación de Cancelación para Empleado */}
      {cancelModalSolicitud && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-sm p-4 animate-in fade-in-50"
          onClick={() => setCancelModalSolicitud(null)}
        >
          <div
            className="w-full max-w-md bg-[var(--card)] border border-[var(--border)] rounded-2xl p-5 shadow-2xl space-y-4 max-h-[90dvh] overflow-y-auto"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center gap-3">
              <div className="p-2.5 rounded-xl bg-amber-500/15 text-amber-400 ring-1 ring-amber-500/20">
                <Ban size={20} />
              </div>
              <div>
                <h3 className="text-base font-bold text-[var(--text)]">
                  ¿Cancelar tu solicitud #{cancelModalSolicitud.id}?
                </h3>
                <p className="text-xs text-[var(--text-secondary)]">
                  {cancelModalSolicitud.tipo} — {cancelModalSolicitud.detalle || cancelModalSolicitud.productoNombre}
                </p>
              </div>
            </div>

            <p className="text-xs text-[var(--text-secondary)] leading-relaxed">
              Esta acción dará de baja la solicitud y no podrá volver a abrirse. ¿Estás seguro de continuar?
            </p>

            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setCancelModalSolicitud(null)}
                className="px-4 py-2 rounded-xl text-xs font-semibold border border-[var(--border)] text-[var(--text-secondary)] hover:bg-[var(--panel)] transition-colors"
              >
                Volver
              </button>
              <button
                type="button"
                disabled={actionPendingId === cancelModalSolicitud.id}
                onClick={handleConfirmCancel}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-bold bg-amber-600 hover:bg-amber-500 text-white transition-all shadow-md active:scale-95 disabled:opacity-50"
              >
                {actionPendingId === cancelModalSolicitud.id && (
                  <Loader2 size={13} className="animate-spin" />
                )}
                <span>Sí, Cancelar Solicitud</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
