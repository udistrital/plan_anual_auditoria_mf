// spec: e2e/specs/remision-hallazgos.plan.md
import { expect, test } from '../../core/fixtures';
import { environment } from '../../../src/environments/environment';
import { FormulacionPlanesPage } from '../../pages/formulacion-planes.page';
import { FormularPlanPage } from '../../pages/formular-plan.page';
import { resolverAlertas } from '../../pages/alertas';
import { esperarCorreo, sembrarEscenario, vigilarCorreos } from './correos';
import {
  PLANTILLA_REMITIDO,
  PLANTILLA_REMITIDO_TERMINADO,
  aceptarRemision,
  dependenciaDeCuenta,
  evidencia,
  limpiarRemisiones,
  nombreDependencia,
  remitidosDelPlan,
  remitir,
  vigilarRegistros,
} from './remision';

/**
 * Re-remisión de hallazgos (#987, decisión 16), con todo el stack local:
 * - Hallazgo 1, cadena A → D → E: la dependencia destino (D, asistente-dependencia) lo vuelve a remitir a una tercera (E).
 *   Cada salto queda en el histórico, D deja de verlo y A (la auditada) ve «Remitido a E» y no puede enviar el plan.
 * - Hallazgo 2, ida y vuelta A → D → A: D lo devuelve a la auditada, que lo formula y marca terminado sin NOT-019
 *   (quien termina es la misma dependencia que envía el plan).
 * Escribe en la vigencia 2010 y borra todo al final; los correos salen solo a los buzones de prueba.
 */
test(
  're-remisión: cadena A → D → E con trazabilidad y bloqueo, y vuelta D → A sin NOT-019',
  { tag: ['@plan-mejoramiento', '@jefe-dependencia', '@escritura', '@notificaciones'] },
  async ({ page, request, comoRol, limpieza }, testInfo) => {
    test.setTimeout(20 * 60_000);
    const { plan, api } = await sembrarEscenario({ page, request, comoRol, limpieza });
    limpiarRemisiones(api, plan, limpieza);
    const [h1, h2] = plan.hallazgos;

    const paginaD = await comoRol('asistente-dependencia');
    await paginaD.goto('/');
    const depD = await dependenciaDeCuenta(request, paginaD, plan.planId, environment.CARGO.ASISTENTE_DEPENDENCIA_ID);
    expect(depD, 'el asistente de prueba debe ser de otra dependencia que la auditada').not.toBe(plan.dependenciaId);
    const [nombreA, nombreD] = await Promise.all([nombreDependencia(request, page, plan.dependenciaId), nombreDependencia(request, page, depD)]);
    const enviados = vigilarCorreos(page, paginaD);
    const registros = vigilarRegistros(page, paginaD);
    const remitidoDe = async (id: string) => (await remitidosDelPlan(request, page, plan.planId)).find((r) => r.hallazgo_id === id);
    const alerta = (p: typeof page) => p.locator('.swal2-popup');

    const A = new FormularPlanPage(page);
    const D = new FormularPlanPage(paginaD);
    const elegirA = A.elegirOpcionHallazgo.bind(A);
    const elegirD = D.elegirOpcionHallazgo.bind(D);

    await test.step(`A remite los dos hallazgos a «${nombreD}»`, async () => {
      await A.abrir(plan.auditoriaId);
      for (const h of [h1, h2]) {
        await remitir(page, A.filaHallazgo(h.titulo), nombreD, `${plan.marcador} A→D`, elegirA);
        await expect.poll(async () => (await remitidoDe(h._id))?.dependencia_responsable_id, { timeout: 60_000 }).toEqual([depD]);
      }
      await esperarCorreo(enviados, PLANTILLA_REMITIDO);
    });

    await test.step('D acepta las dos remisiones (sin aceptar no puede volver a remitir)', async () => {
      await D.abrir(plan.auditoriaId);
      await expect(D.filasHallazgo).toHaveCount(2);
      expect(await D.opcionesMenuHallazgo(D.filaHallazgo(h1.titulo)), 'sin aceptar no se remite').not.toContain('Remitir Hallazgo');
      for (const h of [h1, h2]) {
        await aceptarRemision(paginaD, D.filaHallazgo(h.titulo), elegirD);
        await expect.poll(async () => (await remitidoDe(h._id))?.estado_remision, { timeout: 60_000 }).toBe('aceptada');
      }
    });

    // ── Hallazgo 1: D → E ──────────────────────────────────────────────────────────────────────
    let nombreE = '';
    await test.step('D vuelve a remitir el hallazgo 1 a una tercera dependencia (E); el selector excluye a D', async () => {
      await D.abrir(plan.auditoriaId);
      await expect(D.filasHallazgo).toHaveCount(2);
      const { opciones, elegida } = await remitir(paginaD, D.filaHallazgo(h1.titulo),
        (ops) => {
          const tercera = process.env['E2E_DEPENDENCIA_TERCERA'] || ops.find((o) => o !== nombreA && o !== nombreD);
          if (!tercera) throw new Error('[e2e] no hay una tercera dependencia en el selector');
          return tercera;
        }, `${plan.marcador} D→E`, elegirD);
      nombreE = elegida;
      expect(opciones, 'la dependencia responsable no se ofrece como destino').not.toContain(nombreD);
      expect(opciones, 'la dependencia auditada sí se ofrece (vuelta D → A)').toContain(nombreA);
      const r = await remitidoDe(h1._id);
      expect(r?.dependencia_responsable_id).toHaveLength(1);
      expect(r?.dependencia_responsable_id, 'el hallazgo queda a cargo de E').not.toEqual([depD]);
      expect(r?.dependencia_responsable_id).not.toEqual([plan.dependenciaId]);
      expect(r?.formulacion_terminada).toBe(false);
      expect(r?.estado_remision, 'el salto D → E queda pendiente de que E lo acepte').toBe('pendiente');
      await esperarCorreo(enviados, PLANTILLA_REMITIDO);
      // Ya había dos NOT-004 (los de A): se espera el del salto D → E, que sale sin esperar la respuesta
      await expect.poll(() => enviados.filter((c) => c.plantilla === PLANTILLA_REMITIDO).length,
        { message: 'NOT-004 por cada salto (2 de A, 1 de D)', timeout: 60_000 }).toBe(3);
    });

    await test.step('D deja de ver el hallazgo 1: en Registrar plan solo queda el hallazgo 2', async () => {
      await D.abrir(plan.auditoriaId);
      await expect(D.filasHallazgo).toHaveCount(1);
      await expect(D.filaHallazgo(h2.titulo)).toBeVisible();
      await evidencia(paginaD, testInfo, 'D: solo el hallazgo que sigue a su cargo');
    });

    await test.step('A: el histórico del hallazgo 1 muestra los dos saltos (A → D y D → E)', async () => {
      await A.abrir(plan.auditoriaId);
      await A.elegirOpcionHallazgo(A.filaHallazgo(h1.titulo), /Histórico de Remisiones/);
      const historico = page.locator('mat-dialog-container').last();
      await expect(historico).toContainText(`${plan.marcador} D→E`, { timeout: 60_000 });
      await expect(historico).toContainText(`${plan.marcador} A→D`);
      await expect(historico.getByText('Remitido por:')).toHaveCount(2);
      await expect(historico).toContainText(nombreD);
      await expect(historico).toContainText(nombreE);
      await evidencia(page, testInfo, 'A: histórico con la cadena A → D → E');
      await historico.getByRole('button', { name: /Regresar/ }).click();
      await expect(page.locator('mat-dialog-container')).toHaveCount(0);
    });

    await test.step('A ve «Remitido a E · Pendiente de aceptación», solo consulta el histórico y el envío se bloquea nombrando a E', async () => {
      const fila = A.filaHallazgo(h1.titulo);
      await expect(A.chipRemitido(fila)).toContainText(`Remitido a ${nombreE}`);
      await expect(A.chipRemitido(fila)).toContainText('Pendiente de aceptación');
      expect(await A.opcionesMenuHallazgo(fila)).toEqual(['Histórico de Remisiones']);
      await evidencia(page, testInfo, 'A: chip «Remitido a E» pendiente de aceptación');
      await A.botonEnviar.click();
      await expect(alerta(page)).toContainText('Hallazgos remitidos sin formulación terminada');
      await expect(alerta(page)).toContainText(nombreE);
      await evidencia(page, testInfo, 'A: envío bloqueado por el remitido a E');
      await page.locator('.swal2-confirm').click();
      await expect(alerta(page)).toBeHidden();
    });

    // ── Hallazgo 2: D → A y A lo formula ───────────────────────────────────────────────────────
    await test.step(`D devuelve el hallazgo 2 a «${nombreA}» y deja de verlo`, async () => {
      await D.abrir(plan.auditoriaId);
      await remitir(paginaD, D.filaHallazgo(h2.titulo), nombreA, `${plan.marcador} D→A`, elegirD);
      await expect.poll(async () => (await remitidoDe(h2._id))?.dependencia_responsable_id, { timeout: 60_000 }).toEqual([plan.dependenciaId]);
      const bandeja = new FormulacionPlanesPage(paginaD);
      await bandeja.abrirConVigencia('Registro de Planes de Mejoramiento', '2010');
      await bandeja.chipsAccesoRapido.filter({ hasText: 'Hallazgos remitidos' }).click();
      await expect(bandeja.filas.filter({ hasText: plan.marcador }), 'D ya no tiene remitidos en esa auditoría').toHaveCount(0, { timeout: 60_000 });
    });

    const putsFormulacion: { notificar?: boolean }[] = [];
    page.on('response', async (r) => {
      if (r.request().method() === 'PUT' && r.url().includes('hallazgo-remision/formulacion/')) putsFormulacion.push((await r.json().catch(() => null))?.Data ?? {});
    });
    await test.step('A: el hallazgo 2 vuelve a su cargo; acepta la vuelta, lo formula y marca terminado sin NOT-019', async () => {
      await A.abrir(plan.auditoriaId);
      const fila = A.filaHallazgo(h2.titulo);
      // La vuelta D → A también es una remisión: A la acepta antes de formular
      expect(await A.opcionesMenuHallazgo(fila)).toEqual(['Revisar remisión', 'Histórico de Remisiones']);
      await aceptarRemision(page, fila, elegirA);
      await expect.poll(async () => (await remitidoDe(h2._id))?.estado_remision, { timeout: 60_000 }).toBe('aceptada');
      expect(await A.opcionesMenuHallazgo(fila)).toEqual(expect.arrayContaining(['Agregar Acción', 'Remitir Hallazgo', 'Marcar formulación terminada']));
      const modal = await A.abrirAgregarAccion(fila);
      await modal.llenarObligatorios(`${plan.marcador} Causa de la auditada tras la vuelta.`, `${plan.marcador} Acción de la auditada tras la vuelta.`);
      await modal.botonGuardar.click();
      await resolverAlertas(page);
      await expect(modal.dialogo).toBeHidden();
      await expect.poll(async () => (await remitidoDe(h2._id))?.acciones, { timeout: 60_000 }).toBe(1);
      await A.elegirOpcionHallazgo(fila, /Marcar formulación terminada/);
      await resolverAlertas(page);
      await expect.poll(async () => (await remitidoDe(h2._id))?.formulacion_terminada, { timeout: 60_000 }).toBe(true);
      await expect.poll(() => putsFormulacion.length, { timeout: 30_000 }).toBe(1);
      expect(putsFormulacion[0].notificar, 'el MID no pide aviso: el hallazgo volvió a la auditoría').toBe(false);
      await evidencia(page, testInfo, 'A: hallazgo devuelto y formulado por la auditada');
    });

    await test.step('el envío sigue bloqueado solo por el hallazgo de E y no salió ningún NOT-019', async () => {
      await A.abrir(plan.auditoriaId);
      await A.botonEnviar.click();
      await expect(alerta(page)).toContainText(nombreE);
      await page.locator('.swal2-confirm').click();
      await expect(alerta(page)).toBeHidden();
      expect(enviados.filter((c) => c.plantilla === PLANTILLA_REMITIDO_TERMINADO)).toEqual([]);
      expect(registros.filter((r) => r.plantilla === PLANTILLA_REMITIDO_TERMINADO)).toEqual([]);
    });
  },
);
