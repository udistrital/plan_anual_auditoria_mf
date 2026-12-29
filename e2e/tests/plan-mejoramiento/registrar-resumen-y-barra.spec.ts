// spec: e2e/specs/registrar-plan-mejoramiento.plan.md
import { test, expect } from '../../core/fixtures';
import { FormularPlanPage } from '../../pages/formular-plan.page';
import { AUDITORIA_FORMULACION, GET_PLAN, planEnCreando } from './formulacion';

test(
  'Registrar plan muestra el estado, el avance de la formulación y la barra con lo que falta antes de enviar',
  { tag: ['@plan-mejoramiento', '@jefe-dependencia', '@lectura', '@simulado'] },
  async ({ page, escriturasBloqueadas, simularGet }, testInfo) => {
    await simularGet(GET_PLAN, planEnCreando);
    const plan = new FormularPlanPage(page);
    await test.step('abre Registrar plan de un plan en Creando (simulado)', () => plan.abrir(AUDITORIA_FORMULACION));

    await test.step('el encabezado muestra el estado del plan, la vigencia y el auditor asignado', async () => {
      await expect(plan.chipEstado).toBeVisible();
      await expect(page.locator('.chip-vigencia')).toContainText(/Vigencia \d{4}/);
      await expect(plan.metadatos).toContainText('Auditor asignado:');
      await expect(plan.botonAsignarEjecutores).toBeVisible();
    });

    await test.step('el avance dice cuántos hallazgos tienen acciones y los contadores cuadran', async () => {
      await expect(plan.avance).toContainText('Estado de cumplimiento de formulación');
      await expect(plan.valorAvance).toContainText(/\d+% completado/);
      const [, formulados, total] = ((await plan.valorAvance.innerText()).match(/\((\d+) de (\d+) hallazgos con acciones\)/) ?? []).map(Number);
      expect(total, 'el plan tiene hallazgos').toBeGreaterThan(0);
      await expect(plan.contadores).toContainText(`Formulados: ${formulados} hallazgo(s)`);
      await expect(plan.contadores).toContainText(`Pendientes: ${total - formulados} hallazgo(s)`);
      await expect(plan.contadores).toContainText(/Plazo/);
      await testInfo.attach('encabezado y avance de la formulación', { body: await page.screenshot(), contentType: 'image/png' });
    });

    await test.step('la barra inferior ofrece Vista previa y Guardar borrador con su mensaje, y el panel de firma reemplaza el envío (#979)', async () => {
      await expect(plan.botonVistaPrevia).toBeVisible();
      await expect(plan.botonGuardarBorrador).toBeVisible();
      await expect(plan.panel.raiz).toBeVisible();
      await expect(page.locator('.barra-acciones button', { hasText: 'Enviar a auditor' })).toHaveCount(0);
      await expect(plan.mensajeBarra).toContainText('Modo de edición activo.');
      await testInfo.attach('barra de acciones del plan en edición', { body: await page.screenshot(), contentType: 'image/png' });
    });

    await test.step('«Ocultar» y «Mostrar» pliegan la información del plan', async () => {
      // desde #979 hay tres .campo-fuente (Fuente, inicio y fin del plan): se toma el de la fuente
      const tarjeta = page.locator('mat-form-field.campo-fuente').filter({ has: page.locator('mat-select') });
      await expect(tarjeta).toBeVisible();
      await page.getByRole('button', { name: /Ocultar/ }).click();
      await expect(tarjeta).toBeHidden();
      await page.getByRole('button', { name: /Mostrar/ }).click();
      await expect(tarjeta).toBeVisible();
    });

    expect(escriturasBloqueadas).toEqual([]);
  },
);
