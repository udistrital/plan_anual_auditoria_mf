// spec: e2e/specs/registrar-plan-mejoramiento.plan.md
import { test, expect } from '../../core/fixtures';
import { FormularPlanPage } from '../../pages/formular-plan.page';
import { AUDITORIA_FORMULACION, GET_PLAN, planEnCreando } from './formulacion';

test(
  'no se puede enviar el plan a revisión si no tiene un auditor asignado',
  { tag: ['@plan-mejoramiento', '@jefe-dependencia', '@lectura', '@simulado'] },
  async ({ page, escriturasBloqueadas, simularGet }, testInfo) => {
    await simularGet(GET_PLAN, planEnCreando);
    // el plan sin auditores asignados: el CRUD y el MID responden lista vacía
    await simularGet(/\/plan-mejoramiento-auditor\?query=plan_mejoramiento_id/, () => []);
    const plan = new FormularPlanPage(page);
    await test.step('abre Registrar plan de un plan en Creando sin auditor (simulado)', async () => {
      await plan.abrir(AUDITORIA_FORMULACION);
      await expect(plan.metadatos).toContainText('Auditor asignado: Sin asignar');
    });

    await test.step('«Enviar a auditor» avisa «Sin auditores asignados» y no cambia el estado', async () => {
      await plan.botonEnviar.click();
      const aviso = page.locator('.swal2-popup');
      await expect(aviso.locator('.swal2-title')).toHaveText('Sin auditores asignados');
      await expect(aviso).toContainText('Debe asignar al menos un auditor responsable antes de enviar el plan a revisión.');
      await testInfo.attach('aviso al enviar sin auditor', { body: await page.screenshot(), contentType: 'image/png' });
      await page.locator('.swal2-confirm').click();
      await expect(aviso).toBeHidden();
    });

    expect(escriturasBloqueadas).toEqual([]);
  },
);
