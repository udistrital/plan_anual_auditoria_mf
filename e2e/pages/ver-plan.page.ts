/**
 * Plan de mejoramiento › Ver Plan (ver-plan + tabla-hallazgos en vista de dictamen), #906 y #959.
 * Ruta: /gestion-auditoria/plan-mejoramiento/ver-plan/:auditoriaId
 */
import { expect, type Locator, type Page } from '@playwright/test';
import { BasePage } from '../core/base.page';

export const RUTA_VER_PLAN = '/gestion-auditoria/plan-mejoramiento/ver-plan';

export class VerPlanPage extends BasePage {
  /** «Ver Plan de Mejoramiento» o «Revisión y Evaluación del Plan de Mejoramiento» (auditor en revisión). */
  readonly titulo: Locator;
  readonly filasHallazgo: Locator;
  readonly botonExportarMatriz: Locator;
  /** Inicio del plan y el botón con el que la Jefatura OCI lo modifica (#959). */
  readonly inicioDelPlan: Locator;
  readonly botonModificarInicio: Locator;

  constructor(page: Page) {
    super(page);
    this.titulo = page.getByRole('heading', { name: /(Ver Plan|Revisión y Evaluación del Plan) de Mejoramiento|Revisión y Evaluación del Plan de Mejoramiento/ });
    this.filasHallazgo = page.locator('tr.mat-mdc-row').filter({ has: page.locator('td[colspan]') });
    this.botonExportarMatriz = page.getByRole('button', { name: /Exportar matriz/ });
    this.inicioDelPlan = page.locator('.dato').filter({ has: page.getByText('Inicio del plan', { exact: true }) });
    this.botonModificarInicio = page.getByRole('button', { name: 'Modificar fecha de inicio del plan' });
  }

  async abrir(auditoriaId: string) {
    await this.abrirRuta(`${RUTA_VER_PLAN}/${auditoriaId}`, this.titulo);
    await expect(this.filasHallazgo.first()).toBeVisible({ timeout: 60_000 });
  }

  /** Abre el modal de la fecha de inicio (solo la Jefatura OCI ve el botón). */
  async abrirModificarInicio(): Promise<ModalFechaInicioDialog> {
    await this.botonModificarInicio.click();
    const modal = new ModalFechaInicioDialog(this.page);
    await expect(modal.dialogo).toBeVisible();
    return modal;
  }
}

export class ModalFechaInicioDialog extends BasePage {
  readonly dialogo: Locator;
  readonly fecha: Locator;
  readonly botonGuardar: Locator;
  readonly botonCancelar: Locator;

  constructor(page: Page) {
    super(page);
    this.dialogo = page.locator('mat-dialog-container').filter({ has: page.locator('app-modal-fecha-inicio-plan') });
    this.fecha = this.dialogo.getByRole('textbox', { name: /Nueva fecha de inicio del plan/ });
    this.botonGuardar = this.dialogo.getByRole('button', { name: /Guardar nueva fecha/ });
    this.botonCancelar = this.dialogo.getByRole('button', { name: /No, regresar/ });
  }

  /** Abre el calendario y devuelve cuántos días del mes están deshabilitados (fines de semana y festivos). */
  async diasDeshabilitados(): Promise<number> {
    await this.dialogo.getByRole('button', { name: /Open calendar|Abrir calendario/i }).click();
    await expect(this.page.locator('mat-calendar')).toBeVisible();
    return this.page.locator('.mat-calendar-body-cell[aria-disabled="true"]').count();
  }

  /** Con el calendario abierto, elige el último día hábil del mes que se ve; el calendario se cierra al elegir. */
  async elegirUltimoDiaHabil() {
    await this.page.locator('.mat-calendar-body-cell:not([aria-disabled="true"])').last().click();
    await expect(this.page.locator('mat-calendar')).toBeHidden();
  }
}
