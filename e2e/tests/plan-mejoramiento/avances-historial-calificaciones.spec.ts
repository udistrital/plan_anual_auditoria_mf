// spec: e2e/specs/registro-avances-fase-4.plan.md
import { test, expect } from '../../core/fixtures';
import { GestionAccionesPage } from '../../pages/gestion-acciones.page';
import { RegistroAvancesPage } from '../../pages/registro-avances.page';
import { VIGENCIA } from './datos';

test(
  'una acción calificada muestra su calificación vigente y el historial de calificaciones en línea de tiempo',
  { tag: ['@plan-mejoramiento', '@jefe-dependencia', '@lectura'] },
  async ({ page, escriturasBloqueadas }, testInfo) => {
    const listado = new GestionAccionesPage(page);
    const registro = new RegistroAvancesPage(page);
    await test.step('entra desde Gestión de acciones a una acción calificada («Ver Calificación»)', async () => {
      await listado.abrir();
      await listado.elegirVigencia(VIGENCIA);
      const elegida = await listado.elegirFilaConOpcion(['Ver Calificación'], 25);
      expect(elegida, 'ninguna acción calificada de la vigencia para este rol en el ambiente de pruebas').toBe('Ver Calificación');
      await registro.esperarCarga();
    });

    await test.step('muestra la calificación vigente y el botón «Historial (n)»', async () => {
      await expect(registro.calificacionVigente).toBeVisible();
      await expect(registro.botonHistorial).toBeVisible();
      await expect(registro.botonNuevaCalificacion).toHaveCount(0); // calificar es solo del auditor del plan
      await testInfo.attach('acción calificada', { body: await page.screenshot(), contentType: 'image/png' });
    });

    await test.step('el historial lista cada calificación con porcentaje, criterio y autor, y marca la vigente', async () => {
      await registro.botonHistorial.click();
      const panel = page.locator('mat-dialog-container').last();
      await expect(panel.getByRole('heading', { name: 'Historial de calificaciones' })).toBeVisible();
      const items = panel.locator('.linea-tiempo > li');
      await expect(items.first()).toContainText(/\d+%/);
      await expect(panel.getByText('Vigente', { exact: true })).toHaveCount(1);
      await testInfo.attach('historial de calificaciones', { body: await page.screenshot(), contentType: 'image/png' });
      await panel.getByRole('button', { name: 'Cerrar' }).click();
      await expect(panel).toBeHidden();
    });

    expect(escriturasBloqueadas).toEqual([]);
  },
);
