// spec: e2e/specs/mejoras-plan-mejoramiento-959.plan.md
import { test, expect } from '../../core/fixtures';
import { VerPlanPage } from '../../pages/ver-plan.page';
import { AUDITORIA_FORMULACION, GET_PLAN, planEnCreando } from './formulacion';

test(
  'quien no es la Jefatura OCI no puede modificar la fecha de inicio del plan',
  { tag: ['@plan-mejoramiento', '@jefe-dependencia', '@lectura', '@simulado'] },
  async ({ page, escriturasBloqueadas, simularGet }, testInfo) => {
    await simularGet(GET_PLAN, planEnCreando);
    const verPlan = new VerPlanPage(page);
    await test.step('abre Ver Plan de un plan en Creando (simulado) como jefe de dependencia', () => verPlan.abrir(AUDITORIA_FORMULACION));

    await test.step('ve el inicio del plan pero no el botón para modificarlo', async () => {
      await expect(verPlan.inicioDelPlan).toBeVisible();
      await expect(verPlan.botonModificarInicio).toHaveCount(0);
      await testInfo.attach('sin botón de modificar inicio', { body: await page.screenshot(), contentType: 'image/png' });
    });

    expect(escriturasBloqueadas).toEqual([]);
  },
);
