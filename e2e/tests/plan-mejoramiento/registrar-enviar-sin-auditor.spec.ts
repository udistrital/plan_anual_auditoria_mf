// spec: e2e/specs/registrar-plan-mejoramiento.plan.md
import { test, expect } from '../../core/fixtures';
import { FormularPlanPage } from '../../pages/formular-plan.page';
import { AUDITORIA_FORMULACION, GET_PLAN, planEnCreando, simularResumenFirma } from './formulacion';

test(
  'no se puede enviar el plan a revisión si no tiene un auditor asignado',
  { tag: ['@plan-mejoramiento', '@jefe-dependencia', '@lectura', '@simulado'] },
  async ({ page, escriturasBloqueadas, simularGet }, testInfo) => {
    await simularGet(GET_PLAN, planEnCreando);
    // el plan sin auditores asignados: el CRUD y el MID responden lista vacía
    await simularGet(/\/plan-mejoramiento-auditor\?query=plan_mejoramiento_id/, () => []);
    // desde #979 el MID valida el auditor al generar el documento y lo reporta en pendientes_generar
    const MOTIVO = 'Asigne al menos un auditor al plan.';
    await simularResumenFirma(page, (r) => ({ ...r, pendientes_generar: [MOTIVO] }));
    const plan = new FormularPlanPage(page);
    await test.step('abre Registrar plan de un plan en Creando sin auditor (simulado)', async () => {
      await plan.abrir(AUDITORIA_FORMULACION);
      await expect(plan.metadatos).toContainText('Auditor asignado: Sin asignar');
    });

    await test.step('el panel de firma (#979) avisa que falta el auditor y no ofrece generar el documento', async () => {
      await expect(plan.panel.avisos).toContainText(MOTIVO);
      await expect(plan.panel.botonGenerar).toHaveCount(0);
      await plan.panel.raiz.scrollIntoViewIfNeeded();
      await testInfo.attach('panel de firma sin auditor', { body: await page.screenshot(), contentType: 'image/png' });
    });

    expect(escriturasBloqueadas).toEqual([]);
  },
);
