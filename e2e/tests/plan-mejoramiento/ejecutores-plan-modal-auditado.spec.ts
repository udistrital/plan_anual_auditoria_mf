// spec: e2e/specs/ejecutores-por-dependencia.plan.md
import { test, expect } from '../../core/fixtures';
import { FormularPlanPage } from '../../pages/formular-plan.page';
import { ModalEjecutoresPlan } from '../../pages/ejecutores.page';
import { AUDITORIA_FORMULACION, GET_PLAN, planEnCreando } from './formulacion';

test(
  'el auditado abre el modal para asignar ejecutores al plan, con los ejecutores de cada dependencia auditada',
  { tag: ['@plan-mejoramiento', '@jefe-dependencia', '@lectura', '@simulado'] },
  async ({ page, escriturasBloqueadas, simularGet }, testInfo) => {
    await simularGet(GET_PLAN, planEnCreando);
    const plan = new FormularPlanPage(page);
    await test.step('abre Registrar plan de un plan en Creando (simulado)', () => plan.abrir(AUDITORIA_FORMULACION));

    const modal = new ModalEjecutoresPlan(page);
    await test.step('«Asignar ejecutores» abre «Asignación de ejecutores al plan»', async () => {
      await plan.botonAsignarEjecutores.click();
      await modal.esperarAbierto('Asignación de ejecutores al plan');
      await expect(modal.dialogo.getByText('Asigne ejecutores por dependencia auditada')).toBeVisible();
      // un panel por dependencia auditada, con cuántos ejecutores tiene asignados al plan
      await expect(modal.dialogo.locator('mat-expansion-panel').first()).toContainText(/ejecutor\(es\) asignado\(s\)/);
      await testInfo.attach('modal de ejecutores del plan', { body: await page.screenshot(), contentType: 'image/png' });
    });

    await test.step('al abrir la dependencia se ven los asignados y la sección para asignar', async () => {
      await modal.dialogo.locator('mat-expansion-panel-header').first().click();
      await expect(modal.dialogo.getByRole('heading', { name: 'Ejecutores asignados' }).first()).toBeVisible();
      await expect(modal.dialogo.getByRole('heading', { name: 'Asignar ejecutores' }).first()).toBeVisible();
      await testInfo.attach('dependencia abierta en el modal de ejecutores', { body: await page.screenshot(), contentType: 'image/png' });
    });

    await test.step('«Cerrar» cierra el modal sin asignar nada', async () => {
      await modal.dialogo.getByRole('button', { name: /Cerrar/ }).click();
      await expect(modal.dialogo).toBeHidden();
    });

    expect(escriturasBloqueadas).toEqual([]);
  },
);
