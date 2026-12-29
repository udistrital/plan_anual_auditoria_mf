// spec: e2e/specs/registrar-plan-mejoramiento.plan.md
import { test, expect } from '../../core/fixtures';
import { FormularPlanPage } from '../../pages/formular-plan.page';
import { AUDITORIA_FORMULACION, GET_PLAN, planAprobado } from './formulacion';

test(
  'con el plan aprobado, Registrar plan queda en solo lectura: sin barra de envío ni edición de acciones',
  { tag: ['@plan-mejoramiento', '@jefe-dependencia', '@lectura', '@simulado'] },
  async ({ page, escriturasBloqueadas, simularGet }, testInfo) => {
    await simularGet(GET_PLAN, planAprobado);
    const plan = new FormularPlanPage(page);
    await test.step('abre el plan aprobado (simulado): el título pasa a «Ver Plan de Mejoramiento»', async () => {
      await page.goto(`/gestion-auditoria/plan-mejoramiento/registrar-plan/${AUDITORIA_FORMULACION}`);
      await expect(page.getByRole('heading', { name: 'Ver Plan de Mejoramiento', level: 2 })).toBeVisible({ timeout: 60_000 });
      await expect(plan.filasHallazgo.first()).toBeVisible({ timeout: 60_000 });
      await expect(plan.chipEstado).toContainText('Aprobado');
    });

    await test.step('no hay barra de acciones ni «Formular primera acción»', async () => {
      // el panel de firma (#979) queda en consulta: sin confirmar ni generar el documento
      await expect(plan.panel.botonConfirmar).toHaveCount(0);
      await expect(plan.panel.botonGenerar).toHaveCount(0);
      await expect(plan.botonGuardarBorrador).toHaveCount(0);
      await expect(plan.botonVistaPrevia).toHaveCount(0);
      await expect(plan.botonFormularPrimeraAccion).toHaveCount(0);
      await expect(plan.filasHallazgo.first().locator('button[mat-icon-button]')).toHaveCount(0);
      await testInfo.attach('Registrar plan aprobado en solo lectura', { body: await page.screenshot(), contentType: 'image/png' });
    });

    await test.step('la fuente no se puede cambiar', async () => {
      await expect(plan.selectFuente).toHaveAttribute('aria-disabled', 'true');
    });

    expect(escriturasBloqueadas).toEqual([]);
  },
);
