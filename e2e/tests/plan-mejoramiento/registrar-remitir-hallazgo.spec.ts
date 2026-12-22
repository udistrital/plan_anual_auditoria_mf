// spec: e2e/specs/registrar-plan-mejoramiento.plan.md
import { test, expect } from '../../core/fixtures';
import { FormularPlanPage } from '../../pages/formular-plan.page';
import { AUDITORIA_FORMULACION, GET_PLAN, planEnCreando } from './formulacion';
import { GET_ACCIONES } from './revision';

test(
  'remitir un hallazgo exige dependencia destino y justificación y avisa que no se puede deshacer',
  { tag: ['@plan-mejoramiento', '@jefe-dependencia', '@lectura', '@simulado'] },
  async ({ page, escriturasBloqueadas, simularGet }, testInfo) => {
    await simularGet(GET_PLAN, planEnCreando);
    // #987: un hallazgo con acciones no se puede remitir (el modal lo avisa y deshabilita «Confirmar remisión»); este escenario
    // valida el formulario, así que se simulan los hallazgos sin acciones. El caso con acciones está en remision-hallazgos-flujo-real.
    await simularGet(GET_ACCIONES, () => []);
    const plan = new FormularPlanPage(page);
    await test.step('abre Registrar plan de un plan en Creando (simulado)', () => plan.abrir(AUDITORIA_FORMULACION));

    const hallazgo = plan.filasHallazgo.first();
    await test.step('el menú del hallazgo ofrece Agregar Acción, Remitir Hallazgo e Histórico de Remisiones', async () => {
      expect(await plan.opcionesMenuHallazgo(hallazgo)).toEqual(['Agregar Acción', 'Remitir Hallazgo', 'Histórico de Remisiones']);
    });

    const modal = page.locator('mat-dialog-container').filter({ has: page.locator('app-modal-remitir-hallazgo') });
    await test.step('«Remitir Hallazgo» abre el modal con el aviso de irreversibilidad', async () => {
      await plan.elegirOpcionHallazgo(hallazgo, /Remitir Hallazgo/);
      await expect(modal.getByText('Remitir Hallazgo').first()).toBeVisible({ timeout: 30_000 });
      await expect(modal).toContainText('Esta acción no se puede deshacer.');
      await expect(modal.getByText('Dependencia actual:')).toBeVisible();
    });

    await test.step('confirmar sin completar avisa «Campo requerido» en ambos campos y no escribe', async () => {
      await modal.getByRole('button', { name: /Confirmar remisión/ }).click();
      await expect(modal.getByText('Campo requerido')).toHaveCount(2);
      await testInfo.attach('remisión sin dependencia ni justificación', { body: await page.screenshot(), contentType: 'image/png' });
    });

    await test.step('«Cancelar» cierra el modal sin remitir', async () => {
      await modal.getByRole('button', { name: /Cancelar/ }).click();
      await expect(modal).toBeHidden();
    });

    expect(escriturasBloqueadas, 'la remisión es irreversible: solo se debe ver el modal').toEqual([]);
  },
);
