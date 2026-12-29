/**
 * Datos de los escenarios de formulación del plan (ver specs/formulacion-dependencias-hallazgos.plan.md, #947).
 * En pruebas (06/11/2026) la cuenta del jefe de dependencia no tiene planes en Creando con hallazgos, así que se
 * usa un plan existente con hallazgos y acciones y se simula (simularGet) que está en Creando para ver la tabla
 * en modo edición. Las escrituras siguen bloqueadas (@lectura): nada se guarda.
 */
import type { Page } from '@playwright/test';

/** Auditoría cuyo plan se abre en Registrar plan (E2E_AUDITORIA_FORMULACION); en pruebas: plan 2026 con 8 hallazgos. */
export const AUDITORIA_FORMULACION = process.env['E2E_AUDITORIA_FORMULACION'] || '69e2590193bc8b882dc8269e';

/** AUDITORIA_ESTADO.PLAN_MEJORAMIENTO.CREANDO_PLAN_MEJORAMIENTO del environment de pruebas (E2E_ESTADO_CREANDO). */
export const ESTADO_CREANDO = Number(process.env['E2E_ESTADO_CREANDO'] || 7082);

/** GET del plan de la auditoría (no el de plan-mejoramiento-auditor ni el de formulación). */
export const GET_PLAN = /\/plan-mejoramiento\?query=auditoria_id(:|%3A)/;

/** ¿Es el GET de las acciones que carga la tabla (por hallazgos de la página, no el resumen con fields)? */
export const esGetAccionesTabla = (url: string) => {
  const u = decodeURIComponent(url);
  return /\/accion-mejora\?query=plan_mejoramiento_id:/.test(u) && u.includes('hallazgo_id__in') && !u.includes('fields=');
};

/** ¿Es el GET de los hallazgos de la página de la tabla? */
export const esGetHallazgosTabla = (url: string) => {
  const u = decodeURIComponent(url);
  return /\/hallazgo\?query=informe_id:/.test(u) && !u.includes('fields=');
};

/** ¿Es el GET de los responsables de las acciones que carga la tabla? */
export const esGetResponsablesTabla = (url: string) =>
  /\/responsable-accion\?query=accion_mejora_id__in:/.test(decodeURIComponent(url));

/**
 * Simula que la auditoría (GET MID auditoria/:id, cuyo Data es un objeto) tiene estas dependencias.
 * `simularGet` del core solo reescribe Data de tipo lista, por eso se usa page.route aquí. @simulado.
 */
export async function simularDependenciasAuditoria(page: Page, auditoriaId: string, dependencias: number[]) {
  await page.route(new RegExp(`/auditoria/${auditoriaId}(\\?|$)`), async (route) => {
    if (route.request().method() !== 'GET') return route.fallback();
    const respuesta = await route.fetch();
    // Si el gateway responde algo que no es JSON (p. ej. un error XML de WSO2), se entrega tal cual
    const cuerpo = await respuesta.json().catch(() => null);
    if (!cuerpo) return route.fulfill({ response: respuesta });
    if (cuerpo.Data && !Array.isArray(cuerpo.Data)) cuerpo.Data = { ...cuerpo.Data, dependencia_id: dependencias };
    await route.fulfill({ response: respuesta, json: cuerpo });
  });
}

/** Id de fuente que se asigna al plan simulado cuando no trae una (E2E_FUENTE_SIMULADA). */
const FUENTE_SIMULADA = Number(process.env['E2E_FUENTE_SIMULADA'] || 1);

/**
 * Marca el plan como en Creando para que Registrar plan quede en modo edición. Si el plan no trae fuente se le asigna
 * una: sin ella la aplicación guarda «Auditoría Interna» por defecto (#959) y dispara un PUT que el seguro @lectura aborta.
 */
export const planEnCreando = (data: any) =>
  Array.isArray(data)
    ? data.map((plan) => ({ ...plan, estado_id: ESTADO_CREANDO, fuente: plan.fuente ?? FUENTE_SIMULADA }))
    : data;

/** AUDITORIA_ESTADO.PLAN_MEJORAMIENTO.APROBADO_PLAN_MEJORAMIENTO del environment de pruebas (E2E_ESTADO_APROBADO). */
const ESTADO_APROBADO = Number(process.env['E2E_ESTADO_APROBADO'] || 7084);

/** Marca el plan como aprobado (ya no se puede modificar su fecha de inicio). */
export const planAprobado = (data: any) =>
  Array.isArray(data) ? data.map((plan) => ({ ...plan, estado_id: ESTADO_APROBADO })) : data;

/** Plan en Creando sin fuente guardada: la aplicación debe preseleccionar «Auditoría Interna» (#959). */
export const planSinFuente = (data: any) =>
  Array.isArray(data) ? data.map((plan) => ({ ...plan, estado_id: ESTADO_CREANDO, fuente: null })) : data;

/** Plan en Creando con la fuente indicada: la aplicación no debe sobrescribirla (#959). */
export const planConFuente = (fuente: number) => (data: any) =>
  Array.isArray(data) ? data.map((plan) => ({ ...plan, estado_id: ESTADO_CREANDO, fuente })) : data;

/** Consulta del catálogo de fuentes del plan (parametro?query=TipoParametroId:…). */
export const GET_FUENTES = /\/parametro\?query=TipoParametroId/;

/** PUT que guarda la fuente del plan (la única «escritura» que se espera al preseleccionar la fuente por defecto). */
export const PUT_PLAN = /^PUT .*\/plan-mejoramiento\/[0-9a-f]{24}$/;

/** Escrituras bloqueadas sin el PUT de la fuente por defecto, para escenarios que no simulan el plan. */
export const sinPutDeFuente = (bloqueadas: string[]) => bloqueadas.filter((e) => !PUT_PLAN.test(e));

/** Inicio (apertura) simulado del plan: 01/12/2026, a mediodía UTC para que sea el mismo día en cualquier zona horaria. */
export const INICIO_PLAN_SIMULADO = '2026-12-01T17:00:00.000Z';

/**
 * Simula el inicio del plan en `GET plan-mejoramiento/{id}` (el que consulta el modal de la acción al abrirse).
 * `simularGet` no sirve porque esa respuesta trae un objeto y no una lista. @simulado.
 */
export async function simularInicioPlan(page: Page, apertura: string = INICIO_PLAN_SIMULADO) {
  await page.route(/\/plan-mejoramiento\/[0-9a-f]{24}(\?|$)/, async (route) => {
    if (route.request().method() !== 'GET') return route.fallback();
    const respuesta = await route.fetch();
    const cuerpo = await respuesta.json().catch(() => null);
    if (!cuerpo?.Data || Array.isArray(cuerpo.Data)) return route.fulfill({ response: respuesta });
    await route.fulfill({ response: respuesta, json: { ...cuerpo, Data: { ...cuerpo.Data, fecha_apertura: apertura } } });
  });
}

/** Resumen del panel de confirmación y firma (#979), tal como lo devuelve `GET plan-mejoramiento/firmas/:id` del MID. */
export type ResumenFirmaSimulado = Record<string, any> & { dependencias?: Record<string, any>[] };

/**
 * Simula el resumen del panel de firma a partir de la respuesta real del MID: en formulación, sin turno ni documento,
 * con todas las dependencias como requeridas y sin confirmar (así la del usuario puede confirmar). `cambios` ajusta el
 * resultado (tipo, pendientes_generar, …). La respuesta viene con o sin la envoltura `Data`: se respetan ambas. @simulado.
 */
export async function simularResumenFirma(page: Page, cambios: (r: ResumenFirmaSimulado) => ResumenFirmaSimulado = (r) => r) {
  await page.route(/\/plan-mejoramiento\/firmas\/[0-9a-f]{24}(\?|$)/, async (route) => {
    if (route.request().method() !== 'GET') return route.fallback();
    const respuesta = await route.fetch();
    const cuerpo = await respuesta.json().catch(() => null);
    const envuelto = !!cuerpo?.Data && !Array.isArray(cuerpo.Data);
    const real: ResumenFirmaSimulado = (envuelto ? cuerpo.Data : cuerpo) ?? {};
    const base: ResumenFirmaSimulado = {
      ...real,
      estado_id: ESTADO_CREANDO,
      turno: null,
      documento: null,
      pendientes_generar: [],
      dependencias: (real.dependencias ?? []).map((d) => ({ ...d, requerida: true, confirmacion: null, firma: null })),
    };
    const resumen = cambios(base);
    await route.fulfill({ response: respuesta, json: envuelto ? { ...cuerpo, Data: resumen } : resumen });
  });
}
