// spec: e2e/specs/remision-hallazgos.plan.md
import { expect, test } from '../../core/fixtures';
import { environment } from '../../../src/environments/environment';
import { FormularPlanPage } from '../../pages/formular-plan.page';
import { resolverAlertas } from '../../pages/alertas';
import { esperarCorreo, sembrarEscenario, vigilarCorreos } from './correos';
import {
  PLANTILLA_REMITIDO,
  PLANTILLA_REMITIDO_TERMINADO,
  aceptarRemision,
  correosDeLaAuditoria,
  dependenciaDeCuenta,
  esperarRegistro,
  evidencia,
  limpiarRemisiones,
  nombreDependencia,
  remitidosDelPlan,
  remitir,
  vigilarRegistros,
  confirmarSinBloqueo,
} from './remision';
import { sembrarAcciones } from './semilla-ciclo';

/**
 * Remitir más de una vez el mismo hallazgo (#987, decisión 16), con todo el stack local: A (auditada) → D → A → D.
 * D formula y marca terminado: NOT-019 va a las dependencias de la auditoría (A), no a D, aunque D haya sido origen de
 * una remisión; el histórico conserva los tres saltos y A envía el plan al auditor.
 * Escribe en la vigencia 2010 y borra todo al final; los correos salen solo a los buzones de prueba.
 */
test(
  're-remisión: el mismo hallazgo va y vuelve (A → D → A → D) y NOT-019 le llega solo a la auditada',
  { tag: ['@plan-mejoramiento', '@jefe-dependencia', '@escritura', '@notificaciones'] },
  async ({ page, request, comoRol, limpieza }, testInfo) => {
    test.setTimeout(20 * 60_000);
    const { plan, api, asignadoPor } = await sembrarEscenario({ page, request, comoRol, limpieza });
    limpiarRemisiones(api, plan, limpieza);
    const [h1, h2] = plan.hallazgos;
    await sembrarAcciones(api, { ...plan, hallazgos: [h2] }, asignadoPor);

    const paginaD = await comoRol('asistente-dependencia');
    await paginaD.goto('/');
    const depD = await dependenciaDeCuenta(request, paginaD, plan.planId, environment.CARGO.ASISTENTE_DEPENDENCIA_ID);
    expect(depD, 'el asistente de prueba debe ser de otra dependencia que la auditada').not.toBe(plan.dependenciaId);
    const [nombreA, nombreD] = await Promise.all([nombreDependencia(request, page, plan.dependenciaId), nombreDependencia(request, page, depD)]);
    const enviados = vigilarCorreos(page, paginaD);
    const registros = vigilarRegistros(page, paginaD);
    const remitidoH1 = async () => (await remitidosDelPlan(request, page, plan.planId)).find((r) => r.hallazgo_id === h1._id);
    const estadoDelPlan = async () => (await api.listar(`plan-mejoramiento?query=_id:${plan.planId}&limit=1`))[0]?.estado_id;

    const A = new FormularPlanPage(page);
    const D = new FormularPlanPage(paginaD);
    const elegirA = A.elegirOpcionHallazgo.bind(A);
    const elegirD = D.elegirOpcionHallazgo.bind(D);
    const responsableEs = (dep: number) =>
      expect.poll(async () => (await remitidoH1())?.dependencia_responsable_id, { timeout: 60_000 }).toEqual([dep]);

    let correosD: string[] = [];
    await test.step(`1.er salto: A remite el hallazgo 1 a «${nombreD}»`, async () => {
      await A.abrir(plan.auditoriaId);
      await remitir(page, A.filaHallazgo(h1.titulo), nombreD, `${plan.marcador} salto 1 A→D`, elegirA);
      await responsableEs(depD);
      await esperarCorreo(enviados, PLANTILLA_REMITIDO);
      correosD = (await esperarRegistro(registros, PLANTILLA_REMITIDO, 1)).para.map((c) => c.toLowerCase());
      expect(correosD.length, 'NOT-004 tiene destinatarios de D').toBeGreaterThan(0);
    });

    await test.step(`2.º salto: D acepta y lo devuelve a «${nombreA}»`, async () => {
      await D.abrir(plan.auditoriaId);
      await aceptarRemision(paginaD, D.filaHallazgo(h1.titulo), elegirD);
      await remitir(paginaD, D.filaHallazgo(h1.titulo), nombreA, `${plan.marcador} salto 2 D→A`, elegirD);
      await responsableEs(plan.dependenciaId);
    });

    await test.step(`3.er salto: A acepta la vuelta y lo remite otra vez a «${nombreD}» (sin acciones, se puede)`, async () => {
      await A.abrir(plan.auditoriaId);
      await aceptarRemision(page, A.filaHallazgo(h1.titulo), elegirA);
      await remitir(page, A.filaHallazgo(h1.titulo), nombreD, `${plan.marcador} salto 3 A→D`, elegirA);
      await responsableEs(depD);
      await esperarRegistro(registros, PLANTILLA_REMITIDO, 3);
    });

    await test.step('el histórico conserva los tres saltos en orden', async () => {
      await A.abrir(plan.auditoriaId);
      await A.elegirOpcionHallazgo(A.filaHallazgo(h1.titulo), /Histórico de Remisiones/);
      const historico = page.locator('mat-dialog-container').last();
      await expect(historico).toContainText(`${plan.marcador} salto 3 A→D`, { timeout: 60_000 });
      await expect(historico.getByText('Remitido por:')).toHaveCount(3);
      for (const salto of ['salto 1 A→D', 'salto 2 D→A']) await expect(historico).toContainText(`${plan.marcador} ${salto}`);
      await evidencia(page, testInfo, 'A: histórico con tres saltos');
      await historico.getByRole('button', { name: /Regresar/ }).click();
      await expect(page.locator('mat-dialog-container')).toHaveCount(0);
    });

    const filaD = D.filaHallazgo(h1.titulo);
    await test.step('D acepta el tercer salto, formula el hallazgo y marca la formulación terminada', async () => {
      await D.abrir(plan.auditoriaId);
      await aceptarRemision(paginaD, filaD, elegirD);
      await expect.poll(async () => (await remitidoH1())?.estado_remision, { timeout: 60_000 }).toBe('aceptada');
      const modal = await D.abrirAgregarAccion(filaD);
      await modal.llenarObligatorios(`${plan.marcador} Causa de D tras la re-remisión.`, `${plan.marcador} Acción de D tras la re-remisión.`);
      await modal.botonGuardar.click();
      await resolverAlertas(paginaD);
      await expect(modal.dialogo).toBeHidden();
      await expect.poll(async () => (await remitidoH1())?.acciones, { timeout: 60_000 }).toBe(1);
      await filaD.locator('button[mat-icon-button]').last().click();
      const marcar = paginaD.getByRole('menuitem', { name: /Marcar formulación terminada/ });
      await expect(marcar).toBeVisible();
      await evidencia(paginaD, testInfo, 'D: menú con «Marcar formulación terminada»');
      await marcar.click();
      await expect(paginaD.locator('.swal2-popup')).toBeVisible();
      await evidencia(paginaD, testInfo, 'D: confirmación de la formulación terminada');
      await resolverAlertas(paginaD);
      await expect(D.chipRemitido(filaD)).toContainText('Formulación terminada', { timeout: 60_000 });
      await expect.poll(async () => (await remitidoH1())?.formulacion_terminada, { timeout: 60_000 }).toBe(true);
      await evidencia(paginaD, testInfo, 'D: formulación terminada tras tres saltos');
    });

    await test.step('NOT-019 sale a las dependencias de la auditoría (A) y no a D', async () => {
      const correo = await esperarCorreo(enviados, PLANTILLA_REMITIDO_TERMINADO);
      expect(correo.variables['dependency_name']).toBe(nombreD);
      const registro = await esperarRegistro(registros, PLANTILLA_REMITIDO_TERMINADO);
      const para = registro.para.map((c) => c.toLowerCase());
      const deA = await correosDeLaAuditoria(request, page, plan.auditoriaId);
      expect(deA.length, 'la auditoría tiene correos de su dependencia').toBeGreaterThan(0);
      expect([...para].sort(), 'NOT-019 va a los correos de la dependencia auditada').toEqual([...deA].sort());
      const deDSinA = correosD.filter((c) => !deA.includes(c));
      expect(para.filter((c) => deDSinA.includes(c)), 'ningún correo propio de D recibe NOT-019').toEqual([]);
      expect(enviados.filter((c) => c.plantilla === PLANTILLA_REMITIDO_TERMINADO), 'un solo NOT-019').toHaveLength(1);
    });

    await test.step('A ve «Terminado» y confirma sus acciones sin bloqueo (#979)', async () => {
      await A.abrir(plan.auditoriaId);
      const chip = A.chipRemitido(A.filaHallazgo(h1.titulo));
      await expect(chip).toContainText(`Remitido a ${nombreD}`);
      await expect(chip).toContainText('Terminado');
      await evidencia(page, testInfo, 'A: remitido terminado tras tres saltos');
      const antes = await estadoDelPlan();
      await confirmarSinBloqueo(page, A);
      expect(await estadoDelPlan(), 'el plan sigue en formulación: faltan confirmaciones y firmas').toBe(antes);
    });
  },
);
