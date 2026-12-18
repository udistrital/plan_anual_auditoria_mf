import { accionesPlanMejoramiento } from "src/app/shared/utils/accionesPorRolYEstado";
import type { AuditoriaFormulacionAuditor } from "src/app/shared/data/models/plan-mejoramiento/plan-mejoramiento.models";
import { claseChipPorGrupoAuditor, grupoDeEstado } from "../formulacion-planes/vista-auditor/vista-auditor.utilidades";

export const ACCION_ASIGNAR_AUDITORES = "Asignar Auditor(es)";

/** Roles que pueden asignar auditores a un plan en algún estado (sale de accionesPlanMejoramiento). */
export const rolesAsignacion: string[] = Object.entries(accionesPlanMejoramiento)
  .filter(([, porEstado]) => Object.values(porEstado).some((acciones) => acciones.includes(ACCION_ASIGNAR_AUDITORES)))
  .map(([rol]) => rol);

/** Filtro rápido «Auditores del plan»: se aplica en el navegador sobre las auditorías ya cargadas. */
export type FiltroAuditoresPlan = "todos" | "sin" | "con";

export interface FilaAsignacion extends AuditoriaFormulacionAuditor {
  /** El plan aún no tiene auditores propios (o la auditoría todavía no tiene plan). */
  sinAuditores: boolean;
  claseEstado: string;
  /** El rol puede asignar en el estado actual del plan (no, p. ej., con el plan finalizado). */
  puedeAsignar: boolean;
}

export interface OpcionFiltroPlan {
  filtro: FiltroAuditoresPlan;
  texto: string;
  cantidad: number;
}

export function crearFila(auditoria: AuditoriaFormulacionAuditor, rol: string): FilaAsignacion {
  return {
    ...auditoria,
    sinAuditores: !auditoria.auditores_plan?.length,
    claseEstado: claseChipPorGrupoAuditor[grupoDeEstado(auditoria.estado_plan_id)],
    puedeAsignar: (accionesPlanMejoramiento[rol]?.[auditoria.estado_plan_id] ?? []).includes(ACCION_ASIGNAR_AUDITORES),
  };
}

function normalizar(texto: string): string {
  return texto.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
}

/** Coincide con el número, el título, la dependencia o los auditores de la auditoría o del plan. */
function coincideBusqueda(fila: FilaAsignacion, busqueda: string): boolean {
  const termino = normalizar(busqueda.trim());
  if (!termino) return true;
  const campos = [
    fila.no_auditoria,
    fila.titulo,
    fila.dependencia_nombre,
    ...(fila.auditores_auditoria ?? []),
    ...(fila.auditores_plan ?? []),
  ];
  return campos.some((c) => normalizar(String(c ?? "")).includes(termino));
}

function coincideFiltro(fila: FilaAsignacion, filtro: FiltroAuditoresPlan): boolean {
  if (filtro === "sin") return fila.sinAuditores;
  if (filtro === "con") return !fila.sinAuditores;
  return true;
}

export function filtrarFilas(filas: FilaAsignacion[], busqueda: string, filtro: FiltroAuditoresPlan): FilaAsignacion[] {
  return filas.filter((f) => coincideBusqueda(f, busqueda) && coincideFiltro(f, filtro));
}

/** Chips con la cantidad de cada opción según la búsqueda actual. */
export function opcionesFiltro(filas: FilaAsignacion[], busqueda: string): OpcionFiltroPlan[] {
  const visibles = filtrarFilas(filas, busqueda, "todos");
  return [
    { filtro: "todos", texto: "Todos", cantidad: visibles.length },
    { filtro: "sin", texto: "Sin auditores", cantidad: visibles.filter((f) => f.sinAuditores).length },
    { filtro: "con", texto: "Con auditores", cantidad: visibles.filter((f) => !f.sinAuditores).length },
  ];
}
