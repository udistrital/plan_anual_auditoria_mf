// spec: e2e/specs/ejecutores-por-dependencia.plan.md
import { test, expect } from '../../core/fixtures';
import { ModalEjecutoresPlan } from '../../pages/ejecutores.page';
import { VerPlanPage } from '../../pages/ver-plan.page';
import { AUDITORIA_FORMULACION } from './formulacion';

test(
  'el auditor experto ve los ejecutores del plan en solo lectura desde Ver Plan',
  { tag: ['@plan-mejoramiento', '@auditor-experto', '@lectura'] },
  async ({ page, escriturasBloqueadas }, testInfo) => {
    const verPlan = new VerPlanPage(page);
    await test.step('abre Ver Plan: aparece «Ver ejecutores»', async () => {
      await verPlan.abrir(AUDITORIA_FORMULACION);
      await expect(verPlan.botonVerEjecutores).toBeVisible();
    });

    const modal = new ModalEjecutoresPlan(page);
    await test.step('el modal es de consulta: sin la sección para asignar', async () => {
      await verPlan.botonVerEjecutores.click();
      await modal.esperarAbierto('Ejecutores del plan de mejoramiento');
      await expect(modal.dialogo.getByText('Vista de solo lectura para consultar los ejecutores asignados')).toBeVisible();
      await modal.dialogo.locator('mat-expansion-panel-header').first().click();
      await expect(modal.dialogo.getByRole('heading', { name: 'Ejecutores asignados' }).first()).toBeVisible();
      await expect(modal.dialogo.getByRole('heading', { name: 'Asignar ejecutores' })).toHaveCount(0);
      await testInfo.attach('ejecutores del plan en solo lectura', { body: await page.screenshot(), contentType: 'image/png' });
    });

    expect(escriturasBloqueadas).toEqual([]);
  },
);
