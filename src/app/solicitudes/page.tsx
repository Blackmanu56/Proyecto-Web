import React from "react";
import { getSession } from "@/lib/auth.server";
import { requirePermission } from "@/lib/auth-permissions";
import { getSolicitudesUnificadas } from "@/actions/solicitudes";
import SolicitudesTable from "@/components/tables/SolicitudesTable";
import { FileCheck } from "lucide-react";
import { getAllowedSolicitudTypes } from "@/lib/solicitudes-visibility";

interface PageProps {
  searchParams: Promise<{
    filter?: string;
  }>;
}

export const dynamic = "force-dynamic";

export default async function SolicitudesPage({ searchParams }: PageProps) {
  const session = await getSession();
  const params = await searchParams;
  let authorizedSession: Awaited<ReturnType<typeof requirePermission>>;
  try {
    authorizedSession = await requirePermission("solicitudes.ver", session);
  } catch {
    return (
      <div className="flex-1 bg-[var(--bg)] flex items-center justify-center p-6">
        <div className="text-center">
          <p className="text-[var(--danger)] text-lg font-semibold">
            Acceso Denegado
          </p>
          <p className="text-[var(--text-secondary)] text-sm mt-2">
            No tiene permisos para acceder a esta sección.
          </p>
        </div>
      </div>
    );
  }

  const allowedTypes = getAllowedSolicitudTypes(authorizedSession);
  const result = await getSolicitudesUnificadas();

  const solicitudes =
    result && "data" in result ? result.data ?? [] : [];

  const initialFilter = params.filter ?? "PENDIENTE";

  return (
    <div className="module-shell bg-[var(--bg)]">
      <div className="flex-1 flex flex-col min-h-0 p-2 lg:p-3">
        {/* Encabezado */}
        <div className="flex flex-col items-center justify-center shrink-0 mb-3 text-center">
          <div className="flex items-center justify-center gap-3">
            <div className="p-2.5 bg-[var(--brand-light)] rounded-xl text-[var(--brand)] ring-1 ring-[var(--brand)]/20">
              <FileCheck size={24} />
            </div>
            <h1 className="text-2xl lg:text-3xl font-black text-[var(--text)] tracking-tight leading-tight">
              Solicitudes
            </h1>
          </div>
          <p className="mt-1.5 text-sm text-[var(--text-secondary)]">
            Gestión de solicitudes
          </p>
        </div>

        {/* Tabla */}
        <div className="flex-1 min-h-0">
          <React.Suspense fallback={null}>
            <SolicitudesTable
              solicitudes={solicitudes}
              userRole={authorizedSession.role}
              userId={authorizedSession.userId}
              allowedTypes={allowedTypes}
              initialFilter={initialFilter}
            />
          </React.Suspense>
        </div>
      </div>
    </div>
  );
}
