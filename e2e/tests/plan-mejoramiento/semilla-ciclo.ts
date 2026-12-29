/**
 * Semilla del ciclo @escritura del plan de mejoramiento (ver specs/ciclo-plan-mejoramiento.plan.md).
 *
 * El ciclo cambia estados reales (aprobar numera las acciones y no se deshace), así que NO reutiliza una auditoría
 * fija: cada corrida crea la suya en la vigencia dedicada de E2E (2010), con el marcador `E2E-AAAAMMDD-HHmm`, y al
 * final la borra de forma lógica (DELETE = activo:false) junto con todo lo que cuelga de ella.
 *
 * Deja lo mismo que deja el flujo real al aprobar el informe final: auditoría con informe aprobado y hallazgos,
 * y el plan en «Sin plan» con sus fechas (payload de `crearCascaronPlanMejoramiento`, módulo de Ejecución).
 * La dependencia es la de la auditoría de E2E_AUDITORIA_FORMULACION, que es la que ve el jefe de dependencia de prueba.
 */
import { type APIRequestContext } from '@playwright/test';
import { environment } from '../../../src/environments/environment.development';
import { VIGENCIA_E2E } from '../programacion/datos';
import { ApiProgramacion, marcadorE2E } from '../programacion/limpieza';
import { AUDITORIA_FORMULACION } from './formulacion';

const CRUD = environment.PLAN_ANUAL_AUDITORIA_SERVICE.replace(/\/$/, '');
const { PLANEACION, EJECUCION, PLAN_MEJORAMIENTO } = environment.AUDITORIA_ESTADO;
const { AUDITORIA_FASE } = environment;

export interface PlanSembrado {
  marcador: string;
  consecutivo: string;
  titulo: string;
  auditoriaId: string;
  informeId: string;
  planId: string;
  hallazgos: { _id: string; titulo: string }[];
  /** Persona (tercero) del auditor asignado al plan. */
  auditorId: number;
  /** Dependencia auditada (la líder de las acciones). */
  dependenciaId: number;
  /** Inicio del plan (ISO). */
  apertura: string;
}

export interface DatosSemilla {
  request: APIRequestContext;
  /** Token vigente de cualquier rol (se vuelve a leer en cada llamada). */
  token: () => Promise<string>;
  /** Persona del auditor de prueba (queda asignado a la auditoría y al plan). */
  auditorId: number;
  /** Persona que asigna (la de la sesión que siembra). */
  asignadoPor: number;
  registrarLimpieza: (descripcion: string, accion: () => Promise<unknown>) => void;
}

/** Cliente mínimo del CRUD con el token de la página: GET/POST/PUT/DELETE y borrado lógico. */
export class ApiCrud {
  private ultimoToken = '';

  constructor(
    private readonly request: APIRequestContext,
    private readonly token: () => Promise<string>,
  ) {}

  private async autorizacion() {
    try {
      this.ultimoToken = await this.token();
    } catch (error) {
      if (!this.ultimoToken) throw error;
    }
    return `Bearer ${this.ultimoToken}`;
  }

  async llamar(metodo: 'GET' | 'POST' | 'PUT' | 'DELETE', ruta: string, body?: object) {
    const r = await this.request.fetch(`${CRUD}/${ruta}`, { method: metodo, headers: { Authorization: await this.autorizacion() }, data: body });
    if (!r.ok()) throw new Error(`${metodo} ${ruta.split('?')[0]} → ${r.status()}: ${(await r.text()).slice(0, 200)}`);
    return (await r.json())?.Data;
  }

  listar = async (ruta: string): Promise<any[]> => (await this.llamar('GET', ruta)) ?? [];
  crear = (coleccion: string, body: object) => this.llamar('POST', coleccion, body);
  borrar = (coleccion: string, id: string) => this.llamar('DELETE', `${coleccion}/${id}`);
}

/**
 * Borra de forma lógica todo lo que el ciclo dejó colgando del plan: responsables y estados de cada acción, las
 * acciones, el historial de estados del plan, su asignación de auditores y la bitácora de sus notificaciones. Devuelve cuántos registros borró.
 */
export async function borrarLoDelPlan(api: ApiCrud, planId: string): Promise<number> {
  let borrados = 0;
  const quitar = async (coleccion: string, id: string) => {
    await api.borrar(coleccion, id);
    borrados++;
  };
  for (const accion of await api.listar(`accion-mejora?query=plan_mejoramiento_id:${planId},activo:true&limit=0`)) {
    for (const r of await api.listar(`responsable-accion?query=accion_mejora_id:${accion._id},activo:true&limit=0`)) await quitar('responsable-accion', r._id);
    for (const e of await api.listar(`accion-mejora-estado?query=accion_mejora_id:${accion._id},activo:true&limit=0`)) await quitar('accion-mejora-estado', e._id);
    await quitar('accion-mejora', accion._id);
  }
  for (const e of await api.listar(`plan-mejoramiento-estado?query=plan_mejoramiento_id:${planId},activo:true&limit=0`)) await quitar('plan-mejoramiento-estado', e._id);
  for (const a of await api.listar(`plan-mejoramiento-auditor?query=plan_mejoramiento_id:${planId},activo:true&limit=0`)) await quitar('plan-mejoramiento-auditor', a._id);
  // Bitácora de las notificaciones del plan (#959): solo existe si el MF las envió durante el escenario
  for (const n of await api.listar(`notificacion?query=referencia_id:${planId},activo:true&limit=0`)) await quitar('notificacion', n._id);
  return borrados;
}

/** Crea la auditoría del ciclo y su plan en «Sin plan»; registra su limpieza (corre aunque el escenario falle). */
export async function sembrarPlanDelCiclo(d: DatosSemilla): Promise<PlanSembrado> {
  const api = new ApiCrud(d.request, d.token);
  const vigenciaId = await new ApiProgramacion(d.request, d.token).idVigencia(VIGENCIA_E2E);
  const marcador = marcadorE2E();
  const titulo = `${marcador} Plan de mejoramiento`;

  // Dependencia (y proceso) de la auditoría que ve el jefe de dependencia de prueba
  const [referencia] = await api.listar(`auditoria?query=_id:${AUDITORIA_FORMULACION}&limit=1`);
  const padreRef = typeof referencia?.auditoria_padre_id === 'object' ? referencia.auditoria_padre_id : (await api.listar(`auditoria-padre?query=_id:${referencia?.auditoria_padre_id}&limit=1`))[0];
  if (!padreRef?.dependencia_id) throw new Error(`la auditoría de referencia (${AUDITORIA_FORMULACION}) no tiene dependencia: fije E2E_AUDITORIA_FORMULACION`);

  const padre = await api.crear('auditoria-padre', {
    titulo,
    tipo_evaluacion_id: environment.TIPO_EVALUACION.AUDITORIA_INTERNA_ID,
    vigencia_id: vigenciaId,
    dependencia_id: padreRef.dependencia_id,
    macroproceso_id: padreRef.macroproceso_id ?? [],
    proceso_id: padreRef.proceso_id ?? [],
    cantidad_auditorias: 1,
  });
  d.registrarLimpieza(`auditoría padre ${marcador}`, () => api.borrar('auditoria-padre', padre._id));

  const auditoria = await api.crear('auditoria', {
    auditoria_padre_id: padre._id,
    vigencia_id: vigenciaId,
    consecutivo_OCI: marcador,
    objetivo: `${marcador}: ciclo del plan de mejoramiento de las pruebas E2E, se borra al terminar.`,
    activo: true,
  });
  d.registrarLimpieza(`auditoría ${marcador}`, () => api.borrar('auditoria', auditoria._id));

  const asignacion = await api.crear('auditor', { auditoria_id: auditoria._id, auditor_id: d.auditorId, asignado: true, asignado_por_id: d.asignadoPor, auditor_lider: true, activo: true });
  d.registrarLimpieza(`auditor de ${marcador}`, () => api.borrar('auditor', asignacion._id));

  // Historial de la auditoría hasta el informe final aprobado, como lo deja el flujo real
  const estados = [PLANEACION.APROBADO_PROGRAMA_AUDITADO, EJECUCION.POR_EJECUTAR, EJECUCION.CREANDO_PREINFORME, EJECUCION.REVISION_PREINFORME_JEFE, EJECUCION.APROBADO_PREINFORME_JEFE, EJECUCION.APROBADO_PREINFORME_AUDITADO, EJECUCION.CREANDO_INFORME_FINAL, EJECUCION.REVISION_INFORME_FINAL_JEFE, EJECUCION.APROBADO_INFORME_FINAL_JEFE];
  for (const estado_id of estados) {
    const fase_id = estado_id < EJECUCION.POR_EJECUTAR ? AUDITORIA_FASE.PLANEACION : estado_id >= EJECUCION.CREANDO_INFORME_FINAL ? AUDITORIA_FASE.EJECUCION_FINAL : AUDITORIA_FASE.EJECUCION_PRELIMINAR;
    const e = await api.crear('auditoria-estado', { auditoria_id: auditoria._id, estado_id, fase_id, usuario_id: d.asignadoPor, usuario_rol: environment.ROL.AUDITOR_EXPERTO, observacion: 'Semilla E2E' });
    d.registrarLimpieza(`estado ${estado_id} de ${marcador}`, () => api.borrar('auditoria-estado', e._id));
  }

  const aprobacion = new Date();
  const informe = await api.crear('informe', { auditoria_id: auditoria._id, fecha_emision: aprobacion.toISOString(), fecha_aprobacion_informe: aprobacion.toISOString() });
  d.registrarLimpieza(`informe de ${marcador}`, () => api.borrar('informe', informe._id));

  const tema = await api.crear('tema', { informe_id: informe._id, titulo: `${marcador} tema` });
  d.registrarLimpieza(`tema de ${marcador}`, () => api.borrar('tema', tema._id));
  const subtema = (await api.crear('subtema', { tema_id: tema._id, titulo: `${marcador} subtema` }))?.subtema?.at(-1);

  const hallazgos: { _id: string; titulo: string }[] = [];
  for (const [i, descripcion] of ['Primer hallazgo del ciclo E2E', 'Segundo hallazgo del ciclo E2E'].entries()) {
    const h = await api.crear('hallazgo', {
      auditoria_id: auditoria._id,
      informe_id: informe._id,
      subtema_id: subtema?._id,
      criterio: 'Criterio de la semilla E2E',
      titulo: `${marcador} hallazgo ${i + 1}`,
      descripcion: `${descripcion}. Dato temporal de las pruebas E2E.`,
    });
    d.registrarLimpieza(`hallazgo ${i + 1} de ${marcador}`, () => api.borrar('hallazgo', h._id));
    hallazgos.push({ _id: h._id, titulo: h.titulo });
  }

  // El plan, como el cascarón que crea la aplicación al aprobar el informe final (apertura hoy, 7 días para formular)
  const limite = new Date(aprobacion.getTime() + 7 * 24 * 3600 * 1000);
  const plan = await api.crear('plan-mejoramiento', {
    auditoria_id: auditoria._id,
    vigencia_id: vigenciaId,
    tipo_evaluacion_id: environment.TIPO_EVALUACION.AUDITORIA_INTERNA_ID,
    fecha_apertura: aprobacion.toISOString(),
    fecha_limite: limite.toISOString(),
    estado_id: PLAN_MEJORAMIENTO.SIN_PLAN_MEJORAMIENTO,
    activo: true,
  });
  d.registrarLimpieza(`plan de ${marcador}`, () => api.borrar('plan-mejoramiento', plan._id));
  // Se registra al final para que corra PRIMERO: antes de borrar el plan se borra lo que cuelga de él
  d.registrarLimpieza(`acciones, estados y auditores del plan de ${marcador}`, async () => `${await borrarLoDelPlan(api, plan._id)} registros`);

  await api.crear('plan-mejoramiento-estado', {
    plan_mejoramiento_id: plan._id,
    usuario_id: d.asignadoPor,
    usuario_rol: environment.ROL.AUDITOR_EXPERTO,
    observacion: '',
    estado_id: PLAN_MEJORAMIENTO.SIN_PLAN_MEJORAMIENTO,
    fase_id: AUDITORIA_FASE.PLAN_MEJORAMIENTO,
    fecha_ejecucion_estado: aprobacion.toISOString(),
    activo: true,
  });
  await api.crear('plan-mejoramiento-auditor', { plan_mejoramiento_id: plan._id, auditor_id: d.auditorId, asignado: true, asignado_por_id: d.asignadoPor, auditor_lider: true, activo: true });

  return {
    marcador,
    consecutivo: marcador,
    titulo,
    auditoriaId: auditoria._id,
    informeId: informe._id,
    planId: plan._id,
    hallazgos,
    auditorId: d.auditorId,
    dependenciaId: [].concat(padreRef.dependencia_id)[0],
    apertura: aprobacion.toISOString(),
  };
}

/**
 * Pasa el plan a «En revisión del auditor» por el CRUD (historial `plan-mejoramiento-estado`, que también actualiza el
 * `estado_id` del plan). Desde #979 un plan de auditoría interna llega al auditor sólo con la última firma electrónica de
 * las dependencias sobre el PDF del plan, que no se puede automatizar ni limpiar del gestor documental; la confirmación y
 * la firma se cubren con los escenarios del panel de firma.
 */
export async function pasarARevision(api: ApiCrud, plan: PlanSembrado, usuarioId: number, estadoRevision: number): Promise<void> {
  await api.crear('plan-mejoramiento-estado', {
    plan_mejoramiento_id: plan.planId,
    usuario_id: usuarioId,
    usuario_rol: environment.ROL.JEFE_DEPENDENCIA,
    observacion: `${plan.marcador} Enviado a revisión del auditor (semilla e2e)`,
    estado_id: estadoRevision,
    fase_id: AUDITORIA_FASE.PLAN_MEJORAMIENTO,
    fecha_ejecucion_estado: new Date().toISOString(),
    activo: true,
  });
}

/**
 * Crea una acción de mejora por hallazgo, por el CRUD, como las dejaba el flujo antes de #959 F2 (con la dependencia
 * auditada como líder y el cargue habilitado). En el ambiente de pruebas el gateway aún no tiene registrados
 * `POST/PUT accion-mejora` del MID (405), que es por donde las crea la interfaz desde #959 F2. Se borran con el plan.
 */
export async function sembrarAcciones(api: ApiCrud, plan: PlanSembrado, creadoPor: number): Promise<{ _id: string }[]> {
  const fin = new Date(new Date(plan.apertura).getTime() + 60 * 24 * 3600 * 1000);
  const acciones: { _id: string }[] = [];
  for (const [i, h] of plan.hallazgos.entries()) {
    const accion = await api.crear('accion-mejora', {
      plan_mejoramiento_id: plan.planId,
      hallazgo_id: h._id,
      causa: `Causa ${i + 1} escrita por la dependencia (${plan.marcador})`,
      descripcion: `${plan.marcador} Acción del hallazgo ${i + 1}`,
      tipo_id: 1,
      nombre_indicador: 'Porcentaje de avance',
      formula_indicador: 'Actividades cumplidas / actividades programadas',
      meta: '100%',
      fecha_inicio: plan.apertura,
      fecha_fin: fin.toISOString(),
      estado_id: environment.ACCION_MEJORA_ESTADOS.PENDIENTE_REVISION,
      en_revision: true,
      creado_por_id: creadoPor,
      creado_por_rol: environment.ROL.JEFE_DEPENDENCIA,
      activo: true,
    });
    await api.crear('responsable-accion', { accion_mejora_id: accion._id, dependencia_id: plan.dependenciaId, dependencia_lider: true, activo: true });
    acciones.push(accion);
  }
  return acciones;
}
