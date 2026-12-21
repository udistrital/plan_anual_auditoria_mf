// spec: e2e/specs/cargue-masivo.plan.md
import { test, expect } from '../../core/fixtures';
import { GestionAccionesPage } from '../../pages/gestion-acciones.page';
import { VIGENCIA } from './datos';

test(
  'el auditado no ve los botones de cargue masivo',
  { tag: ['@plan-mejoramiento', '@jefe-dependencia', '@lectura'] },
  async ({ page, escriturasBloqueadas }, testInfo) => {
    const gestion = new GestionAccionesPage(page);

    await test.step('abre Gestión de acciones y elige una vigencia con acciones', async () => {
      await gestion.abrir();
      const vigencias = [VIGENCIA, ...(await gestion.vigencias()).filter((v) => v !== VIGENCIA)];
      for (const vigencia of vigencias) {
        await gestion.elegirVigencia(vigencia);
        if (await gestion.filas.count()) return;
      }
      throw new Error('ninguna vigencia tiene acciones visibles para este rol');
    });

    await test.step('la franja de filtros no tiene los botones de cargue masivo', async () => {
      await expect(gestion.chips.first()).toBeVisible();
      await expect(gestion.botonBloquearMasivo).toHaveCount(0);
      await expect(gestion.botonHabilitarMasivo).toHaveCount(0);
      await gestion.esperarCarga();
      await expect(page.getByRole('option')).toHaveCount(0); // el selector de vigencia ya terminó de cerrarse
      await gestion.botonLimpiar.scrollIntoViewIfNeeded();
      await testInfo.attach('franja de filtros sin cargue masivo', { body: await page.screenshot(), contentType: 'image/png' });
    });

    await test.step('el menú de la fila ya no ofrece opciones de cargue «del plan»', async () => {
      const opciones = await gestion.opcionesMenuFila(gestion.filas.first());
      expect(opciones.some((o) => /cargue del plan/i.test(o))).toBe(false);
    });

    expect(escriturasBloqueadas).toEqual([]);
  },
);
