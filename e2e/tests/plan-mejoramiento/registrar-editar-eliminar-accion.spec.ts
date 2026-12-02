// spec: e2e/specs/registrar-plan-mejoramiento.plan.md
import { test, expect } from '../../core/fixtures';
import { FormularPlanPage, ModalAccionDialog } from '../../pages/formular-plan.page';
import { AUDITORIA_FORMULACION, GET_PLAN, planEnCreando } from './formulacion';

test(
  'cada acción formulada se puede editar o eliminar; eliminar pide confirmación y cancelar no borra nada',
  { tag: ['@plan-mejoramiento', '@jefe-dependencia', '@lectura', '@simulado'] },
  async ({ page, escriturasBloqueadas, simularGet }, testInfo) => {
    await simularGet(GET_PLAN, planEnCreando);
    const plan = new FormularPlanPage(page);
    await test.step('abre Registrar plan de un plan en Creando (simulado) y expande un hallazgo con acciones', async () => {
      await plan.abrir(AUDITORIA_FORMULACION);
      const conAcciones = plan.filasHallazgo.filter({ hasText: /acción\(es\) formulada\(s\)/ }).first();
      expect(await conAcciones.count(), `el plan de E2E_AUDITORIA_FORMULACION (${AUDITORIA_FORMULACION}) no tiene acciones en la primera página`).toBe(1);
      await plan.expandirHallazgo(conAcciones);
    });

    const fila = plan.filasAccion.first();
    await test.step('el menú de la acción ofrece Editar, Eliminar y Ver observaciones', async () => {
      expect(await plan.opcionesMenuAccion(fila)).toEqual(['Editar Acción', 'Eliminar Acción', 'Ver observaciones']);
    });

    await test.step('«Editar Acción» abre el modal con los datos de la acción y «Descartar» no guarda', async () => {
      await plan.elegirOpcionAccion(fila, /Editar Acción/);
      const modal = new ModalAccionDialog(page);
      await modal.esperarAbierto();
      await expect(modal.dialogo.getByText('Hallazgo').first()).toBeVisible();
      await expect(modal.fechaInicio).toBeVisible();
      await expect(modal.botonGuardar).toBeVisible();
      await testInfo.attach('edición de una acción formulada', { body: await page.screenshot(), contentType: 'image/png' });
      await modal.descartar();
    });

    await test.step('«Eliminar Acción» pide confirmación; «Cancelar» la deja como estaba', async () => {
      const antes = await plan.filasAccion.count();
      await plan.elegirOpcionAccion(fila, /Eliminar Acción/);
      const aviso = page.locator('.swal2-popup');
      await expect(aviso).toContainText('¿Eliminar esta acción de mejora?');
      await testInfo.attach('confirmación al eliminar una acción', { body: await page.screenshot(), contentType: 'image/png' });
      await aviso.locator('.swal2-cancel').click();
      await expect(aviso).toBeHidden();
      await expect(plan.filasAccion).toHaveCount(antes);
    });

    expect(escriturasBloqueadas, 'nada se editó ni se borró').toEqual([]);
  },
);
