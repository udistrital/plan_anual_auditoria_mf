// spec: e2e/specs/gestion-acciones.plan.md
import { test, expect } from '../../core/fixtures';
import { GestionAccionesPage } from '../../pages/gestion-acciones.page';

test(
  'el auditor experto ve las acciones de todos los planes, no solo las asignadas',
  { tag: ['@plan-mejoramiento', '@auditor-experto', '@lectura'] },
  async ({ page, escriturasBloqueadas }) => {
    const gestion = new GestionAccionesPage(page);
    const consultas: string[] = [];
    page.on('request', (r) => {
      const u = new URL(r.url());
      if (r.method() === 'GET' && /\/gestion-accion\/auditor\/[^/]+$/.test(u.pathname)) consultas.push(decodeURIComponent(u.search));
    });

    await test.step('abre Gestión de acciones y pide el alcance «todas»', async () => {
      await gestion.abrir();
      await expect(page.getByRole('heading', { name: 'Seguimiento y Evaluación de Acciones de Mejoramiento' })).toBeVisible();
      await expect(gestion.filas.first().or(gestion.sinResultados)).toBeVisible({ timeout: 60_000 });
      expect(consultas.at(-1)).toContain('alcance=todas');
    });

    expect(escriturasBloqueadas).toEqual([]);
  },
);
