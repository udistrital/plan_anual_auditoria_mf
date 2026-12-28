// spec: e2e/specs/remision-hallazgos.plan.md
import { expect, test } from '../../core/fixtures';
import { environment } from '../../../src/environments/environment';
import { FormulacionPlanesPage } from '../../pages/formulacion-planes.page';
import { FormularPlanPage } from '../../pages/formular-plan.page';
import { esperarCorreo, sembrarEscenario, vigilarCorreos } from './correos';
import {
  PLANTILLA_REMISION_RECHAZADA,
  PLANTILLA_REMITIDO,
  abrirRevisionRemision,
  correosDeLaAuditoria,
  dependenciaDeCuenta,
  esperarRegistro,
  evidencia,
  limpiarRemisiones,
  nombreDependencia,
  remitidosDelPlan,
  remitir,
  responderRemision,
  vigilarRegistros,
} from './remision';

/**
 * La dependencia destino rechaza la remisión (#987, decisiones 22–24), con todo el stack local: A (auditada) remite el
 * hallazgo a D (asistente-dependencia); D no puede rechazar sin motivo; con motivo lo rechaza, el hallazgo vuelve a A
 * (responsables vacíos), D deja de verlo, el histórico muestra «Rechazada por» con el motivo, sale NOT-005 a la dependencia
 * de A y A lo puede volver a formular o remitir.
 * Escribe en la vigencia 2010 y borra todo al final; los correos salen solo a los buzones de prueba.
 */
test(
  'rechazo de la remisión: sin motivo no se puede; con motivo vuelve a la auditada, que recibe NOT-005',
  { tag: ['@plan-mejoramiento', '@jefe-dependencia', '@escritura', '@notificaciones'] },
  async ({ page, request, comoRol, limpieza }, testInfo) => {
    test.setTimeout(20 * 60_000);
    const { plan, api } = await sembrarEscenario({ page, request, comoRol, limpieza });
    limpiarRemisiones(api, plan, limpieza);
    const [h1] = plan.hallazgos;

    const paginaD = await comoRol('asistente-dependencia');
    await paginaD.goto('/');
    const depD = await dependenciaDeCuenta(request, paginaD, plan.planId, environment.CARGO.ASISTENTE_DEPENDENCIA_ID);
    expect(depD, 'el asistente de prueba debe ser de otra dependencia que la auditada').not.toBe(plan.dependenciaId);
    const nombreD = await nombreDependencia(request, page, depD);
    const enviados = vigilarCorreos(page, paginaD);
    const registros = vigilarRegistros(page, paginaD);
    const hallazgoH1 = async () => (await api.listar(`hallazgo?query=_id:${h1._id}&limit=1`))[0];
    const motivo = `${plan.marcador} no es de competencia de la dependencia`;

    const A = new FormularPlanPage(page);
    const D = new FormularPlanPage(paginaD);
    const elegirA = A.elegirOpcionHallazgo.bind(A);
    const elegirD = D.elegirOpcionHallazgo.bind(D);

    await test.step(`A remite el hallazgo 1 a «${nombreD}»`, async () => {
      await A.abrir(plan.auditoriaId);
      await remitir(page, A.filaHallazgo(h1.titulo), nombreD, `${plan.marcador} A→D`, elegirA);
      await expect.poll(async () => (await hallazgoH1())?.dependencia_responsable_id, { timeout: 60_000 }).toEqual([depD]);
      await esperarCorreo(enviados, PLANTILLA_REMITIDO);
    });

    const filaD = D.filaHallazgo(h1.titulo);
    await test.step('D: «Rechazar remisión» está deshabilitado mientras no escriba el motivo', async () => {
      await D.abrir(plan.auditoriaId);
      await expect(D.chipPendienteAceptacion(filaD)).toBeVisible({ timeout: 60_000 });
      const modal = await abrirRevisionRemision(paginaD, filaD, elegirD);
      const rechazar = modal.getByRole('button', { name: /Rechazar remisión/ });
      await expect(rechazar).toBeDisabled();
      await modal.getByPlaceholder('Motivo del rechazo u observación de la aceptación').fill('   ');
      await expect(rechazar, 'solo espacios no cuenta como motivo').toBeDisabled();
      await modal.getByPlaceholder('Motivo del rechazo u observación de la aceptación').fill(motivo);
      await expect(rechazar).toBeEnabled();
      await evidencia(paginaD, testInfo, 'D: rechazo con el motivo');
      await responderRemision(paginaD, modal, { aceptar: false });
    });

    await test.step('el hallazgo vuelve a la auditada (sin responsables) y la remisión queda rechazada con el motivo', async () => {
      await expect.poll(async () => (await hallazgoH1())?.dependencia_responsable_id, { timeout: 60_000 }).toEqual([]);
      const [remision] = await api.listar(`hallazgo-remision?query=hallazgo_id:${h1._id},activo:true&sortby=fecha_creacion&order=desc&limit=1`);
      expect(remision?.estado).toBe('rechazada');
      expect(remision?.respuesta_observacion).toBe(motivo);
      expect(remision?.respondida_por, 'queda quién respondió').toBeTruthy();
      expect(await remitidosDelPlan(request, page, plan.planId), 'ya no es un remitido del plan').toEqual([]);
    });

    await test.step('NOT-005 sale a la dependencia auditada con la dependencia que rechaza y el motivo', async () => {
      const correo = await esperarCorreo(enviados, PLANTILLA_REMISION_RECHAZADA);
      expect(correo.variables['target_dependency_name']).toBe(nombreD);
      expect(correo.variables['rejection_reason']).toBe(motivo);
      const registro = await esperarRegistro(registros, PLANTILLA_REMISION_RECHAZADA);
      const deA = await correosDeLaAuditoria(request, page, plan.auditoriaId);
      expect([...registro.para.map((c) => c.toLowerCase())].sort(), 'NOT-005 va a los correos de la auditada').toEqual([...deA].sort());
    });

    await test.step('D ya no tiene el hallazgo en su bandeja de remitidos', async () => {
      const bandeja = new FormulacionPlanesPage(paginaD);
      await bandeja.abrirConVigencia('Registro de Planes de Mejoramiento', '2010');
      await bandeja.chipsAccesoRapido.filter({ hasText: 'Hallazgos remitidos' }).click();
      await expect(bandeja.filas.filter({ hasText: plan.marcador })).toHaveCount(0, { timeout: 60_000 });
    });

    await test.step('A: el histórico muestra «Rechazada por» con el motivo y A puede formular o volver a remitir', async () => {
      await A.abrir(plan.auditoriaId);
      const fila = A.filaHallazgo(h1.titulo);
      await expect(A.chipRemitido(fila)).toHaveCount(0);
      await expect(fila).toContainText('Pendiente de formulación');
      expect(await A.opcionesMenuHallazgo(fila)).toEqual(expect.arrayContaining(['Agregar Acción', 'Remitir Hallazgo']));
      await A.elegirOpcionHallazgo(fila, /Histórico de Remisiones/);
      const historico = page.locator('mat-dialog-container').last();
      await expect(historico).toContainText('Rechazada por', { timeout: 60_000 });
      await expect(historico).toContainText(motivo);
      await evidencia(page, testInfo, 'A: histórico con el rechazo');
      await historico.getByRole('button', { name: /Regresar/ }).click();
      await expect(page.locator('mat-dialog-container')).toHaveCount(0);
    });
  },
);
