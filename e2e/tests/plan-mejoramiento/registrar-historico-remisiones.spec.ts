// spec: e2e/specs/registrar-plan-mejoramiento.plan.md
import { test, expect } from '../../core/fixtures';
import { FormularPlanPage } from '../../pages/formular-plan.page';
import { AUDITORIA_FORMULACION, GET_PLAN, planEnCreando } from './formulacion';

test(
  '«Histórico de Remisiones» abre el historial del hallazgo en solo consulta',
  { tag: ['@plan-mejoramiento', '@jefe-dependencia', '@lectura', '@simulado'] },
  async ({ page, escriturasBloqueadas, simularGet }, testInfo) => {
    await simularGet(GET_PLAN, planEnCreando);
    const plan = new FormularPlanPage(page);
    await test.step('abre Registrar plan de un plan en Creando (simulado)', () => plan.abrir(AUDITORIA_FORMULACION));

    await test.step('el histórico del primer hallazgo se abre y se puede cerrar', async () => {
      const respuesta = page.waitForResponse((r) => r.request().method() === 'GET' && /\/hallazgo-remision\?/.test(r.url()), { timeout: 60_000 });
      await plan.elegirOpcionHallazgo(plan.filasHallazgo.first(), /Histórico de Remisiones/);
      expect((await respuesta).status()).toBe(200);
      const modal = page.locator('mat-dialog-container').last();
      await expect(modal.getByText('Histórico de remisiones').first()).toBeVisible();
      await expect(modal).toContainText(/Histórico de remisiones para el hallazgo/);
      await testInfo.attach('histórico de remisiones del hallazgo', { body: await page.screenshot(), contentType: 'image/png' });
      await page.keyboard.press('Escape');
      await expect(page.locator('mat-dialog-container')).toHaveCount(0);
    });

    expect(escriturasBloqueadas).toEqual([]);
  },
);
