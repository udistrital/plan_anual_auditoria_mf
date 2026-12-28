import { environment } from "src/environments/environment";
import type { GrupoAccion } from "src/app/shared/data/models/plan-mejoramiento/plan-mejoramiento.models";
import type {
  AccionTablero,
  EstadoEjecucion,
  FilaAvance,
  GrupoPlan,
  OpcionTablero,
  OpcionesFiltros,
  OrigenPlan,
  PlanTablero,
  RangoCalificacion,
  Semaforo,
} from "src/app/shared/data/models/plan-mejoramiento/tablero-plan.models";
import { formatearFechaCalendario } from "src/app/shared/utils/fecha-calendario.util";
import type { AlcanceRuta, ParamsTablero } from "../../services/tablero-plan-mejoramiento.service";

const { ROL, CARGO } = environment;

export const SIN_FECHA = "SIN_FECHA";

// ── Vista según el rol ──────────────────────────────────────

export interface VistaTablero {
  alcance: AlcanceRuta["rol"];
  titulo: string;
  descripcion: string;
  /** El ejecutor solo trabaja con acciones: no ve tarjeta, estado ni avisos de planes. */
  verPlanes: boolean;
  filtroDependencia: boolean;
  filtroAuditor: boolean;
  /** Aviso sobre el alcance de las cifras. */
  nota?: string;
  /** Roles sin vista en Gestión de Acciones ni Formulación: no se les ofrece ese enlace. */
  usaModulos: boolean;
}

const general: VistaTablero = {
  alcance: "general",
  titulo: "Tablero de Control · Plan de Mejoramiento",
  descripcion: "Estado de los planes de mejoramiento, avance de sus acciones y vencimientos por dependencia y fuente.",
  verPlanes: true,
  filtroDependencia: true,
  filtroAuditor: true,
  usaModulos: true,
};
const auditor: VistaTablero = {
  ...general,
  alcance: "auditor",
  titulo: "Mis Planes de Mejoramiento",
  descripcion: "Planes en los que está asignado como auditor de la auditoría o del plan.",
  filtroAuditor: false,
};
const auditado: VistaTablero = {
  ...general,
  alcance: "auditado",
  titulo: "Planes de Mi Dependencia",
  descripcion: "Planes de mejoramiento con acciones que lidera su dependencia.",
  filtroDependencia: false,
  nota:
    "Solo se cuentan las acciones que lidera su dependencia. Las acciones de apoyo están en Gestión de Acciones y " +
    "los planes sin formular, en Formulación de Planes.",
};
const ejecutor: VistaTablero = {
  ...general,
  alcance: "ejecutor",
  titulo: "Mis Acciones de Mejora",
  descripcion: "Acciones de los planes de mejoramiento que tiene asignados.",
  verPlanes: false,
};

/** Vista de cada rol, en orden de prioridad (el mismo de Formulación de Planes). */
export const vistaTableroPorRol: Record<string, VistaTablero> = {
  [ROL.JEFE]: general,
  [ROL.AUDITOR_EXPERTO]: general,
  [ROL.ADMIN]: { ...general, usaModulos: false },
  [ROL.SECRETARIO]: { ...general, usaModulos: false },
  [ROL.AUDITOR]: auditor,
  [ROL.AUDITOR_ASISTENTE]: auditor,
  [ROL.EJECUTOR]: ejecutor,
  [ROL.JEFE_DEPENDENCIA]: auditado,
  [ROL.ASISTENTE_DEPENDENCIA]: auditado,
};

export function alcanceDe(rol: string, personaId: number): AlcanceRuta {
  const tipo = vistaTableroPorRol[rol].alcance;
  if (tipo === "general") return { rol: tipo, ids: [] };
  if (tipo !== "auditado") return { rol: tipo, ids: [personaId] };
  return {
    rol: tipo,
    ids: [personaId, rol === ROL.JEFE_DEPENDENCIA ? CARGO.JEFE_DEPENDENCIA_ID : CARGO.ASISTENTE_DEPENDENCIA_ID],
  };
}

// ── Accesos a otros módulos ─────────────────────────────────

export interface AccesoTablero {
  ruta: string[];
  extras?: { state: Record<string, unknown> };
}

const RAIZ = "/plan-mejoramiento";

export function accesoPlan(vista: VistaTablero, plan: { auditoria_id: string; origen: OrigenPlan }): AccesoTablero {
  const ruta = [RAIZ, "ver-plan", plan.auditoria_id];
  // Control Interno dictamina los planes externos acción por acción (igual que en Formulación)
  const revisionExterna =
    plan.origen === "EXTERNA" && vista.usaModulos && (vista.alcance === "general" || vista.alcance === "auditor");
  return revisionExterna ? { ruta, extras: { state: { revisionExterna: true } } } : { ruta };
}

/**
 * Acceso a las evidencias según el rol: el auditor solo revisa los planes que tiene asignados; la
 * dependencia y el ejecutor registran avances cuando el cargue está abierto. null: sin acceso.
 */
export function accesoEvidencias(
  vista: VistaTablero, a: Pick<AccionTablero, "accion_id" | "grupo" | "auditor_plan_asignado">,
): (AccesoTablero & { texto: string; icono: string }) | null {
  const ruta = (paso: string) => [RAIZ, "gestion-acciones", paso, a.accion_id];
  if (vista.alcance === "general") return null;
  if (vista.alcance === "auditor") {
    return a.auditor_plan_asignado
      ? { texto: "Revisar evidencias", icono: "rate_review", ruta: ruta("revisar") }
      : null;
  }
  return a.grupo === "CARGUE_ABIERTO"
    ? { texto: "Registrar avances", icono: "edit_document", ruta: ruta("registrar-avances") }
    : { texto: "Ver acción", icono: "visibility", ruta: ruta("registrar-avances") };
}

export const accesoGestion: AccesoTablero = { ruta: [RAIZ, "gestion-acciones"] };
export const accesoFormulacion: AccesoTablero = { ruta: [RAIZ, "formulacion-planes"] };

// ── Textos y colores ────────────────────────────────────────

interface Etiqueta {
  texto: string;
  detalle: string;
  /** Sufijo de las clases de color: `color-*`. */
  clase: string;
}

export const etiquetaOrigen: Record<OrigenPlan, string> = { INTERNA: "Interna", EXTERNA: "Externa" };

export const etiquetaGrupoPlan: Record<GrupoPlan, string> = {
  SIN_FORMULAR: "Sin formular",
  EN_FORMULACION: "En formulación",
  EN_REVISION: "En revisión del auditor",
  CON_OBSERVACIONES: "Con observaciones",
  APROBADO: "Aprobados · en ejecución",
  FINALIZADO: "Finalizados",
};

/** Estado de un solo plan. */
export const estadoDePlan: Record<GrupoPlan, string> = {
  ...etiquetaGrupoPlan,
  APROBADO: "Aprobado · en ejecución",
  FINALIZADO: "Finalizado",
};

export const etiquetaEstado: Record<EstadoEjecucion, Etiqueta> = {
  PENDIENTE: { texto: "Pendientes", detalle: "Aún no inician", clase: "pendiente" },
  EN_EJECUCION: { texto: "En ejecución", detalle: "Iniciadas o con soportes", clase: "ejecucion" },
  CUMPLIDA: { texto: "Cumplidas", detalle: "Calificadas como eficaces", clase: "verde" },
  VENCIDA: { texto: "Vencidas", detalle: "Fecha fin cumplida sin eficacia", clase: "rojo" },
};

/** Estado de una sola acción: las etiquetas del tablero nombran grupos, en plural. */
const estadoDeAccion: Record<EstadoEjecucion, string> = {
  PENDIENTE: "Pendiente",
  EN_EJECUCION: "En ejecución",
  CUMPLIDA: "Cumplida",
  VENCIDA: "Vencida",
};

export const etiquetaSemaforo: Record<Semaforo, Etiqueta> = {
  VENCIDA: { texto: "Vencidas", detalle: "Fecha fin cumplida", clase: "rojo" },
  POR_VENCER: { texto: "Por vencer", detalle: "En los próximos 30 días", clase: "ambar" },
  AL_DIA: { texto: "Al día", detalle: "Más de 30 días para vencer", clase: "verde" },
  SIN_FECHA: { texto: "Sin fecha", detalle: "Registrar la fecha fin", clase: "gris" },
};

export const etiquetaGrupoAccion: Record<GrupoAccion, { texto: string; clase: string }> = {
  PENDIENTE_HABILITAR: { texto: "Por habilitar cargue", clase: "flujo-1" },
  CARGUE_ABIERTO: { texto: "Cargue abierto", clase: "flujo-2" },
  EN_REVISION: { texto: "En revisión del auditor", clase: "flujo-3" },
  CALIFICADAS: { texto: "Calificadas", clase: "flujo-4" },
};

export const etiquetaRango: Record<RangoCalificacion, { texto: string; clase: string }> = {
  MENOR_60: { texto: "Menos de 60 %", clase: "rojo" },
  ENTRE_60_79: { texto: "Entre 60 % y 79 %", clase: "ambar" },
  EFICAZ: { texto: "80 % o más (eficaz)", clase: "verde" },
};

/** "—" cuando no hay denominador. */
export const textoPorcentaje = (valor: number | null | undefined): string =>
  valor === null || valor === undefined ? "—" : `${valor} %`;

const plural = (n: number, uno: string, varios: string) => `${n} ${n === 1 ? uno : varios}`;

/** Vencimiento de una acción, con la clase de color del semáforo. */
export function textoVencimiento(a: Pick<AccionTablero, "semaforo" | "dias_para_vencer">): { texto: string; clase: string } {
  if (!a.semaforo) return { texto: "Cumplida", clase: "verde" };
  const clase = etiquetaSemaforo[a.semaforo].clase;
  const dias = a.dias_para_vencer;
  if (dias === null) return { texto: "Sin fecha fin", clase };
  if (dias < 0) return { texto: `Vencida hace ${plural(-dias, "día", "días")}`, clase };
  return { texto: dias === 0 ? "Vence hoy" : `Vence en ${plural(dias, "día", "días")}`, clase };
}

export function nombreAccion(a: Pick<AccionTablero, "codigo_plan" | "no_accion">): string {
  return [a.codigo_plan, a.no_accion ? `Acción ${a.no_accion}` : "Acción sin número"].filter(Boolean).join(" · ");
}

export function nombrePlan(p: Pick<PlanTablero, "nombre" | "origen">): string {
  return p.nombre || `Auditoría ${p.origen === "EXTERNA" ? "externa" : "interna"} · sin nombre`;
}

const MESES = ["Ene", "Feb", "Mar", "Abr", "May", "Jun", "Jul", "Ago", "Sep", "Oct", "Nov", "Dic"];

export function textoMes(mes: string): string {
  if (mes === SIN_FECHA) return "Sin fecha";
  const [anio, numero] = mes.split("-");
  return `${MESES[Number(numero) - 1]} ${anio.slice(2)}`;
}

/** Las `maximo` primeras filas y el resto sumado en una sola. */
export function agruparOtras(filas: FilaAvance[], maximo: number): { visibles: FilaAvance[]; otras: FilaAvance | null } {
  // Una sola fila de sobra se muestra tal cual
  if (filas.length <= maximo + 1) return { visibles: filas, otras: null };
  const resto = filas.slice(maximo);
  const sumar = (campo: "total" | "cumplidas" | "en_curso" | "vencidas") => resto.reduce((n, f) => n + f[campo], 0);
  const total = sumar("total");
  const cumplidas = sumar("cumplidas");
  return {
    visibles: filas.slice(0, maximo),
    otras: {
      id: "otras",
      nombre: `Otras ${resto.length}`,
      total,
      cumplidas,
      en_curso: sumar("en_curso"),
      vencidas: sumar("vencidas"),
      avance_pct: Math.round((cumplidas / total) * 100),
    },
  };
}

// ── Filtros ─────────────────────────────────────────────────

export interface FiltrosTablero {
  vigencia: number | null;
  fuentes: number[];
  tipos: number[];
  dependencias: number[];
  incluirApoyo: boolean;
  estadosPlan: GrupoPlan[];
  estadosAccion: EstadoEjecucion[];
  auditor: number | null;
  desde: Date | null;
  hasta: Date | null;
}

export const filtrosVacios = (vigencia: number | null = null): FiltrosTablero => ({
  vigencia,
  fuentes: [],
  tipos: [],
  dependencias: [],
  incluirApoyo: false,
  estadosPlan: [],
  estadosAccion: [],
  auditor: null,
  desde: null,
  hasta: null,
});

const aDia = (fecha: Date): string =>
  [
    fecha.getFullYear(),
    String(fecha.getMonth() + 1).padStart(2, "0"),
    String(fecha.getDate()).padStart(2, "0"),
  ].join("-");

const deDia = (texto: string | null): Date | null => {
  const partes = /^(\d{4})-(\d{2})-(\d{2})$/.exec(texto ?? "");
  if (!partes) return null;
  const fecha = new Date(Number(partes[1]), Number(partes[2]) - 1, Number(partes[3]));
  return aDia(fecha) === texto ? fecha : null;
};

/** Parámetros del MID y de la URL; los filtros vacíos no se envían. */
export function filtrosAParams(f: FiltrosTablero): ParamsTablero {
  const params: ParamsTablero = {};
  const poner = (clave: string, valor: string | number | null | undefined) => {
    if (valor !== null && valor !== undefined && valor !== "") params[clave] = String(valor);
  };
  poner("vigencia-id", f.vigencia);
  poner("fuente-id", f.fuentes.join(","));
  poner("tipo-evaluacion-id", f.tipos.join(","));
  poner("dependencia-id", f.dependencias.join(","));
  poner("incluir-apoyo", f.incluirApoyo ? "true" : null);
  poner("estado-plan", f.estadosPlan.join(","));
  poner("estado-accion", f.estadosAccion.join(","));
  poner("auditor-id", f.auditor);
  poner("vence-desde", f.desde && aDia(f.desde));
  poner("vence-hasta", f.hasta && aDia(f.hasta));
  return params;
}

/** Lee los filtros de la URL. Lo que no se reconoce se descarta: el enlace pudo editarse a mano. */
export function paramsAFiltros(leer: (clave: string) => string | null): FiltrosTablero {
  const lista = (clave: string) => (leer(clave) ?? "").split(",").filter(Boolean);
  const enteros = (clave: string) => lista(clave).map(Number).filter((n) => Number.isSafeInteger(n) && n > 0);
  const conocidos = <T extends string>(clave: string, validos: Record<T, unknown>) =>
    lista(clave).filter((v): v is T => Object.hasOwn(validos, v));
  const desde = deDia(leer("vence-desde"));
  const hasta = deDia(leer("vence-hasta"));
  return {
    vigencia: enteros("vigencia-id")[0] ?? null,
    fuentes: enteros("fuente-id"),
    tipos: enteros("tipo-evaluacion-id"),
    dependencias: enteros("dependencia-id"),
    incluirApoyo: leer("incluir-apoyo") === "true",
    estadosPlan: conocidos("estado-plan", etiquetaGrupoPlan),
    estadosAccion: conocidos("estado-accion", etiquetaEstado),
    auditor: enteros("auditor-id")[0] ?? null,
    desde,
    hasta: desde && hasta && hasta < desde ? null : hasta,
  };
}

export interface ChipFiltro {
  texto: string;
  /** Cambios que quitan el filtro. */
  quitar: Partial<FiltrosTablero>;
}

/** Chips de los filtros activos, sin la vigencia (obligatoria: tiene su propio chip fijo). */
export function chipsFiltros(f: FiltrosTablero, opciones: OpcionesFiltros | null): ChipFiltro[] {
  const chips: ChipFiltro[] = [];
  const agregar = (activo: unknown, texto: string, quitar: Partial<FiltrosTablero>) => {
    if (activo) chips.push({ texto, quitar });
  };
  const nombres = (ids: number[], lista: OpcionTablero[] | undefined) =>
    ids.length === 1 ? (lista?.find((o) => o.id === ids[0])?.nombre ?? "1 seleccionada") : `${ids.length} seleccionadas`;
  const textos = (valores: string[]) => (valores.length === 1 ? valores[0] : `${valores.length} seleccionados`);
  const dia = (fecha: Date | null) => (fecha ? formatearFechaCalendario(fecha) : "…");

  agregar(f.fuentes.length, `Fuente: ${nombres(f.fuentes, opciones?.fuentes)}`, { fuentes: [] });
  agregar(f.tipos.length, `Tipo: ${textos(f.tipos.map((id) => opciones?.tipos.find((o) => o.id === id)?.nombre ?? "1 seleccionado"))}`, { tipos: [] });
  agregar(f.dependencias.length, `Dependencia: ${nombres(f.dependencias, opciones?.dependencias)}`, { dependencias: [], incluirApoyo: false });
  agregar(f.incluirApoyo, "Incluye apoyo", { incluirApoyo: false });
  agregar(f.estadosPlan.length, `Estado del plan: ${textos(f.estadosPlan.map((e) => etiquetaGrupoPlan[e]))}`, { estadosPlan: [] });
  agregar(f.estadosAccion.length, `Estado de la acción: ${textos(f.estadosAccion.map((e) => etiquetaEstado[e].texto))}`, { estadosAccion: [] });
  agregar(f.auditor, `Auditor: ${opciones?.auditores.find((o) => o.id === f.auditor)?.nombre ?? "1 seleccionado"}`, { auditor: null });
  agregar(f.desde || f.hasta, `Vence: ${dia(f.desde)} – ${dia(f.hasta)}`, { desde: null, hasta: null });
  return chips;
}

// ── Exportación ─────────────────────────────────────────────

const fechaTexto = (fecha: string | null): string => (fecha ? formatearFechaCalendario(fecha) : "");

export function filaExcelAccion(a: AccionTablero): Record<string, string | number> {
  return {
    "Código": a.codigo_plan,
    "Plan de mejoramiento": a.nombre_plan,
    "Fuente": a.fuente?.nombre ?? "",
    "No. Acción": a.no_accion,
    "Acción": a.descripcion,
    "Tipo de acción": a.tipo,
    "Dependencia líder": a.dependencia_lider,
    "Dependencias de apoyo": a.dependencias_apoyo.join(", "),
    "Fecha inicio": fechaTexto(a.fecha_inicio),
    "Fecha fin": fechaTexto(a.fecha_fin),
    "Estado": estadoDeAccion[a.estado_ejecucion],
    "Vencimiento": textoVencimiento(a).texto,
    "Seguimiento": etiquetaGrupoAccion[a.grupo].texto,
    "Calificación (%)": a.calificacion ?? "",
  };
}

export function filaExcelPlan(p: PlanTablero): Record<string, string | number> {
  return {
    "Código": p.codigo,
    "Auditoría": nombrePlan(p),
    "Fuente": p.fuente?.nombre ?? "",
    "Tipo de evaluación": p.tipo?.nombre ?? "",
    "Dependencias": p.dependencias.map((d) => d.nombre).join(", "),
    "Auditores": p.auditores.map((a) => a.nombre).join(", "),
    "Estado": estadoDePlan[p.grupo],
    "Plazo": fechaTexto(p.plazo),
    "Fuera de plazo": p.fuera_de_plazo ? "Sí" : "No",
    "Acciones": p.total_acciones,
    "Acciones eficaces": p.acciones_eficaces,
    "Acciones vencidas": p.acciones_vencidas,
    "Avance (%)": p.avance_pct ?? "",
  };
}
