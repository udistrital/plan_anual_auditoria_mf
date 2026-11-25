// spec: e2e/specs/revision-plan-mejoramiento.plan.md
import { test, expect } from '../../core/fixtures';
import { ModalDevolucionPlan } from '../../pages/dictamen-plan.page';
import { VerPlanPage } from '../../pages/ver-plan.page';
import { AUDITORIA_FORMULACION, GET_PLAN } from './formulacion';
import { ACCION, GET_ACCIONES, accionesConEstado, leerContador, planEnRevision } from './revision';

test(
  'el auditor devuelve el plan solo con todas las acciones revisadas y al menos una no conforme',
  { tag: ['@plan-mejoramiento', '@auditor', '@lectura', '@simulado'] },
  async ({ page, escriturasBloqueadas, simularGet }, testInfo) => {
    await simularGet(GET_PLAN, planEnRevision);
    // la primera acción no conforme y el resto conformes: todas revisadas
    await simularGet(GET_ACCIONES, accionesConEstado(ACCION.RECHAZADA, ACCION.APROBADA));
    const verPlan = new VerPlanPage(page);

    await test.step('abre el plan en revisión con una acción no conforme (simulado)', async () => {
      await verPlan.abrir(AUDITORIA_FORMULACION);
      expect(await leerContador(page, 'No conformes')).toBe(1);
      expect(await leerContador(page, 'Sin revisar')).toBe(0);
      await expect(verPlan.avanceDictamen).toContainText('100% dictaminado');
      await expect(verPlan.chipsEstadoDictamen.filter({ hasText: 'No conforme' }).first()).toBeVisible();
    });

    await test.step('«Devolver con observaciones» está habilitado y «Aprobar» no', async () => {
      await expect(verPlan.botonDevolver).toBeEnabled();
      await expect(verPlan.botonAprobar).toBeDisabled();
    });

    const modal = new ModalDevolucionPlan(page);
    await test.step('el modal avisa a qué dependencia vuelve el plan y cuántas acciones corrige', async () => {
      await verPlan.botonDevolver.click();
      await modal.esperarAbierto();
      await expect(modal.aviso).toContainText('El plan retornará a la dependencia');
      await expect(modal.aviso).toContainText('1 acción(es) dictaminada(s) como no conforme(s)');
      await testInfo.attach('devolución del plan con observaciones', { body: await page.screenshot(), contentType: 'image/png' });
    });

    await test.step('confirmar sin motivo avisa y no escribe', async () => {
      await modal.botonConfirmar.click();
      await expect(modal.errorMotivo).toBeVisible();
      await expect(modal.dialogo).toBeVisible();
    });

    await test.step('el motivo se limita a 1000 caracteres', async () => {
      await modal.motivo.fill('y'.repeat(1100));
      await expect(modal.contador).toContainText('1000 / 1000');
      expect((await modal.motivo.inputValue()).length).toBe(1000);
    });

    await test.step('cancelar cierra el modal sin devolver el plan', async () => {
      await modal.botonCancelar.click();
      await expect(modal.dialogo).toBeHidden();
    });

    expect(escriturasBloqueadas, 'devolver es una escritura: solo se debe ver el modal').toEqual([]);
  },
);
