// spec: e2e/specs/gestion-acciones.plan.md
import { test, expect } from '../../core/fixtures';
import { GestionAccionesPage } from '../../pages/gestion-acciones.page';

test(
  'el auditor ve «Seguimiento y Evaluación de Acciones» solo con las acciones de los planes que tiene asignados',
  { tag: ['@plan-mejoramiento', '@auditor', '@lectura'] },
  async ({ page, escriturasBloqueadas }, testInfo) => {
    const gestion = new GestionAccionesPage(page);
    const consultas: string[] = [];
    page.on('request', (r) => {
      const u = new URL(r.url());
      if (r.method() === 'GET' && /\/gestion-accion\/auditor\/[^/]+$/.test(u.pathname)) consultas.push(decodeURIComponent(u.search));
    });

    await test.step('abre Gestión de acciones', async () => {
      await gestion.abrir();
      await expect(page.getByRole('heading', { name: 'Seguimiento y Evaluación de Acciones de Mejoramiento' })).toBeVisible();
      await expect(gestion.filas.first().or(gestion.sinResultados)).toBeVisible({ timeout: 60_000 });
      await testInfo.attach('seguimiento de acciones del auditor', { body: await page.screenshot(), contentType: 'image/png' });
    });

    await test.step('el auditor pide solo las acciones asignadas', () => {
      expect(consultas.at(-1)).toContain('alcance=asignadas');
    });

    await test.step('indicadores y chips cuadran entre sí', async () => {
      await expect(gestion.indicadores).toHaveCount(4);
      expect(await gestion.cuentaChip(/Todas/)).toBe(await gestion.valorIndicador('Acciones aprobadas'));
    });

    expect(escriturasBloqueadas).toEqual([]);
  },
);
