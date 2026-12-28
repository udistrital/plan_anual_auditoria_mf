import { environment } from '../../../environments/environment';
import rolRemitentePorRol from './rolRemitentePorRol';

/**
 * Piezas puras de las notificaciones del Plan de Mejoramiento (#959): qué plantilla usa cada evento, con qué
 * variables y a quién va. Todo el contrato de una notificación vive en `NOTIFICACIONES_PLAN`; para cambiar el
 * nombre de una plantilla o una variable basta editar esa tabla. Sin dependencias de Angular para poder
 * probarlas aisladas.
 */

/** Eventos del flujo del plan que notifican (NOT-xxx del catálogo del analista). */
export type EventoNotificacionPlan =
  | 'aprobacion_informe_final' // NOT-001
  | 'envio_plan_revision' // NOT-006
  | 'rechazo_plan' // NOT-007
  | 'aprobacion_plan' // NOT-008
  | 'auditor_asignado' // NOT-002
  | 'ejecutor_asignado' // propuesta fuera del catálogo
  | 'hallazgo_remitido' // NOT-004
  | 'remision_rechazada' // NOT-005 (#987)
  | 'remitido_terminado' // NOT-019 (#987)
  | 'inicio_plan_modificado' // NOT-018 (propuesta fuera del catálogo)
  | 'dependencia_apoyo' // NOT-003 (por acción)
  | 'cargue_bloqueado' // NOT-009 (por acción)
  | 'cargue_habilitado' // NOT-010 (por acción)
  | 'calificacion_registrada'; // NOT-011 (por acción)

/** Quién recibe cada evento. */
export interface AudienciaNotificacion {
  /**
   * Jefe(s), asistente(s) y correo de la(s) dependencia(s). `true`: las auditadas; `'accion'`: las responsables de la
   * acción (líder y apoyo). La entrada puede acotarlas a unas dependencias concretas.
   */
  dependencias: boolean | 'accion';
  /** Ejecutores asignados al plan (de las dependencias que correspondan); la entrada puede acotarlos a unos usuarios. */
  ejecutores: boolean;
  /** `auditoria`: auditores asignados a la auditoría (aún no hay auditores del plan); `plan`: auditores del plan. */
  auditores: 'auditoria' | 'plan' | false;
}

/** Datos con los que se arman las variables de las plantillas; los textos ya vienen listos para mostrar. */
export interface ContextoPlantillaPlan {
  /** Código OCI de la auditoría (`consecutivo_OCI`). */
  auditCode: string;
  auditName: string;
  dependencyName: string;
  /** Número de la acción (`no_accion`; antes de la aprobación, su posición en el hallazgo). */
  accionCode: string;
  /** Número del hallazgo (índice que se ve en la tabla del plan). */
  findingNumber: string;
  /** Nombre de la dependencia de apoyo vinculada. */
  supportDependencyName: string;
  /** Dependencia a la que se remitió el hallazgo: la que terminó su formulación (NOT-019) o la que rechazó la remisión (NOT-005). */
  destinationDependencyName: string;
  /** Calificación de la acción (0 a 100). */
  compliancePercentage: string;
  /** Fecha de inicio del plan antes y después del cambio, ya formateadas. */
  oldDate: string;
  newDate: string;
  /** Quien ejecuta la acción (auditor); si Terceros no lo identifica, su rol. */
  auditorName: string;
  reviewComments: string;
  businessDays: string;
  dueDate: string;
}

export interface DefinicionNotificacionPlan {
  /** Nombre de la plantilla en SES (se registra con `POST notificacion_mid/v1/template_email`). */
  plantilla: string;
  /** Valor guardado en la bitácora `notificacion` (`metadato.tipo_notificacion`). */
  tipoNotificacion: string;
  audiencia: AudienciaNotificacion;
  /**
   * Notificaciones que se disparan por acción y pueden salir muchas veces: las apaga de golpe
   * `NOTIFICACIONES_POR_ACCION_HABILITADAS` y, si ese mismo plan ya recibió hoy la misma notificación para los mismos
   * destinatarios, no se vuelve a enviar.
   */
  porAccion?: boolean;
  /** Variables de la plantilla, con los nombres del catálogo del analista. */
  variables: (contexto: ContextoPlantillaPlan) => Record<string, string>;
}

export const NOTIFICACIONES_PLAN: Record<EventoNotificacionPlan, DefinicionNotificacionPlan> = {
  // NOT-001
  aprobacion_informe_final: {
    plantilla: 'SISIFO_PM_INFORME_FINAL_APROBADO',
    tipoNotificacion: 'plan_mejoramiento_habilitado_informe_final',
    audiencia: { dependencias: true, ejecutores: false, auditores: 'auditoria' },
    variables: (c) => ({
      audit_code: c.auditCode,
      audit_name: c.auditName,
      business_days: c.businessDays,
      due_date: c.dueDate,
    }),
  },
  // NOT-006
  envio_plan_revision: {
    plantilla: 'SISIFO_PM_PLAN_ENVIADO_REVISION',
    tipoNotificacion: 'plan_mejoramiento_envio_revision',
    audiencia: { dependencias: false, ejecutores: false, auditores: 'plan' },
    variables: (c) => ({
      audit_code: c.auditCode,
      audit_name: c.auditName,
      dependency_name: c.dependencyName,
    }),
  },
  // NOT-007
  rechazo_plan: {
    plantilla: 'SISIFO_PM_PLAN_RECHAZADO',
    tipoNotificacion: 'plan_mejoramiento_rechazo',
    audiencia: { dependencias: true, ejecutores: true, auditores: false },
    variables: (c) => ({
      audit_code: c.auditCode,
      audit_name: c.auditName,
      auditor_name: c.auditorName,
      review_comments: c.reviewComments,
    }),
  },
  // NOT-008
  aprobacion_plan: {
    plantilla: 'SISIFO_PM_PLAN_APROBADO',
    tipoNotificacion: 'plan_mejoramiento_aprobacion',
    audiencia: { dependencias: true, ejecutores: true, auditores: false },
    variables: (c) => ({
      audit_code: c.auditCode,
      audit_name: c.auditName,
      auditor_name: c.auditorName,
    }),
  },
  // NOT-002
  auditor_asignado: {
    plantilla: 'SISIFO_PM_AUDITOR_ASIGNADO',
    tipoNotificacion: 'plan_mejoramiento_auditor_asignado',
    audiencia: { dependencias: false, ejecutores: false, auditores: 'plan' },
    variables: (c) => ({ audit_code: c.auditCode, audit_name: c.auditName }),
  },
  // Ejecutor asignado a un plan (propuesta fuera del catálogo)
  ejecutor_asignado: {
    plantilla: 'SISIFO_PM_EJECUTOR_ASIGNADO',
    tipoNotificacion: 'plan_mejoramiento_ejecutor_asignado',
    audiencia: { dependencias: false, ejecutores: true, auditores: false },
    variables: (c) => ({ audit_code: c.auditCode, audit_name: c.auditName, dependency_name: c.dependencyName }),
  },
  // NOT-004
  hallazgo_remitido: {
    plantilla: 'SISIFO_PM_HALLAZGO_REMITIDO',
    tipoNotificacion: 'plan_mejoramiento_hallazgo_remitido',
    audiencia: { dependencias: true, ejecutores: false, auditores: false },
    variables: (c) => ({ finding_number: c.findingNumber, audit_code: c.auditCode, audit_name: c.auditName }),
  },
  // NOT-005 (#987): la dependencia destino rechazó la remisión; va solo a la dependencia que remitió (`dependenciaIds`), con el motivo
  remision_rechazada: {
    plantilla: 'SISIFO_PM_REMISION_RECHAZADA',
    tipoNotificacion: 'plan_mejoramiento_remision_rechazada',
    audiencia: { dependencias: true, ejecutores: false, auditores: false },
    variables: (c) => ({
      finding_number: c.findingNumber,
      audit_code: c.auditCode,
      audit_name: c.auditName,
      target_dependency_name: c.destinationDependencyName,
      rejection_reason: c.reviewComments,
    }),
  },
  // NOT-019 (#987): la dependencia destino terminó la formulación del hallazgo remitido; va a las dependencias de la auditoría
  remitido_terminado: {
    plantilla: 'SISIFO_PM_REMITIDO_TERMINADO',
    tipoNotificacion: 'plan_mejoramiento_remitido_terminado',
    audiencia: { dependencias: true, ejecutores: false, auditores: false },
    variables: (c) => ({
      finding_number: c.findingNumber,
      audit_code: c.auditCode,
      audit_name: c.auditName,
      dependency_name: c.destinationDependencyName,
    }),
  },
  // NOT-018 (propuesta fuera del catálogo)
  inicio_plan_modificado: {
    plantilla: 'SISIFO_PM_INICIO_PLAN_MODIFICADO',
    tipoNotificacion: 'plan_mejoramiento_inicio_modificado',
    audiencia: { dependencias: true, ejecutores: true, auditores: 'plan' },
    variables: (c) => ({ audit_code: c.auditCode, audit_name: c.auditName, old_date: c.oldDate, new_date: c.newDate }),
  },
  // NOT-003 (por acción)
  dependencia_apoyo: {
    plantilla: 'SISIFO_PM_DEPENDENCIA_APOYO',
    tipoNotificacion: 'plan_mejoramiento_dependencia_apoyo',
    audiencia: { dependencias: true, ejecutores: false, auditores: false },
    porAccion: true,
    variables: (c) => ({
      support_dependency_name: c.supportDependencyName,
      accion_code: c.accionCode,
      finding_number: c.findingNumber,
      audit_code: c.auditCode,
      audit_name: c.auditName,
    }),
  },
  // NOT-009 (por acción)
  cargue_bloqueado: {
    plantilla: 'SISIFO_PM_CARGUE_BLOQUEADO',
    tipoNotificacion: 'plan_mejoramiento_cargue_bloqueado',
    audiencia: { dependencias: 'accion', ejecutores: true, auditores: false },
    porAccion: true,
    variables: (c) => ({ accion_code: c.accionCode, auditor_name: c.auditorName, audit_code: c.auditCode, audit_name: c.auditName }),
  },
  // NOT-010 (por acción)
  cargue_habilitado: {
    plantilla: 'SISIFO_PM_CARGUE_HABILITADO',
    tipoNotificacion: 'plan_mejoramiento_cargue_habilitado',
    audiencia: { dependencias: 'accion', ejecutores: true, auditores: false },
    porAccion: true,
    variables: (c) => ({ accion_code: c.accionCode, auditor_name: c.auditorName, audit_code: c.auditCode, audit_name: c.auditName }),
  },
  // NOT-011 (por acción)
  calificacion_registrada: {
    plantilla: 'SISIFO_PM_CALIFICACION_REGISTRADA',
    tipoNotificacion: 'plan_mejoramiento_calificacion_registrada',
    audiencia: { dependencias: 'accion', ejecutores: true, auditores: false },
    porAccion: true,
    variables: (c) => ({ accion_code: c.accionCode, compliance_percentage: c.compliancePercentage, audit_code: c.auditCode, audit_name: c.auditName }),
  },
};

/** Valor de `referencia_tipo` de la bitácora; `referencia_id` es el id del plan. */
export const REFERENCIA_TIPO_PLAN_MEJORAMIENTO = 'PLAN MEJORAMIENTO';

/** Código de la auditoría que se muestra en los correos (el mismo «expediente» de Ver Plan). */
export function codigoAuditoria(auditoria: any): string {
  return auditoria?.consecutivo_OCI || String(auditoria?.consecutivo_no_auditoria ?? '');
}

/** Nombres de las dependencias auditadas, separados por coma. */
export function nombresDeDependencias(datosDependencias: ReadonlyArray<any> | null | undefined): string {
  return [...new Set((datosDependencias ?? []).map((d) => d?.dependencia_nombre).filter(Boolean))].join(', ');
}

/** Une listas de correos: descarta vacíos y los que no tienen `@`, y elimina duplicados sin distinguir mayúsculas. */
export function unirCorreos(...listas: Array<ReadonlyArray<string | null | undefined> | null | undefined>): string[] {
  const vistos = new Set<string>();
  const resultado: string[] = [];
  for (const lista of listas) {
    for (const bruto of lista ?? []) {
      const correo = (bruto ?? '').trim();
      const clave = correo.toLowerCase();
      if (!correo.includes('@') || vistos.has(clave)) continue;
      vistos.add(clave);
      resultado.push(correo);
    }
  }
  return resultado;
}

/** Correos de jefe, asistente y de la dependencia, desde `datos_dependencias` de la auditoría. */
export function correosDeDependencias(datosDependencias: ReadonlyArray<any> | null | undefined): string[] {
  return unirCorreos(
    (datosDependencias ?? []).flatMap((d) => [d?.jefe_correo, d?.asistente_correo, d?.correo_dependencia, d?.correo_complementario]),
  );
}

/** Fecha con la zona horaria de Bogotá, para que no dependa del equipo de quien envía. */
export function formatearFechaBogota(fecha: Date, largo = false): string {
  return fecha.toLocaleDateString('es-CO', {
    timeZone: 'America/Bogota',
    day: '2-digit',
    month: largo ? 'long' : '2-digit',
    year: 'numeric',
  });
}

/** Etiqueta del rol de quien ejecuta la acción, como aparece en el correo cuando no se conoce su nombre. */
export function etiquetaRolRemitente(rol: string | null | undefined): string {
  if (!rol) return 'Dependencia Auditada';
  if (rol === environment.ROL.AUDITOR) return 'Auditor (a)';
  if (rol === environment.ROL.JEFE_DEPENDENCIA || rol === environment.ROL.ASISTENTE_DEPENDENCIA) return 'Dependencia Auditada';
  return rolRemitentePorRol[rol] ?? 'Dependencia Auditada';
}

/** ¿Las dos fechas caen el mismo día calendario de Bogotá? */
export function mismoDiaBogota(a: Date, b: Date): boolean {
  if (Number.isNaN(a.getTime()) || Number.isNaN(b.getTime())) return false;
  return formatearFechaBogota(a) === formatearFechaBogota(b);
}

/** ¿Las dos listas tienen los mismos correos, sin importar el orden ni las mayúsculas? */
export function mismosCorreos(a: ReadonlyArray<string>, b: ReadonlyArray<string>): boolean {
  const normalizar = (lista: ReadonlyArray<string>) => unirCorreos(lista).map((c) => c.toLowerCase()).sort();
  const x = normalizar(a);
  const y = normalizar(b);
  return x.length === y.length && x.every((correo, i) => correo === y[i]);
}
