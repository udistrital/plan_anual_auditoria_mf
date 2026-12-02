// spec: e2e/specs/revision-plan-mejoramiento.plan.md
import { test, expect } from '../../core/fixtures';
import { VerPlanPage } from '../../pages/ver-plan.page';
import { AUDITORIA_FORMULACION } from './formulacion';

test(
  '«Ver formato» genera el PDF del plan y «Ver expediente completo» abre los documentos de la auditoría',
  { tag: ['@plan-mejoramiento', '@auditor', '@lectura'] },
  async ({ page, escriturasBloqueadas }, testInfo) => {
    const verPlan = new VerPlanPage(page);
    await test.step('abre Ver Plan', () => verPlan.abrir(AUDITORIA_FORMULACION));

    await test.step('«Ver formato» pide el PDF al MID y lo muestra en un visor', async () => {
      const pdf = page.waitForResponse(
        (r) => r.request().method() === 'GET' && /\/plantilla\/plan-mejoramiento\/[0-9a-f]{24}$/.test(new URL(r.url()).pathname),
        { timeout: 90_000 },
      );
      await verPlan.botonVerFormato.click();
      const respuesta = await pdf;
      expect(respuesta.status()).toBe(200);
      expect(((await respuesta.json())?.Data ?? '').length, 'el MID devolvió el PDF en base64').toBeGreaterThan(1000);
      const visor = page.locator('mat-dialog-container').last();
      await expect(visor.getByText('Visualizador de documento')).toBeVisible();
      // el visor pinta el PDF página por página: se espera a la primera antes de la captura
      await expect(visor.locator('pdf-viewer .page').first()).toBeVisible({ timeout: 60_000 });
      await testInfo.attach('formato del plan de mejoramiento (PDF)', { body: await page.screenshot(), contentType: 'image/png' });
      await page.keyboard.press('Escape');
      await expect(page.locator('mat-dialog-container')).toHaveCount(0);
    });

    await test.step('«Ver expediente completo» abre el modal de documentos de la auditoría', async () => {
      await verPlan.botonVerExpediente.click();
      const modal = page.locator('mat-dialog-container').last();
      await expect(modal).toBeVisible({ timeout: 60_000 });
      await expect(modal.getByText('Documentos asociados a la auditoría')).toBeVisible();
      // los documentos llegan al terminar la descarga desde Nuxeo: se espera la lista y el primero visualizado
      await expect(modal.getByRole('button', { name: 'Informe final' })).toBeVisible({ timeout: 90_000 });
      await expect(modal.getByRole('button', { name: /Descargar Todo/ })).toBeVisible();
      await expect(modal.locator('pdf-viewer .page, .visualizador').first()).toBeVisible({ timeout: 60_000 });
      await testInfo.attach('expediente completo de la auditoría', { body: await page.screenshot(), contentType: 'image/png' });
    });

    expect(escriturasBloqueadas, 'solo lectura: «Ver formato» es un GET').toEqual([]);
  },
);
