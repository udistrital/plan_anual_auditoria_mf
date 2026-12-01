// spec: e2e/specs/gestion-acciones.plan.md
import { test, expect } from '../../core/fixtures';
import { GestionAccionesPage } from '../../pages/gestion-acciones.page';

test(
  '«Ver historial» abre el historial de la acción desde el listado, en solo consulta',
  { tag: ['@plan-mejoramiento', '@auditor', '@lectura'] },
  async ({ page, escriturasBloqueadas }, testInfo) => {
    const gestion = new GestionAccionesPage(page);
    await test.step('abre Gestión de acciones', async () => {
      await gestion.abrir();
      await expect(gestion.filas.first()).toBeVisible({ timeout: 60_000 });
    });

    await test.step('«Ver historial» de la primera acción abre el modal y se puede cerrar', async () => {
      const respuesta = page.waitForResponse((r) => r.request().method() === 'GET' && /\/calificacion-accion\?/.test(r.url()), { timeout: 60_000 });
      await gestion.filas.first().getByRole('button').last().click();
      await page.getByRole('menuitem', { name: /Ver historial/ }).click();
      expect((await respuesta).status()).toBe(200);
      const modal = page.locator('mat-dialog-container').last();
      await expect(modal.getByText('Historial de la acción').first()).toBeVisible();
      await testInfo.attach('historial de la acción', { body: await page.screenshot(), contentType: 'image/png' });
      await page.keyboard.press('Escape');
      await expect(page.locator('mat-dialog-container')).toHaveCount(0);
    });

    expect(escriturasBloqueadas).toEqual([]);
  },
);
