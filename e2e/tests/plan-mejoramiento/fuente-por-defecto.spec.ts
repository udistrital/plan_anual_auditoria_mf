// spec: e2e/specs/mejoras-plan-mejoramiento-959.plan.md
import { test, expect } from '../../core/fixtures';
import { FormularPlanPage } from '../../pages/formular-plan.page';
import { AUDITORIA_FORMULACION, GET_FUENTES, GET_PLAN, PUT_PLAN, planSinFuente } from './formulacion';

test(
  'un plan sin fuente guardada parte con «Auditoría Interna»',
  { tag: ['@plan-mejoramiento', '@jefe-dependencia', '@lectura', '@simulado'] },
  async ({ page, escriturasBloqueadas, simularGet }, testInfo) => {
    await simularGet(GET_PLAN, planSinFuente);
    const plan = new FormularPlanPage(page);
    const fuentes = page.waitForResponse((r) => r.request().method() === 'GET' && GET_FUENTES.test(r.url()), { timeout: 90_000 });
    const putFuente = page.waitForRequest((r) => r.method() === 'PUT' && PUT_PLAN.test(`PUT ${new URL(r.url()).pathname}`), { timeout: 90_000 });

    await test.step('abre Registrar plan de un plan en Creando sin fuente (simulado)', () => plan.abrir(AUDITORIA_FORMULACION));
    const catalogo: { Id: number; Nombre: string }[] = (await (await fuentes).json())?.Data ?? [];
    const interna = catalogo.find((f) => /auditor[ií]a interna/i.test(f.Nombre));
    expect(interna, 'el catálogo de fuentes debe incluir «Auditoría Interna»').toBeTruthy();

    await test.step('el select de fuente queda en «Auditoría Interna»', async () => {
      await expect(plan.selectFuente).toContainText('Auditoría Interna');
      await testInfo.attach('fuente por defecto', { body: await page.screenshot(), contentType: 'image/png' });
    });

    await test.step('la aplicación guarda esa fuente con un único PUT al plan (bloqueado por @lectura)', async () => {
      const cuerpo = JSON.parse((await putFuente).postData() ?? '{}');
      expect(cuerpo).toEqual({ fuente: interna!.Id });
    });

    expect(escriturasBloqueadas).toHaveLength(1);
    expect(escriturasBloqueadas[0]).toMatch(PUT_PLAN);
  },
);
