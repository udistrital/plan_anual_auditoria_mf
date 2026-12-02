// spec: e2e/specs/registro-avances-fase-4.plan.md
import { test, expect } from '../../core/fixtures';
import { abrirAccion } from './datos';

test(
  'si la acción no carga, el registro de avances avisa con «Reintentar» y se recupera al reintentar',
  { tag: ['@plan-mejoramiento', '@jefe-dependencia', '@lectura', '@simulado'] },
  async ({ page, escriturasBloqueadas }, testInfo) => {
    let fallar = false;
    await page.route(/\/accion-mejora\?query=_id:/, (route) =>
      fallar && route.request().method() === 'GET'
        ? route.fulfill({ status: 502, contentType: 'application/json', body: JSON.stringify({ Success: false, Status: 502, Message: 'Bad Gateway' }) })
        : route.fallback(),
    );

    const registro = await test.step('entra a una acción del auditado', () => abrirAccion(page, 'registrar-avances'));

    await test.step('con la API caída (simulado) muestra el error y no cae en otra variante', async () => {
      fallar = true;
      await page.reload();
      await expect(page.getByText('No se pudo cargar la información de la acción.')).toBeVisible({ timeout: 60_000 });
      await expect(page.getByRole('button', { name: /Reintentar/ })).toBeVisible();
      await expect(registro.botonAnadirDocumento).toHaveCount(0);
      await testInfo.attach('error de carga con Reintentar', { body: await page.screenshot(), contentType: 'image/png' });
    });

    await test.step('al volver la API, «Reintentar» carga la acción', async () => {
      fallar = false;
      await page.getByRole('button', { name: /Reintentar/ }).click();
      await registro.esperarCarga();
      await expect(page.getByText('No se pudo cargar la información de la acción.')).toHaveCount(0);
    });

    expect(escriturasBloqueadas).toEqual([]);
  },
);
