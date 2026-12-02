// spec: e2e/specs/revision-plan-mejoramiento.plan.md
import { test, expect } from '../../core/fixtures';
import { ModalDictamenAccion } from '../../pages/dictamen-plan.page';
import { VerPlanPage } from '../../pages/ver-plan.page';
import { AUDITORIA_FORMULACION, GET_PLAN, planAprobado } from './formulacion';
import { ACCION, GET_ACCIONES, accionesConEstado } from './revision';

test(
  'con el plan aprobado el dictamen es solo de consulta y no hay aprobar ni devolver',
  { tag: ['@plan-mejoramiento', '@auditor', '@lectura', '@simulado'] },
  async ({ page, escriturasBloqueadas, simularGet }, testInfo) => {
    await simularGet(GET_PLAN, planAprobado);
    await simularGet(GET_ACCIONES, accionesConEstado(ACCION.APROBADA));
    const verPlan = new VerPlanPage(page);

    await test.step('abre un plan aprobado (simulado): título de consulta', async () => {
      await verPlan.abrir(AUDITORIA_FORMULACION);
      await expect(page.getByRole('heading', { name: 'Ver Plan de Mejoramiento' })).toBeVisible();
      await expect(page.locator('.chip-estado')).toContainText('Aprobado');
    });

    await test.step('no hay botones de revisión; «Ver formato» y «Exportar matriz» sí', async () => {
      await expect(verPlan.botonAprobar).toHaveCount(0);
      await expect(verPlan.botonDevolver).toHaveCount(0);
      await expect(verPlan.botonesDictaminar).toHaveCount(0);
      await expect(verPlan.botonesCambiarDictamen).toHaveCount(0);
      await expect(verPlan.botonVerFormato).toBeVisible();
      await expect(verPlan.botonExportarMatriz).toBeVisible();
      await expect(verPlan.botonesVerDictamen.first()).toBeVisible();
      await testInfo.attach('plan aprobado en solo lectura', { body: await page.screenshot(), contentType: 'image/png' });
    });

    await test.step('«Ver dictamen» abre el modal sin formulario y solo con «Cerrar»', async () => {
      await verPlan.botonesVerDictamen.first().click();
      const modal = new ModalDictamenAccion(page);
      await modal.esperarAbierto();
      await expect(modal.botonRegistrar).toHaveCount(0);
      await expect(modal.concepto).toHaveCount(0);
      await expect(modal.botonCerrar).toBeVisible();
      await testInfo.attach('dictamen de la acción en solo lectura', { body: await page.screenshot(), contentType: 'image/png' });
      await modal.cerrar();
    });

    expect(escriturasBloqueadas).toEqual([]);
  },
);
