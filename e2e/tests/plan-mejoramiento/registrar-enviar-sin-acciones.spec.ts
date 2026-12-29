// spec: e2e/specs/registrar-plan-mejoramiento.plan.md
import { test, expect } from '../../core/fixtures';
import { FormularPlanPage } from '../../pages/formular-plan.page';
import { AUDITORIA_FORMULACION, GET_PLAN, planEnCreando, simularResumenFirma } from './formulacion';
import { GET_ACCIONES, sinAcciones } from './revision';

test(
  'no se puede enviar el plan al auditor si no hay ninguna acción formulada',
  { tag: ['@plan-mejoramiento', '@jefe-dependencia', '@lectura', '@simulado'] },
  async ({ page, escriturasBloqueadas, simularGet }, testInfo) => {
    await simularGet(GET_PLAN, planEnCreando);
    await simularGet(GET_ACCIONES, sinAcciones);
    // el MID calcula lo que falta para generar el documento; sin acciones, ninguna dependencia participa
    const MOTIVO = 'Ninguna dependencia auditada lidera acciones del plan.';
    await simularResumenFirma(page, (r) => ({ ...r, dependencias: [], pendientes_generar: [MOTIVO] }));
    const plan = new FormularPlanPage(page);
    await test.step('abre Registrar plan de un plan en Creando sin acciones (simulado)', async () => {
      await plan.abrir(AUDITORIA_FORMULACION);
      await expect(plan.valorAvance).toContainText('0% completado');
      await expect(plan.mensajeBarra).toContainText('Formule al menos una acción de mejora; luego cada dependencia confirma las suyas.');
      await expect(plan.botonFormularPrimeraAccion.first()).toBeVisible();
    });

    await test.step('el panel de firma (#979) dice lo que falta y no ofrece confirmar ni generar el documento', async () => {
      await expect(plan.panel.avisos).toContainText(MOTIVO);
      await expect(plan.panel.botonConfirmar).toHaveCount(0);
      await expect(plan.panel.botonGenerar).toHaveCount(0);
      await plan.panel.raiz.scrollIntoViewIfNeeded();
      await testInfo.attach('panel de firma sin acciones', { body: await page.screenshot(), contentType: 'image/png' });
    });

    expect(escriturasBloqueadas, 'no se llegó a escribir el estado del plan').toEqual([]);
  },
);
