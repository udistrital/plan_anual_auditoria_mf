// spec: e2e/specs/registrar-plan-mejoramiento.plan.md
import { test, expect } from '../../core/fixtures';
import { FormularPlanPage } from '../../pages/formular-plan.page';
import { AUDITORIA_FORMULACION, GET_PLAN, planEnCreando } from './formulacion';
import { GET_ACCIONES, sinAcciones } from './revision';

test(
  'no se puede enviar el plan al auditor si no hay ninguna acción formulada',
  { tag: ['@plan-mejoramiento', '@jefe-dependencia', '@lectura', '@simulado'] },
  async ({ page, escriturasBloqueadas, simularGet }, testInfo) => {
    await simularGet(GET_PLAN, planEnCreando);
    await simularGet(GET_ACCIONES, sinAcciones);
    const plan = new FormularPlanPage(page);
    await test.step('abre Registrar plan de un plan en Creando sin acciones (simulado)', async () => {
      await plan.abrir(AUDITORIA_FORMULACION);
      await expect(plan.valorAvance).toContainText('0% completado');
      await expect(plan.mensajeBarra).toContainText('Formule al menos una acción de mejora antes de enviar el plan al auditor.');
      await expect(plan.botonFormularPrimeraAccion.first()).toBeVisible();
    });

    await test.step('«Enviar a auditor» avisa «Sin acciones formuladas» y no cambia el estado', async () => {
      await plan.botonEnviar.click();
      const aviso = page.locator('.swal2-popup');
      await expect(aviso.locator('.swal2-title')).toHaveText('Sin acciones formuladas');
      await expect(aviso).toContainText('Debe formular al menos una acción de mejora antes de enviar el plan a revisión.');
      await testInfo.attach('aviso al enviar sin acciones', { body: await page.screenshot(), contentType: 'image/png' });
      await page.locator('.swal2-confirm').click();
      await expect(aviso).toBeHidden();
    });

    expect(escriturasBloqueadas, 'no se llegó a escribir el estado del plan').toEqual([]);
  },
);
