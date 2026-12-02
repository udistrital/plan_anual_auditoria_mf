// spec: e2e/specs/revision-plan-mejoramiento.plan.md
import { test, expect } from '../../core/fixtures';
import { ModalDevolucionPlan } from '../../pages/dictamen-plan.page';
import { VerPlanPage } from '../../pages/ver-plan.page';
import { AUDITORIA_FORMULACION, GET_PLAN } from './formulacion';
import { GET_ACCIONES, planEnRevision, sinAcciones } from './revision';

test(
  'un plan sin acciones puede devolverse pero no aprobarse, para que no quede atascado en revisión',
  { tag: ['@plan-mejoramiento', '@jefe-oci', '@lectura', '@simulado'] },
  async ({ page, escriturasBloqueadas, simularGet }, testInfo) => {
    await simularGet(GET_PLAN, planEnRevision);
    await simularGet(GET_ACCIONES, sinAcciones);
    const verPlan = new VerPlanPage(page);

    await test.step('abre el plan en revisión sin acciones formuladas (simulado)', async () => {
      await verPlan.abrir(AUDITORIA_FORMULACION);
      await expect(page.getByRole('heading', { name: 'Revisión y Evaluación del Plan de Mejoramiento' })).toBeVisible();
      await testInfo.attach('plan en revisión sin acciones', { body: await page.screenshot(), contentType: 'image/png' });
    });

    await test.step('puede devolverse y no aprobarse', async () => {
      await expect(verPlan.botonDevolver).toBeEnabled();
      await expect(verPlan.botonAprobar).toBeDisabled();
    });

    await test.step('el modal de devolución abre sin acciones no conformes que listar', async () => {
      await verPlan.botonDevolver.click();
      const modal = new ModalDevolucionPlan(page);
      await modal.esperarAbierto();
      await expect(modal.aviso).toContainText('las acciones dictaminadas como no conformes');
      await modal.botonCancelar.click();
      await expect(modal.dialogo).toBeHidden();
    });

    expect(escriturasBloqueadas).toEqual([]);
  },
);
