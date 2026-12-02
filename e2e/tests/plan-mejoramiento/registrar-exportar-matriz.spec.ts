// spec: e2e/specs/registrar-plan-mejoramiento.plan.md
import { test, expect } from '../../core/fixtures';
import { FormularPlanPage } from '../../pages/formular-plan.page';
import { AUDITORIA_FORMULACION, GET_PLAN, planEnCreando } from './formulacion';

const POST_EXPORTAR = /^POST .*\/cargue-masivo\/exportar-excel$/;

test(
  '«Exportar matriz» en Registrar plan pide al MID el Excel con todos los hallazgos del plan',
  { tag: ['@plan-mejoramiento', '@jefe-dependencia', '@lectura', '@simulado'] },
  async ({ page, escriturasBloqueadas, simularGet }, testInfo) => {
    await simularGet(GET_PLAN, planEnCreando);
    const plan = new FormularPlanPage(page);
    await test.step('abre Registrar plan de un plan en Creando (simulado)', () => plan.abrir(AUDITORIA_FORMULACION));

    await test.step('al pulsar «Exportar matriz» envía la matriz completa del plan al MID', async () => {
      await expect(plan.botonExportarMatriz).toBeVisible();
      const peticion = page.waitForRequest((r) => r.method() === 'POST' && POST_EXPORTAR.test(`POST ${new URL(r.url()).pathname}`), { timeout: 90_000 });
      await plan.botonExportarMatriz.click();
      const filas: unknown[][] = JSON.parse((await peticion).postData() ?? '{}').worksheets?.[0]?.rows ?? [];
      expect(filas[0], 'encabezados de la matriz').toContain('Descripción del Hallazgo');
      const total = Number(((await plan.valorAvance.innerText()).match(/de (\d+) hallazgos/) ?? [])[1]);
      expect(filas.length, 'encabezado + al menos una fila por hallazgo del plan completo, no solo la página').toBeGreaterThan(total);
      await testInfo.attach('exportar matriz en Registrar plan', { body: await page.screenshot(), contentType: 'image/png' });
    });

    // El seguro @lectura aborta el POST de exportación (por eso no hay descarga); es lo único que se espera bloqueado
    await expect.poll(() => escriturasBloqueadas.length, { timeout: 15_000 }).toBe(1);
    expect(escriturasBloqueadas[0]).toMatch(POST_EXPORTAR);
  },
);
