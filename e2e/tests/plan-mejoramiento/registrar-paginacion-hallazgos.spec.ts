// spec: e2e/specs/registrar-plan-mejoramiento.plan.md
import { test, expect } from '../../core/fixtures';
import { FormularPlanPage } from '../../pages/formular-plan.page';
import { AUDITORIA_FORMULACION, esGetHallazgosTabla, GET_PLAN, planEnCreando } from './formulacion';

test(
  'la tabla pagina por hallazgo: el tamaño de página cambia lo que se pide y lo que se ve',
  { tag: ['@plan-mejoramiento', '@jefe-dependencia', '@lectura', '@simulado'] },
  async ({ page, escriturasBloqueadas, simularGet }, testInfo) => {
    await simularGet(GET_PLAN, planEnCreando);
    const plan = new FormularPlanPage(page);
    const pedidos: string[] = [];
    page.on('request', (r) => {
      if (r.method() === 'GET' && esGetHallazgosTabla(r.url())) pedidos.push(decodeURIComponent(r.url()));
    });

    let total = 0;
    await test.step('abre Registrar plan: 10 hallazgos por página y el total sale del resumen', async () => {
      await plan.abrir(AUDITORIA_FORMULACION);
      total = Number(((await plan.valorAvance.innerText()).match(/de (\d+) hallazgos/) ?? [])[1]);
      expect(total, 'el plan tiene hallazgos').toBeGreaterThan(5);
      await expect(plan.paginador).toContainText(`1 - ${Math.min(10, total)} de ${total}`);
      await expect(plan.filasHallazgo).toHaveCount(Math.min(10, total));
      expect(pedidos.at(-1)).toContain('limit=10');
    });

    await test.step('con 5 por página la tabla muestra 5 hallazgos y pide limit=5', async () => {
      // el touch-target del paginador y la barra fija tapan el selector: se abre con el teclado
      await plan.paginador.locator('.mat-mdc-paginator-page-size .mat-mdc-select').focus();
      await page.keyboard.press('Enter');
      await page.getByRole('option', { name: '5', exact: true }).click();
      await expect(plan.filasHallazgo).toHaveCount(5);
      expect(pedidos.at(-1)).toContain('limit=5');
      await expect(plan.paginador).toContainText(`1 - 5 de ${total}`);
      await testInfo.attach('tabla con 5 hallazgos por página', { body: await page.screenshot(), contentType: 'image/png' });
    });

    await test.step('«Página siguiente» trae el resto con offset=5 y el paginador lo refleja', async () => {
      await plan.paginador.getByRole('button', { name: /Next page|Página siguiente/i }).focus();
      await page.keyboard.press('Enter');
      await expect(plan.filasHallazgo).toHaveCount(Math.min(5, total - 5));
      expect(pedidos.at(-1)).toContain('offset=5');
      await expect(plan.paginador).toContainText(`6 - ${Math.min(10, total)} de ${total}`);
    });

    expect(escriturasBloqueadas).toEqual([]);
  },
);
