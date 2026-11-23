// spec: e2e/specs/mejoras-plan-mejoramiento-959.plan.md
import { test, expect } from '../../core/fixtures';
import { VerPlanPage } from '../../pages/ver-plan.page';
import { AUDITORIA_FORMULACION } from './formulacion';

const POST_EXPORTAR = /^POST .*\/cargue-masivo\/exportar-excel$/;

test(
  '«Exportar matriz» está disponible en Ver Plan y pide el Excel del plan',
  { tag: ['@plan-mejoramiento', '@jefe-dependencia', '@lectura'] },
  async ({ page, escriturasBloqueadas }, testInfo) => {
    const verPlan = new VerPlanPage(page);
    await test.step('abre Ver Plan', () => verPlan.abrir(AUDITORIA_FORMULACION));

    await test.step('el botón «Exportar matriz» es visible', async () => {
      await expect(verPlan.botonExportarMatriz).toBeVisible();
      await testInfo.attach('exportar matriz en Ver Plan', { body: await page.screenshot(), contentType: 'image/png' });
    });

    await test.step('al pulsarlo envía al MID la matriz completa del plan (la generación del Excel no es una escritura de datos)', async () => {
      const peticion = page.waitForRequest(
        (r) => r.method() === 'POST' && POST_EXPORTAR.test(`POST ${new URL(r.url()).pathname}`),
        { timeout: 90_000 },
      );
      await verPlan.botonExportarMatriz.click();
      const cuerpo = JSON.parse((await peticion).postData() ?? '{}');
      const filas: unknown[][] = cuerpo.worksheets?.[0]?.rows ?? [];
      expect(filas[0], 'encabezados de la matriz').toContain('Descripción del Hallazgo');
      expect(filas.length, 'encabezado + al menos una fila de hallazgo').toBeGreaterThan(1);
    });

    // El seguro @lectura aborta el POST de exportación (por eso no hay descarga); es lo único que se espera bloqueado
    // El seguro anota el POST un instante después de que la página lo emite: se espera en vez de leerlo de inmediato
    await expect.poll(() => escriturasBloqueadas.length, { timeout: 15_000 }).toBe(1);
    expect(escriturasBloqueadas[0]).toMatch(POST_EXPORTAR);
  },
);
