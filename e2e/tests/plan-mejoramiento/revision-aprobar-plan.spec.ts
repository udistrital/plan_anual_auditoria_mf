// spec: e2e/specs/revision-plan-mejoramiento.plan.md
import { test, expect } from '../../core/fixtures';
import { ModalAprobacionPlan } from '../../pages/dictamen-plan.page';
import { VerPlanPage } from '../../pages/ver-plan.page';
import { AUDITORIA_FORMULACION, GET_PLAN } from './formulacion';
import { ACCION, GET_ACCIONES, accionesConEstado, leerContador, planEnRevision } from './revision';

test(
  'la Jefatura OCI solo puede aprobar el plan cuando todas las acciones están conformes',
  { tag: ['@plan-mejoramiento', '@jefe-oci', '@lectura', '@simulado'] },
  async ({ page, escriturasBloqueadas, simularGet }, testInfo) => {
    await simularGet(GET_PLAN, planEnRevision);
    await simularGet(GET_ACCIONES, accionesConEstado(ACCION.APROBADA));
    const verPlan = new VerPlanPage(page);

    await test.step('abre el plan en revisión con todas las acciones conformes (simulado)', async () => {
      await verPlan.abrir(AUDITORIA_FORMULACION);
      await expect(verPlan.avanceDictamen).toContainText('100% dictaminado');
      expect(await leerContador(page, 'No conformes')).toBe(0);
      expect(await leerContador(page, 'Sin revisar')).toBe(0);
      expect(await leerContador(page, 'Conformes')).toBeGreaterThan(0);
      await expect(verPlan.chipsEstadoDictamen.first()).toHaveText('Conforme');
      await testInfo.attach('dictamen completo: todas las acciones conformes', { body: await page.screenshot(), contentType: 'image/png' });
    });

    await test.step('«Aprobar plan de mejoramiento» está habilitado y «Devolver» no', async () => {
      await expect(verPlan.botonAprobar).toBeEnabled();
      await expect(verPlan.botonDevolver).toBeDisabled();
    });

    const modal = new ModalAprobacionPlan(page);
    await test.step('pide confirmar y dice cuántas acciones quedan aprobadas', async () => {
      await verPlan.botonAprobar.click();
      await modal.esperarAbierto();
      await expect(modal.dialogo).toContainText('no podrá modificarse');
      await expect(modal.conteo).toContainText(/\d+ de \d+ conformes/);
      await testInfo.attach('confirmación de la aprobación del plan', { body: await page.screenshot(), contentType: 'image/png' });
    });

    await test.step('«Regresar a la revisión» cierra el modal sin aprobar', async () => {
      await modal.botonRegresar.click();
      await expect(modal.dialogo).toBeHidden();
      await expect(verPlan.botonAprobar).toBeVisible();
    });

    expect(escriturasBloqueadas, 'aprobar es una escritura: solo se debe ver el modal').toEqual([]);
  },
);
