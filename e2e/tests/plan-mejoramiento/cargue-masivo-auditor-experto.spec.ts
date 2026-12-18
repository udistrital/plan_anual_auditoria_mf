// spec: e2e/specs/cargue-masivo.plan.md
import { test, expect } from '../../core/fixtures';
import { GestionAccionesPage } from '../../pages/gestion-acciones.page';
import { VIGENCIA } from './datos';

test(
  'el Auditor Experto ve «Bloquear/Habilitar cargue masivo» junto a Limpiar y Aplicar filtros y no en el menú de la fila',
  { tag: ['@plan-mejoramiento', '@auditor-experto', '@lectura', '@simulado'] },
  async ({ page, escriturasBloqueadas }, testInfo) => {
    const gestion = new GestionAccionesPage(page);
    // Estado global simulado (mezclado) para que la comprobación no dependa de los datos del ambiente
    await page.route(/gestion-accion\/cargue-avances/, (route) =>
      route.request().method() === 'GET'
        ? route.fulfill({ json: { Success: true, Status: 200, Message: 'Peticion Exitosa', Data: { total: 23, habilitadas: 5 } } })
        : route.fallback(),
    );

    await test.step('abre Gestión de acciones y elige una vigencia con acciones', async () => {
      await gestion.abrir();
      const vigencias = [VIGENCIA, ...(await gestion.vigencias()).filter((v) => v !== VIGENCIA)];
      for (const vigencia of vigencias) {
        await gestion.elegirVigencia(vigencia);
        if (await gestion.filas.count()) return;
      }
      throw new Error('ninguna vigencia tiene acciones visibles para este rol');
    });

    await test.step('los botones de cargue masivo están junto a «Limpiar filtros» y «Aplicar filtros», en la fila de acciones de los filtros', async () => {
      await expect(gestion.botonBloquearMasivo).toBeVisible();
      await expect(gestion.botonHabilitarMasivo).toBeVisible();
      await expect(gestion.botonBloquearMasivo).toContainText('Bloquear cargue masivo');
      await expect(gestion.botonHabilitarMasivo).toContainText('Habilitar cargue masivo');
      const boton = await gestion.botonHabilitarMasivo.boundingBox();
      await gestion.botonLimpiar.scrollIntoViewIfNeeded();
      const limpiar = await gestion.botonLimpiar.boundingBox();
      // misma fila que «Limpiar filtros» y a su izquierda
      expect(boton && limpiar && Math.abs(boton.y - limpiar.y) < 10 && boton.x < limpiar.x).toBe(true);
      await gestion.esperarCarga();
      await expect(page.getByRole('option')).toHaveCount(0); // el selector de vigencia ya terminó de cerrarse
      await testInfo.attach('botones del cargue masivo junto a Limpiar y Aplicar filtros', { body: await page.screenshot(), contentType: 'image/png' });
    });

    await test.step('el menú de la fila ya no ofrece opciones de cargue «del plan»', async () => {
      const opciones = await gestion.opcionesMenuFila(gestion.filas.first());
      expect(opciones.some((o) => /cargue del plan/i.test(o))).toBe(false);
    });

    expect(escriturasBloqueadas).toEqual([]);
  },
);
