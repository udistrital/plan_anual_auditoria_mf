// spec: e2e/specs/gestion-acciones.plan.md
import { test, expect } from '../../core/fixtures';
import { GestionAccionesPage } from '../../pages/gestion-acciones.page';

test(
  '«Exportar tabla» descarga un Excel con las acciones del filtro actual',
  { tag: ['@plan-mejoramiento', '@jefe-dependencia', '@lectura'] },
  async ({ page, escriturasBloqueadas }, testInfo) => {
    const gestion = new GestionAccionesPage(page);
    await test.step('abre Gestión de acciones', async () => {
      await gestion.abrir();
      await expect(gestion.filas.first().or(gestion.sinResultados)).toBeVisible({ timeout: 60_000 });
    });

    await test.step('«Exportar tabla» baja un archivo .xlsx (se arma en el navegador con consultas de solo lectura)', async () => {
      const descarga = page.waitForEvent('download', { timeout: 90_000 });
      await gestion.botonExportar.click();
      const archivo = await descarga;
      expect(archivo.suggestedFilename()).toMatch(/\.xlsx$/);
      await testInfo.attach('nombre del archivo exportado', { body: archivo.suggestedFilename(), contentType: 'text/plain' });
    });

    expect(escriturasBloqueadas).toEqual([]);
  },
);
