// spec: e2e/specs/registrar-plan-mejoramiento.plan.md
import { test, expect } from '../../core/fixtures';
import { FormularPlanPage } from '../../pages/formular-plan.page';
import { AUDITORIA_FORMULACION, GET_PLAN, planEnCreando } from './formulacion';

test(
  '«Vista previa» genera el PDF del plan en edición y lo muestra en el visor',
  { tag: ['@plan-mejoramiento', '@jefe-dependencia', '@lectura', '@simulado'] },
  async ({ page, escriturasBloqueadas, simularGet }, testInfo) => {
    await simularGet(GET_PLAN, planEnCreando);
    const plan = new FormularPlanPage(page);
    await test.step('abre Registrar plan de un plan en Creando (simulado)', () => plan.abrir(AUDITORIA_FORMULACION));

    await test.step('«Vista previa» pide el PDF al MID y abre el visor con la primera página', async () => {
      const pdf = page.waitForResponse((r) => r.request().method() === 'GET' && /\/plantilla\/plan-mejoramiento\/[0-9a-f]{24}$/.test(new URL(r.url()).pathname), { timeout: 90_000 });
      await plan.botonVistaPrevia.click();
      const respuesta = await pdf;
      expect(respuesta.status()).toBe(200);
      expect(((await respuesta.json())?.Data ?? '').length, 'el MID devolvió el PDF en base64').toBeGreaterThan(1000);
      const visor = page.locator('mat-dialog-container').last();
      await expect(visor.getByText('Visualizador de documento')).toBeVisible();
      await expect(visor.locator('pdf-viewer .page').first()).toBeVisible({ timeout: 60_000 });
      await testInfo.attach('vista previa del plan de mejoramiento', { body: await page.screenshot(), contentType: 'image/png' });
    });

    // La vista previa también guarda el documento en el gestor (POST): el seguro @lectura lo aborta y es lo único esperado
    expect(escriturasBloqueadas.every((e) => /\/(documento|gestor|document)/.test(e)), `escrituras inesperadas: ${escriturasBloqueadas.join(', ')}`).toBe(true);
  },
);
