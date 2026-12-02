// spec: e2e/specs/mejoras-plan-mejoramiento-959.plan.md
import { test, expect } from '../../core/fixtures';
import { VerPlanPage } from '../../pages/ver-plan.page';
import { AUDITORIA_FORMULACION, GET_PLAN, planAprobado } from './formulacion';

test(
  'con el plan aprobado ni la Jefatura OCI puede modificar la fecha de inicio',
  { tag: ['@plan-mejoramiento', '@jefe-oci', '@lectura', '@simulado'] },
  async ({ page, escriturasBloqueadas, simularGet }, testInfo) => {
    await simularGet(GET_PLAN, planAprobado);
    const verPlan = new VerPlanPage(page);
    await test.step('abre Ver Plan de un plan aprobado (simulado) como Jefatura OCI', () => verPlan.abrir(AUDITORIA_FORMULACION));

    await test.step('muestra el inicio del plan sin el botón de modificarlo', async () => {
      await expect(verPlan.inicioDelPlan).toBeVisible();
      await expect(verPlan.botonModificarInicio).toHaveCount(0);
      await testInfo.attach('plan aprobado sin botón de modificar inicio', { body: await page.screenshot(), contentType: 'image/png' });
    });

    expect(escriturasBloqueadas).toEqual([]);
  },
);
