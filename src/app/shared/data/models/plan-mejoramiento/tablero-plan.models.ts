/* Respuestas de tablero-plan-mejoramiento (MID, #985) */
import type { GrupoAccion } from "./plan-mejoramiento.models";

export type OrigenPlan = "INTERNA" | "EXTERNA";
export type GrupoPlan =
  | "SIN_FORMULAR"
  | "EN_FORMULACION"
  | "EN_REVISION"
  | "CON_OBSERVACIONES"
  | "APROBADO"
  | "FINALIZADO";
export type EstadoEjecucion = "PENDIENTE" | "EN_EJECUCION" | "CUMPLIDA" | "VENCIDA";
export type Semaforo = "VENCIDA" | "POR_VENCER" | "AL_DIA" | "SIN_FECHA";
export type RangoCalificacion = "MENOR_60" | "ENTRE_60_79" | "EFICAZ";

export interface OpcionTablero {
  id: number;
  nombre: string;
}

export interface TotalPorOrigen {
  origen: OrigenPlan;
  total: number;
}

export interface EstadoPlanTablero {
  grupo: GrupoPlan;
  total: number;
  fuera_de_plazo: number;
  por_origen: TotalPorOrigen[];
}

export interface AccionesPorOrigen extends TotalPorOrigen {
  eficaces: number;
  avance_pct: number | null;
  vencidas: number;
}

export interface OpcionesFiltros {
  fuentes: OpcionTablero[];
  tipos: OpcionTablero[];
  dependencias: OpcionTablero[];
  auditores: OpcionTablero[];
}

export interface ResumenTablero {
  planes: {
    total: number;
    por_origen: TotalPorOrigen[];
    por_estado: EstadoPlanTablero[];
    formulacion_fuera_plazo: number;
    revision_fuera_plazo: number;
  };
  acciones: {
    total: number;
    eficaces: number;
    /** null cuando no hay acciones: se muestra "—", no 0 %. */
    avance_pct: number | null;
    con_fecha_cumplida: number;
    cumplidas_a_la_fecha: number;
    cumplimiento_pct: number | null;
    por_origen: AccionesPorOrigen[];
    por_estado_ejecucion: { estado: EstadoEjecucion; total: number }[];
    semaforo: { semaforo: Semaforo; total: number }[];
    max_dias_atraso: number;
  };
  opciones: OpcionesFiltros;
}

export interface FilaAvance {
  /** Id de la dependencia (0: sin líder) o del plan, según `avance_por`. */
  id: number | string;
  nombre: string;
  total: number;
  cumplidas: number;
  en_curso: number;
  vencidas: number;
  avance_pct: number;
}

export interface MesTablero {
  /** AAAA-MM o SIN_FECHA. */
  mes: string;
  total: number;
  cumplidas: number;
  vencidas: number;
  por_cumplir: number;
}

export interface SeguimientoTablero {
  avance_por: "DEPENDENCIA" | "PLAN";
  avance: FilaAvance[];
  mes_actual: string;
  por_mes: MesTablero[];
  flujo_evidencias: { grupo: GrupoAccion; total: number }[];
  esperando_calificacion: { total: number; dias_promedio: number | null };
  calificaciones: { rango: RangoCalificacion; total: number }[];
  eficaces_por_tipo: { tipo: string; total: number }[];
}

export interface AccionTablero {
  accion_id: string;
  plan_id: string;
  auditoria_id: string;
  codigo_plan: string;
  nombre_plan: string;
  origen: OrigenPlan;
  fuente: OpcionTablero | null;
  no_accion: string;
  descripcion: string;
  tipo: string;
  dependencia_lider: string;
  dependencias_apoyo: string[];
  fecha_inicio: string | null;
  fecha_fin: string | null;
  dias_para_vencer: number | null;
  estado_ejecucion: EstadoEjecucion;
  semaforo: Semaforo | null;
  grupo: GrupoAccion;
  calificacion: number | null;
  total_soportes: number;
  auditor_plan_asignado: boolean;
}

export interface PlanTablero {
  /** null: auditoría que todavía no tiene plan. */
  plan_id: string | null;
  auditoria_id: string;
  origen: OrigenPlan;
  codigo: string;
  nombre: string;
  nombre_entidad: string | null;
  fuente: OpcionTablero | null;
  tipo: OpcionTablero | null;
  dependencias: OpcionTablero[];
  auditores: (OpcionTablero & { lider: boolean })[];
  grupo: GrupoPlan;
  fecha_apertura: string | null;
  fecha_estado: string | null;
  /** AAAA-MM-DD */
  plazo: string | null;
  fuera_de_plazo: boolean;
  total_acciones: number;
  acciones_eficaces: number;
  avance_pct: number | null;
  acciones_vencidas: number;
}

export interface CambioEstadoPlan {
  estado_id: number | null;
  estado: string;
  usuario: string;
  rol: string;
  observacion: string;
  fecha: string | null;
}

export interface DetallePlanTablero extends PlanTablero {
  acciones: AccionTablero[];
  trazabilidad: CambioEstadoPlan[];
}

export interface ListaTablero<T> {
  total: number;
  items: T[];
}
