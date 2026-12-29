/**
 * Apoyo de los escenarios de la remisión de hallazgos entre dependencias (#987): dependencia de una cuenta, nombre de una
 * dependencia, remitidos del plan según el MID y limpieza de las remisiones.
 *
 * El MID se consulta en la URL del `environment.ts` local (el MF de la corrida), porque las rutas de #987 solo existen en el
 * MID de la rama; Oikos, en el gateway de pruebas.
 */
import { expect, test, type APIRequestContext, type Locator, type Page, type TestInfo } from '@playwright/test';
import { resolverAlertas } from '../../pages/alertas';
import { environment } from '../../../src/environments/environment.development';
import { environment as entornoLocal } from '../../../src/environments/environment';
import { personaDe, tokenDe } from '../programacion/limpieza';
import type { ApiCrud, PlanSembrado } from './semilla-ciclo';
import type { FormularPlanPage } from '../../pages/formular-plan.page';

const MID = entornoLocal.PLAN_ANUAL_AUDITORIA_MID.replace(/\/$/, '');
const OIKOS = environment.OIKOS_SERVICE.replace(/\/$/, '');

/** Plantillas de los correos de la remisión. */
export const PLANTILLA_REMITIDO = 'SISIFO_PM_HALLAZGO_REMITIDO';
export const PLANTILLA_REMITIDO_TERMINADO = 'SISIFO_PM_REMITIDO_TERMINADO';
export const PLANTILLA_REMISION_RECHAZADA = 'SISIFO_PM_REMISION_RECHAZADA';

/** Remitido de un plan, como lo lista `GET hallazgo-remision/formulacion`. */
export interface Remitido {
  hallazgo_id: string;
  dependencia_responsable_id: number[];
  dependencia_origen_id: number;
  acciones: number;
  formulacion_terminada: boolean;
  estado_remision?: 'pendiente' | 'aceptada' | 'rechazada' | null;
}

async function getMid(request: APIRequestContext, pagina: Page, ruta: string): Promise<any> {
  const r = await request.get(`${MID}/${ruta}`, { headers: { Authorization: `Bearer ${await tokenDe(pagina)}` } });
  if (!r.ok()) throw new Error(`[e2e] GET ${ruta} del MID respondió ${r.status()}: ${(await r.text()).slice(0, 200)}`);
  return (await r.json())?.Data;
}

/** Dependencia de la cuenta con sesión en la página, según el alcance del auditado en ese plan (cargo del rol). */
export async function dependenciaDeCuenta(request: APIRequestContext, pagina: Page, planId: string, cargoId: number): Promise<number> {
  await expect.poll(() => personaDe(pagina), { message: 'la cuenta de prueba tiene persona_id', timeout: 60_000 }).toBeDefined();
  const persona = (await personaDe(pagina))!;
  const alcance = await getMid(request, pagina, `plan-mejoramiento/alcance/auditado/${planId}/${persona}/${cargoId}`);
  const id = Number(alcance?.dependencia_ids?.[0]);
  if (!id) throw new Error(`[e2e] la cuenta (persona ${persona}) no tiene dependencia con el cargo ${cargoId}`);
  return id;
}

/** Nombre de una dependencia en Oikos (como lo muestra el selector de la remisión). */
export async function nombreDependencia(request: APIRequestContext, pagina: Page, id: number): Promise<string> {
  const r = await request.get(`${OIKOS}/dependencia/${id}`, { headers: { Authorization: `Bearer ${await tokenDe(pagina)}` } });
  if (!r.ok()) throw new Error(`[e2e] Oikos no devolvió la dependencia ${id}: ${r.status()}`);
  const nombre = (await r.json())?.Nombre;
  if (!nombre) throw new Error(`[e2e] la dependencia ${id} no tiene nombre en Oikos`);
  return String(nombre);
}

/** Remitidos del plan según el MID. */
export async function remitidosDelPlan(request: APIRequestContext, pagina: Page, planId: string): Promise<Remitido[]> {
  return (await getMid(request, pagina, `hallazgo-remision/formulacion?plan_mejoramiento_id=${planId}`)) ?? [];
}

/**
 * Remite un hallazgo desde la pantalla Registrar plan de esa página: elige la dependencia destino por su nombre, escribe la
 * justificación y confirma. Devuelve las opciones que ofrecía el selector (para comprobar qué dependencias excluye).
 */
export async function remitir(pagina: Page, fila: Locator, destino: string | ((opciones: string[]) => string), observacion: string,
  elegirOpcion: (fila: Locator, opcion: RegExp) => Promise<void>): Promise<{ opciones: string[]; elegida: string }> {
  await elegirOpcion(fila, /Remitir Hallazgo/);
  const modal = pagina.locator('mat-dialog-container').filter({ has: pagina.locator('app-modal-remitir-hallazgo') });
  await modal.getByRole('combobox', { name: /Dependencia destino/ }).click();
  const opcionesLoc = pagina.getByRole('option');
  await expect(opcionesLoc.first()).toBeVisible({ timeout: 30_000 });
  const opciones = (await opcionesLoc.allInnerTexts()).map((t) => t.trim()).filter(Boolean);
  const elegida = typeof destino === 'string' ? destino : destino(opciones);
  await pagina.getByRole('option', { name: elegida, exact: true }).click();
  await modal.getByPlaceholder('Observaciones').fill(observacion);
  await test.info().attach('modal Remitir Hallazgo diligenciado', { body: await pagina.screenshot(), contentType: 'image/png' });
  await modal.getByRole('button', { name: /Confirmar remisión/ }).click();
  await resolverAlertas(pagina);
  await expect(modal).toBeHidden();
  return { opciones, elegida };
}

/** Abre «Revisar remisión» del hallazgo y devuelve el modal, ya con la remisión cargada (#987). */
export async function abrirRevisionRemision(pagina: Page, fila: Locator,
  elegirOpcion: (fila: Locator, opcion: RegExp) => Promise<void>): Promise<Locator> {
  await elegirOpcion(fila, /Revisar remisión/);
  const modal = pagina.locator('mat-dialog-container').filter({ has: pagina.locator('app-modal-responder-remision') });
  await expect(modal).toBeVisible();
  await expect(modal).toContainText('Remitido desde', { timeout: 60_000 });
  return modal;
}

/**
 * La dependencia destino acepta (sin observación o con ella) o rechaza (con motivo) la remisión desde el modal y confirma.
 * Espera a que el modal se cierre.
 */
export async function responderRemision(pagina: Page, modal: Locator, o: { aceptar: boolean; observacion?: string }) {
  if (o.observacion !== undefined) {
    await modal.getByPlaceholder('Motivo del rechazo u observación de la aceptación').fill(o.observacion);
  }
  await modal.getByRole('button', { name: o.aceptar ? /Aceptar remisión/ : /Rechazar remisión/ }).click();
  await resolverAlertas(pagina);
  await expect(modal).toBeHidden();
}

/** Atajo: abre «Revisar remisión» y la acepta. */
export async function aceptarRemision(pagina: Page, fila: Locator,
  elegirOpcion: (fila: Locator, opcion: RegExp) => Promise<void>) {
  await responderRemision(pagina, await abrirRevisionRemision(pagina, fila, elegirOpcion), { aceptar: true });
}

/** Registro de un envío en la bitácora `notificacion`: guarda los destinatarios reales (antes del buzón de prueba). */
export interface RegistroCorreo {
  plantilla: string;
  estado: string;
  para: string[];
}

/** Anota los registros de la bitácora que guardan las páginas tras cada envío. */
export function vigilarRegistros(...paginas: Page[]): RegistroCorreo[] {
  const registros: RegistroCorreo[] = [];
  for (const pagina of paginas) {
    pagina.on('request', (peticion) => {
      if (peticion.method() !== 'POST' || !/\/notificacion(\?|$)/.test(peticion.url())) return;
      const cuerpo = peticion.postDataJSON();
      registros.push({ plantilla: cuerpo?.plantilla, estado: cuerpo?.metadato?.estado_envio, para: cuerpo?.metadato?.destinatarios_to ?? [] });
    });
  }
  return registros;
}

/** Espera el registro «enviado» de una plantilla (el n-ésimo, si sale varias veces). */
export async function esperarRegistro(registros: RegistroCorreo[], plantilla: string, n = 1): Promise<RegistroCorreo> {
  await expect.poll(() => registros.filter((r) => r.plantilla === plantilla).length, {
    timeout: 60_000, message: `el envío ${n} de ${plantilla} queda en la bitácora`,
  }).toBeGreaterThanOrEqual(n);
  const registro = registros.filter((r) => r.plantilla === plantilla)[n - 1];
  expect(registro.estado, `${plantilla} se registra como enviado`).toBe('enviado');
  return registro;
}

/** Correos de jefes y asistentes de las dependencias de la auditoría, como los arma el servicio de notificaciones. */
export async function correosDeLaAuditoria(request: APIRequestContext, pagina: Page, auditoriaId: string): Promise<string[]> {
  const auditoria = await getMid(request, pagina, `auditoria/${auditoriaId}`);
  const correos = (auditoria?.datos_dependencias ?? []).flatMap((d: any) =>
    [d?.jefe_correo, d?.asistente_correo, d?.correo_dependencia, d?.correo_complementario]);
  return [...new Set(correos.filter((c: unknown) => typeof c === 'string' && c.includes('@')).map((c: string) => c.trim().toLowerCase()))] as string[];
}

/** Registra el borrado lógico de las remisiones de los hallazgos sembrados (antes que el de los hallazgos). */
export function limpiarRemisiones(api: ApiCrud, plan: PlanSembrado, limpieza: { registrar: (d: string, f: () => Promise<unknown>) => void }) {
  limpieza.registrar(`remisiones de los hallazgos de ${plan.marcador}`, async () => {
    let borradas = 0;
    for (const h of plan.hallazgos) {
      for (const r of await api.listar(`hallazgo-remision?query=hallazgo_id:${h._id},activo:true&limit=0`)) {
        await api.borrar('hallazgo-remision', r._id);
        borradas++;
      }
    }
    return `${borradas} remisiones`;
  });
}

// ── Escenarios @simulado ─────────────────────────────────────────────────────────────────────────

/** Hallazgos del plan que pinta la tabla, remitidos del plan y alcance del auditado (respuestas GET del CRUD y del MID). */
export const GET_HALLAZGOS_PLAN = /\/hallazgo\?query=informe_id/;
export const GET_REMITIDOS = /\/hallazgo-remision\/formulacion\?/;
export const GET_ALCANCE = /\/plan-mejoramiento\/alcance\/auditado\//;

/** Dependencia destino de los simulados (E2E_DEPENDENCIA_DESTINO): la del asistente de prueba. */
export const DEPENDENCIA_DESTINO = Number(process.env['E2E_DEPENDENCIA_DESTINO'] || 165);

/** Primer hallazgo que pinta la tabla del plan de esa auditoría (mismo filtro y orden que la tabla). */
export async function primerHallazgo(api: ApiCrud, auditoriaId: string): Promise<{ _id: string; titulo: string }> {
  const [h] = await api.listar(`hallazgo?query=auditoria_id:${auditoriaId},activo:true,rechazado__not:true&sortby=_id&order=asc&limit=1`);
  if (!h?._id) throw new Error(`[e2e] la auditoría ${auditoriaId} no tiene hallazgos (fije E2E_AUDITORIA_FORMULACION)`);
  return h;
}

/** El hallazgo queda a cargo de esas dependencias (como lo deja la remisión). */
export const conResponsables = (hallazgoId: string, dependencias: number[]) => (data: any) =>
  Array.isArray(data) ? data.map((h) => (h._id === hallazgoId ? { ...h, dependencia_responsable_id: dependencias } : h)) : data;

/** Remitido del plan como lo devuelve el MID. */
export const remitido = (hallazgoId: string, o: { terminado: boolean; acciones: number; destino?: number; origen?: number }) => ({
  hallazgo_id: hallazgoId,
  no_hallazgo: 1,
  dependencia_responsable_id: [o.destino ?? DEPENDENCIA_DESTINO],
  dependencia_origen_id: o.origen ?? 0,
  acciones: o.acciones,
  formulacion_terminada: o.terminado,
  fecha_formulacion_terminada: o.terminado ? new Date().toISOString() : null,
  formulacion_terminada_por: null,
});

/**
 * Captura de evidencia para el reporte y la documentación de la issue: espera a que el root quite su cargador
 * (`div.backdrop`) y a que terminen las animaciones (alertas que aparecen), vuelve las tablas al inicio de su scroll
 * horizontal y toma la pantalla con una ventana de 1920×1300, para que la matriz quepa a lo ancho y la barra inferior fija
 * no tape las filas. Al terminar deja la ventana como estaba.
 */
export async function evidencia(page: Page, testInfo: TestInfo, nombre: string) {
  await expect(page.locator('div.backdrop')).toHaveCount(0, { timeout: 60_000 });
  const ventana = page.viewportSize();
  await page.setViewportSize({ width: 1920, height: 1300 });
  try {
    await page.evaluate(() => document.querySelectorAll('*').forEach((e) => { if (e.scrollLeft > 0) e.scrollLeft = 0; }));
    // las animaciones infinitas (spinners) no cuentan; si algo no termina en 5 s se captura igual
    await page.waitForFunction(() => document.getAnimations().every(
      (a) => a.playState !== 'running' || a.effect?.getTiming().iterations === Infinity), null, { timeout: 5_000 }).catch(() => undefined);
    await testInfo.attach(nombre, { body: await page.screenshot(), contentType: 'image/png' });
  } finally {
    if (ventana) await page.setViewportSize(ventana);
  }
}

/**
 * Panel de firma (#979) con remitidos sin formulación terminada (#987): el aviso nombra la dependencia y
 * «Confirmar acciones» queda deshabilitado en todas las filas de la persona. Si su dependencia aún no lidera acciones,
 * el panel no le ofrece confirmar y el bloqueo es solo el aviso; `conBoton` exige que el botón esté.
 */
export async function confirmacionBloqueada(plan: FormularPlanPage, nombreDependencia: string, conBoton = false) {
  await expect(plan.panel.avisoRemitidos).toContainText(nombreDependencia, { timeout: 60_000 });
  if (conBoton) await expect(plan.panel.botonConfirmar.first()).toBeVisible();
  for (const boton of await plan.panel.botonConfirmar.all()) await expect(boton).toBeDisabled();
}

/**
 * Sin remitidos pendientes, la dependencia de la persona confirma sus acciones en el panel de firma (#979).
 * No se llega a generar ni firmar el documento: faltan las confirmaciones de las demás dependencias.
 */
export async function confirmarSinBloqueo(pagina: Page, plan: FormularPlanPage) {
  await expect(plan.panel.avisoRemitidos).toHaveCount(0, { timeout: 60_000 });
  const boton = plan.panel.botonConfirmar.first();
  await expect(boton).toBeEnabled();
  const confirmacion = pagina.waitForResponse((r) => /\/plan-mejoramiento\/confirmaciones\/[0-9a-f]{24}/.test(r.url()) && r.request().method() === 'POST');
  await boton.click();
  await resolverAlertas(pagina);
  expect((await confirmacion).status(), 'el MID registra la confirmación').toBeLessThan(300);
  await expect(plan.panel.botonQuitarConfirmacion.first()).toBeVisible({ timeout: 60_000 });
}
