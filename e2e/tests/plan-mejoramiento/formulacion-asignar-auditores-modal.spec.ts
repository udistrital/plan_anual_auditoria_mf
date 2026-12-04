// spec: e2e/specs/formulacion-planes-por-rol.plan.md
import { test, expect } from '../../core/fixtures';
import { FormulacionPlanesPage, GET_LISTADO_FORMULACION } from '../../pages/formulacion-planes.page';

test(
  'el auditor experto ve todas las auditorías y puede abrir «Asignar Auditor(es)» sin guardar cambios',
  { tag: ['@plan-mejoramiento', '@auditor-experto', '@lectura'] },
  async ({ page, escriturasBloqueadas }, testInfo) => {
    const bandeja = new FormulacionPlanesPage(page);
    const consultas: string[] = [];
    page.on('request', (r) => {
      const u = new URL(r.url());
      if (r.method() === 'GET' && GET_LISTADO_FORMULACION.test(u.pathname + u.search)) consultas.push(decodeURIComponent(u.search));
    });

    await test.step('abre Formulación de planes: el experto pide todas las auditorías, no solo las asignadas', async () => {
      await bandeja.abrir('Bandeja de Revisión y Dictamen de Planes');
      expect(consultas.at(-1)).toContain('alcance=todas');
    });

    const modal = page.locator('mat-dialog-container').filter({ has: page.locator('app-modal-asignacion-auditores') });
    await test.step('«Asignar Auditor(es)» abre el modal con los datos de la auditoría en solo lectura', async () => {
      await bandeja.elegirOpcionFila(bandeja.filas.first(), /Asignar Auditor\(es\)/);
      await expect(modal.getByText('Asignar Auditor(es)').first()).toBeVisible({ timeout: 30_000 });
      await expect(modal.getByLabel('Nombre de Auditoría')).not.toBeEditable();
      await expect(modal.getByText('Auditores Responsables Auditoría')).toBeVisible();
      await expect(modal.getByText('Auditor(es) Responsables Plan')).toBeVisible();
      await expect(modal.getByText('¿Guardar cambios?')).toBeVisible();
      await testInfo.attach('modal para asignar auditores al plan', { body: await page.screenshot(), contentType: 'image/png' });
    });

    await test.step('sin elegir un auditor, «Agregar auditor» está deshabilitado', async () => {
      await expect(modal.getByRole('button', { name: 'Agregar auditor' })).toBeDisabled({ timeout: 60_000 });
    });

    await test.step('«No, cerrar» cierra el modal sin guardar nada', async () => {
      await modal.getByRole('button', { name: /No, cerrar/ }).click();
      await expect(modal).toBeHidden();
    });

    expect(escriturasBloqueadas, 'asignar es una escritura: solo se debe ver el modal').toEqual([]);
  },
);
