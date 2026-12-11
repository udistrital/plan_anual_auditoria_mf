// spec: e2e/specs/formulacion-planes-por-rol.plan.md
import { test, expect } from '../../core/fixtures';
import { FormulacionPlanesPage } from '../../pages/formulacion-planes.page';

const AUDITORES_DE_LA_AUDITORIA = /\/auditor\?query=auditoria_id/;
const ROLES_VIGENTES = /rol\/periods/;
const ROLES_AUDITOR = ['AUDITOR', 'AUDITOR EXPERTO', 'AUDITOR ASISTENTE'];

/**
 * #978: si el plan aún no tiene auditores, «Asignar Auditor(es)» propone por defecto los de la auditoría
 * (modal-asignacion-auditores.component.ts → precargarAuditoresAuditoria). Se simula un plan vacío: la fila
 * siempre trae un plan y su consulta de auditores llega sin registros. No se guarda nada.
 */
test(
  'con el plan sin auditores, «Asignar Auditor(es)» propone los de la auditoría y deja reasignar',
  { tag: ['@plan-mejoramiento', '@jefe-oci', '@lectura', '@simulado'] },
  async ({ page, escriturasBloqueadas, simularGet }, testInfo) => {
    await simularGet(/\/plan-mejoramiento\/formulacion\/auditor\/[^/?]+\?(?!.*resumen)/, (data) =>
      Array.isArray(data) ? data.map((fila) => ({ ...fila, plan_mejoramiento_id: fila.plan_mejoramiento_id ?? 'plan-simulado' })) : data,
    );
    await simularGet(/\/plan-mejoramiento-auditor\?/, () => []);

    const bandeja = new FormulacionPlanesPage(page);
    await bandeja.abrir('Bandeja de Revisión y Dictamen de Planes');

    const modal = page.locator('mat-dialog-container').filter({ has: page.locator('app-modal-asignacion-auditores') });
    const deLaAuditoria = modal.locator('.auditores-lista').nth(0).locator('.auditor-nombre');
    const delPlan = modal.locator('.auditores-lista').nth(1).locator('.auditor-nombre');
    const abrirModal = async () => {
      await bandeja.elegirOpcionFila(bandeja.filas.first(), /Asignar Auditor\(es\)/);
      await expect(modal.getByText('Auditor(es) Responsables Plan')).toBeVisible({ timeout: 30_000 });
      // «Agregar auditor» solo está deshabilitado mientras el modal carga plan, roles y auditoría
      await expect(modal.getByRole('button', { name: 'Agregar auditor' })).toBeEnabled({ timeout: 60_000 });
    };
    /** Lleva a la vista la sección «Auditor(es) Responsables Plan», que queda bajo el pliegue del modal. */
    const capturarSeccionPlan = async (nombre: string) => {
      await modal.locator('.auditores-lista').nth(1).scrollIntoViewIfNeeded();
      await testInfo.attach(nombre, { body: await page.screenshot(), contentType: 'image/png' });
    };
    const cerrarSinGuardar = async () => {
      await modal.getByRole('button', { name: /No, cerrar/ }).click();
      await expect(modal).toBeHidden();
    };

    // Auditores con rol vigente, para el segundo paso
    let vigentes: { id_tercero: number; nombre: string }[] = [];

    await test.step('datos reales: propone a los auditores vigentes de la auditoría o informa los que no lo están', async () => {
      const periodos = page.waitForResponse((r) => ROLES_VIGENTES.test(r.url()));
      await abrirModal();
      const lista: any[] = (await (await periodos).json())?.Data ?? [];
      vigentes = lista.filter((p) => p?.finalizado === false && ROLES_AUDITOR.includes(p?.rol_usuario));

      const nombresAuditoria = (await deLaAuditoria.allInnerTexts()).map((n) => n.trim());
      const propuestos = (await delPlan.allInnerTexts()).map((n) => n.trim());
      if (propuestos.length) {
        await expect(modal.getByText(/Se proponen por defecto los auditores asignados a la auditoría/)).toBeVisible();
        for (const nombre of propuestos) expect(nombresAuditoria).toContain(nombre);
      } else if (nombresAuditoria.length) {
        await expect(modal.getByText(/ya no tienen un rol de auditor vigente/)).toBeVisible();
      }
      await capturarSeccionPlan('1 datos reales - herencia o aviso de auditores sin rol vigente');
      await cerrarSinGuardar();
    });

    await test.step('auditoría con dos auditores vigentes (simulado): el plan los propone por defecto', async () => {
      test.skip(vigentes.length < 3, 'El ambiente no tiene al menos tres auditores con rol vigente.');
      const [lider, apoyo] = vigentes;
      // La fila muestra en solo lectura los mismos auditores que la auditoría simulada
      await simularGet(/\/plan-mejoramiento\/formulacion\/auditor\/[^/?]+\?(?!.*resumen)/, (data) =>
        Array.isArray(data)
          ? data.map((fila, i) => ({
              ...fila,
              // route.fetch no pasa por la simulación anterior: se repite el plan simulado
              plan_mejoramiento_id: fila.plan_mejoramiento_id ?? 'plan-simulado',
              ...(i === 0 ? { auditores_auditoria: [lider.nombre, apoyo.nombre] } : {}),
            }))
          : data,
      );
      await bandeja.abrir('Bandeja de Revisión y Dictamen de Planes');
      await simularGet(AUDITORES_DE_LA_AUDITORIA, () => [
        { auditor_id: lider.id_tercero, auditor_nombre: lider.nombre, auditor_lider: true, asignado: true, activo: true },
        { auditor_id: apoyo.id_tercero, auditor_nombre: apoyo.nombre, auditor_lider: false, asignado: true, activo: true },
      ]);

      await abrirModal();
      await expect(modal.getByText(/Se proponen por defecto los auditores asignados a la auditoría/)).toBeVisible();
      await expect(delPlan).toHaveText([lider.nombre, apoyo.nombre].map((n) => n.trim()));
      await expect(modal.getByText(/ya no tienen un rol de auditor vigente/)).toHaveCount(0);
      await capturarSeccionPlan('2 auditores propuestos desde la auditoría');
    });

    await test.step('la reasignación sigue disponible: quitar un propuesto y agregar otro auditor', async () => {
      test.skip(vigentes.length < 3, 'El ambiente no tiene al menos tres auditores con rol vigente.');
      const otro = vigentes[2];
      await modal.getByRole('button', { name: 'Eliminar auditor del plan' }).last().click();
      await expect(delPlan).toHaveCount(1);

      await modal.locator('app-search-selection mat-select').click();
      // El buscador del selector queda deshabilitado (ngx-mat-select-search); se elige en la lista
      await page.getByRole('option', { name: otro.nombre.trim(), exact: true }).first().click();
      await modal.getByRole('button', { name: 'Agregar auditor' }).click();
      await expect(delPlan).toHaveText([vigentes[0].nombre.trim(), otro.nombre.trim()]);
      await capturarSeccionPlan('3 reasignación antes de guardar');
      await cerrarSinGuardar();
    });

    expect(escriturasBloqueadas, 'la herencia se guarda solo al confirmar: aquí no hay escrituras').toEqual([]);
  },
);
