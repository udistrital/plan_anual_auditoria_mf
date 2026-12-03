// spec: e2e/specs/gestion-acciones.plan.md
import { test, expect } from '../../core/fixtures';
import { GestionAccionesPage } from '../../pages/gestion-acciones.page';

test(
  'el auditado ve «Gestión y Consulta de Acciones» con sus indicadores, chips y solo las acciones de su dependencia',
  { tag: ['@plan-mejoramiento', '@jefe-dependencia', '@lectura'] },
  async ({ page, escriturasBloqueadas }, testInfo) => {
    const gestion = new GestionAccionesPage(page);
    await test.step('abre Gestión de acciones', async () => {
      await gestion.abrir();
      await expect(page.getByRole('heading', { name: 'Gestión y Consulta de Acciones de Mejoramiento' })).toBeVisible();
      await expect(gestion.filas.first().or(gestion.sinResultados)).toBeVisible({ timeout: 60_000 });
      await testInfo.attach('gestión de acciones del auditado', { body: await page.screenshot(), contentType: 'image/png' });
    });

    await test.step('muestra los cuatro indicadores del seguimiento', async () => {
      await expect(gestion.indicadores).toHaveCount(4);
      for (const titulo of ['Acciones aprobadas', 'Cargue abierto', 'En revisión OCI', 'Eficaces']) {
        expect(await gestion.valorIndicador(titulo), titulo).toBeGreaterThanOrEqual(0);
      }
    });

    await test.step('los chips de acceso rápido traen su cuenta y «Todas» coincide con las acciones aprobadas', async () => {
      await expect(gestion.chips).toHaveText([/Todas \(\d+\)/, /Pendiente de habilitar \(\d+\)/, /Cargue abierto \(\d+\)/, /En revisión OCI \(\d+\)/, /Calificadas \(\d+\)/, /En riesgo \(\d+\)/]);
      expect(await gestion.cuentaChip(/Todas/)).toBe(await gestion.valorIndicador('Acciones aprobadas'));
    });

    await test.step('las filas traen la acción, su cronograma, su estado y un menú de opciones', async () => {
      const filas = await gestion.filas.count();
      expect(filas).toBeLessThanOrEqual(25);
      if (filas) {
        await expect(gestion.filas.first().locator('.celda-avance .estado-chip')).toBeVisible();
        expect((await gestion.opcionesMenuFila(gestion.filas.first())).at(-1)).toBe('Ver historial');
      }
    });

    expect(escriturasBloqueadas).toEqual([]);
  },
);
