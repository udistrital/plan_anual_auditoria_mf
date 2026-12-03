import { expect, type APIRequestContext, type Page } from '@playwright/test';
import { environment } from '../../../src/environments/environment.development';
import { environment as entornoLocal } from '../../../src/environments/environment';
import { personaDe, tokenDe } from '../programacion/limpieza';
import { ApiCrud, sembrarPlanDelCiclo, type PlanSembrado } from './semilla-ciclo';

/**
 * Apoyo de los escenarios `@notificaciones` (#959 Fases 4 y 5): envío REAL de las notificaciones del plan de mejoramiento,
 * pero solo a un buzón de prueba. El MF que sirve el escenario debe estar construido con
 * `NOTIFICACIONES_HABILITADAS: true` y `NOTIFICACIONES_DESTINATARIOS_DE_PRUEBA: [<buzón>]`: con esa variable el servicio de
 * notificaciones reemplaza To, CC y CCO de todo envío, así que ningún tercero recibe nada.
 *
 * Seguridad (falla antes de escribir en el ambiente):
 * 1. `exigirBuzonDePrueba` descarga el bundle del MF y comprueba que trae el buzón como único destinatario de prueba.
 * 2. Cada correo capturado debe tener como único destinatario el buzón; si no, el escenario falla.
 */
/** Buzones de prueba configurados en el build del MF (`NOTIFICACIONES_DESTINATARIOS_DE_PRUEBA`): único destino de todo correo. */
export const BUZONES_DE_PRUEBA: string[] = (entornoLocal.NOTIFICACIONES_DESTINATARIOS_DE_PRUEBA as string[]).filter((c) => typeof c === 'string' && c.includes('@'));
const URL_MF = (process.env['E2E_MF_URL'] || 'http://localhost:4203').replace(/\/$/, '');
const ENDPOINT_CORREO = 'enviar_templated_email';

/** Avisos de consola del servicio de notificaciones (p. ej. «sin destinatarios: no se envía»); explican un correo que no salió. */
export const avisosDeNotificaciones: string[] = [];

export interface CorreoEnviado {
  plantilla: string;
  estado: number;
  para: string[];
  cc: string[];
  cco: string[];
  variables: Record<string, string>;
}

/** Falla si el MF servido no está construido con el buzón de prueba como único destino de las notificaciones. */
export async function exigirBuzonDePrueba(request: APIRequestContext): Promise<void> {
  const respuesta = await request.get(`${URL_MF}/main.js`);
  const codigo = respuesta.ok() ? await respuesta.text() : '';
  const construido =
    BUZONES_DE_PRUEBA.length > 0 &&
    codigo.includes('NOTIFICACIONES_DESTINATARIOS_DE_PRUEBA') &&
    BUZONES_DE_PRUEBA.every((b) => codigo.includes(b)) &&
    /NOTIFICACIONES_HABILITADAS\s*:\s*(true|!0)/.test(codigo);
  if (!construido) {
    throw new Error(
      `[e2e] No se corre: el MF en ${URL_MF} no está construido con NOTIFICACIONES_HABILITADAS en true y ` +
        `NOTIFICACIONES_DESTINATARIOS_DE_PRUEBA con ${JSON.stringify(BUZONES_DE_PRUEBA)}. Sin eso el escenario podría escribir en el ambiente ` +
        'y mandar correos a terceros. Ajusta temporalmente src/environments/environment.ts (no se commitea) y vuelve a servir el MF.',
    );
  }
}

/** Anota los correos que las páginas envían al servicio de notificaciones. */
export function vigilarCorreos(...paginas: Page[]): CorreoEnviado[] {
  const enviados: CorreoEnviado[] = [];
  avisosDeNotificaciones.length = 0;
  for (const pagina of paginas) {
    pagina.on('console', (m) => {
      if (m.text().includes('[Notificaciones')) avisosDeNotificaciones.push(`${m.type()}: ${m.text().slice(0, 300)}`);
    });
    pagina.on('response', async (respuesta) => {
      const peticion = respuesta.request();
      if (peticion.method() !== 'POST' || !peticion.url().includes(ENDPOINT_CORREO)) return;
      const cuerpo = peticion.postDataJSON();
      const destino = cuerpo?.Destinations?.[0];
      enviados.push({
        plantilla: cuerpo?.Template,
        estado: respuesta.status(),
        para: destino?.Destination?.ToAddresses ?? [],
        cc: destino?.Destination?.CcAddresses ?? [],
        cco: destino?.Destination?.BccAddresses ?? [],
        variables: destino?.ReplacementTemplateData ?? {},
      });
    });
  }
  return enviados;
}

/** Espera el correo de una plantilla y comprueba que salió bien y solo al buzón de prueba. */
export async function esperarCorreo(enviados: CorreoEnviado[], plantilla: string, timeout = 60_000): Promise<CorreoEnviado> {
  try {
    await expect.poll(() => enviados.some((c) => c.plantilla === plantilla), { timeout }).toBe(true);
  } catch (error) {
    throw new Error(`No salió el correo ${plantilla}. Avisos de notificaciones: ${avisosDeNotificaciones.join(' | ') || 'ninguno'}`, { cause: error });
  }
  const correo = enviados.find((c) => c.plantilla === plantilla)!;
  expect(correo.estado, 'el servicio de correo respondió bien').toBe(200);
  soloAlBuzon(enviados);
  return correo;
}

/** Ningún correo capturado tiene otro destinatario que el buzón de prueba. */
export function soloAlBuzon(enviados: CorreoEnviado[]): void {
  for (const c of enviados) {
    expect(c.para, `${c.plantilla}: Para`).toEqual(BUZONES_DE_PRUEBA);
    expect(c.cc, `${c.plantilla}: CC`).toEqual([]);
    expect(c.cco, `${c.plantilla}: CCO`).toEqual([]);
  }
}

export interface EscenarioSembrado {
  plan: PlanSembrado;
  api: ApiCrud;
  /** Persona (tercero) de la sesión que siembra. */
  asignadoPor: number;
  /** Persona del auditor de prueba (ya asignado a la auditoría y al plan). */
  auditorId: number;
  paginaAuditor: Page;
}

/** Siembra la auditoría y el plan «Sin plan» del ciclo, con el auditor de prueba; la limpieza queda registrada. */
export async function sembrarEscenario(d: {
  page: Page;
  request: APIRequestContext;
  comoRol: (rol: string) => Promise<Page>;
  limpieza: { registrar: (descripcion: string, accion: () => Promise<unknown>) => void };
}): Promise<EscenarioSembrado> {
  await exigirBuzonDePrueba(d.request);
  await d.page.goto('/');
  await expect.poll(() => personaDe(d.page), { message: 'la cuenta de prueba tiene persona_id', timeout: 60_000 }).toBeDefined();
  const asignadoPor = (await personaDe(d.page))!;
  const paginaAuditor = await d.comoRol('auditor');
  await paginaAuditor.goto('/');
  await expect.poll(() => personaDe(paginaAuditor), { timeout: 60_000 }).toBeDefined();
  const auditorId = (await personaDe(paginaAuditor))!;
  const plan = await sembrarPlanDelCiclo({ request: d.request, token: () => tokenDe(d.page), auditorId, asignadoPor, registrarLimpieza: d.limpieza.registrar });
  return { plan, api: new ApiCrud(d.request, () => tokenDe(d.page)), asignadoPor, auditorId, paginaAuditor };
}

/** Nombre completo de una persona (tercero), para elegirla por su nombre en un selector. */
export async function nombreDePersona(request: APIRequestContext, token: string, personaId: number): Promise<string> {
  const r = await request.get(`${environment.TERCEROS_SERVICE.replace(/\/$/, '')}/tercero/${personaId}`, { headers: { Authorization: `Bearer ${token}` } });
  if (!r.ok()) throw new Error(`[e2e] no se pudo leer el tercero ${personaId}: ${r.status()}`);
  const nombre = (await r.json())?.NombreCompleto;
  if (!nombre) throw new Error(`[e2e] el tercero ${personaId} no tiene nombre`);
  return String(nombre);
}

/**
 * Para los escenarios `@simulado`: responde en la página el POST del correo y devuelve los cuerpos capturados. Así no sale ningún
 * correo y se puede leer lo que el MF habría enviado, con las notificaciones activadas o no.
 */
export async function capturarCorreosSimulados(page: Page): Promise<any[]> {
  const cuerpos: any[] = [];
  await page.route(new RegExp(`/${ENDPOINT_CORREO}`), async (route) => {
    if (route.request().method() !== 'POST') return route.fallback();
    cuerpos.push(route.request().postDataJSON());
    await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ Success: true, Status: 200, Message: 'simulado', Data: {} }) });
  });
  // Tras un envío exitoso el servicio guarda la bitácora `notificacion`: también se responde en la página (no se escribe nada)
  await page.route(/\/notificacion(\?|$)/, async (route) => {
    if (route.request().method() !== 'POST') return route.fallback();
    await route.fulfill({ status: 201, contentType: 'application/json', body: JSON.stringify({ Success: true, Status: 201, Message: 'simulado', Data: { _id: 'simulado' } }) });
  });
  return cuerpos;
}

/** Destinatarios que debe traer un correo: los de prueba del build si los hay (reemplazan a todos); si no, los reales indicados. */
export function destinatariosEsperados(reales: string[]): string[] {
  const prueba = (entornoLocal.NOTIFICACIONES_DESTINATARIOS_DE_PRUEBA as string[]).filter((c) => typeof c === 'string' && c.includes('@'));
  return prueba.length ? prueba : reales;
}
