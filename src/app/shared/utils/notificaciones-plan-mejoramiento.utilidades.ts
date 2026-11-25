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
  | 'aprobacion_plan'; // NOT-008

/** Quién recibe cada evento. */
export interface AudienciaNotificacion {
  /** Jefe(s), asistente(s) y correo de la(s) dependencia(s) auditada(s). */
  dependencias: boolean;
  /** Ejecutores asignados al plan por la dependencia. */
  ejecutores: boolean;
  /** `auditoria`: auditores asignados a la auditoría (aún no hay auditores del plan); `plan`: auditores del plan. */
  auditores: 'auditoria' | 'plan' | false;
}

/** Datos con los que se arman las variables de las plantillas; los textos ya vienen listos para mostrar. */
export interface ContextoPlantillaPlan {
  /** Código OCI de la auditoría (`consecutivo_OCI`). */
  auditCode: string;
  auditName: string;
  /** Provisional: el plan aún no tiene código propio, se usa el de la auditoría (pendiente del analista). */
  planCode: string;
  dependencyName: string;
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
      plan_code: c.planCode,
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
      plan_code: c.planCode,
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
      plan_code: c.planCode,
      audit_name: c.auditName,
      auditor_name: c.auditorName,
    }),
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
