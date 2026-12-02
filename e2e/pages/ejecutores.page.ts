/**
 * Plan de mejoramiento › Ejecutores por dependencia (#941/#950) y modal de ejecutores del plan.
 * Rutas: /gestion-auditoria/plan-mejoramiento/ejecutor-dependencia[/asignar-ejecutor]
 */
import { expect, type Locator, type Page } from '@playwright/test';
import { BasePage } from '../core/base.page';

export const RUTA_EJECUTORES = '/gestion-auditoria/plan-mejoramiento/ejecutor-dependencia';

export class EjecutoresDependenciaPage extends BasePage {
  readonly titulo: Locator;
  readonly botonAsignar: Locator;
  readonly busqueda: Locator;
  readonly botonVerListadoCompleto: Locator;
  readonly paneles: Locator;
  readonly sinResultados: Locator;
  readonly botonesQuitar: Locator;
  /** «Asignar» y «Ver planes» en la cabecera de cada panel de dependencia. */
  readonly botonesAsignarPanel: Locator;
  readonly botonesVerPlanes: Locator;

  constructor(page: Page) {
    super(page);
    this.titulo = page.getByRole('heading', { name: 'Asignación de Ejecutor por Dependencia' });
    this.botonAsignar = page.getByRole('button', { name: /Asignar Ejecutor/ });
    this.busqueda = page.getByLabel('Nombre o código de la dependencia');
    this.botonVerListadoCompleto = page.getByRole('button', { name: /Ver listado completo/ });
    this.paneles = page.locator('mat-expansion-panel');
    this.sinResultados = page.getByText('No se encontraron dependencias con ejecutor asignado.');
    this.botonesAsignarPanel = page.locator('mat-expansion-panel-header').getByRole('button', { name: 'Asignar', exact: true });
    this.botonesVerPlanes = page.locator('mat-expansion-panel-header').getByRole('button', { name: 'Ver planes', exact: true });
    this.botonesQuitar = page.locator('button[mattooltip="Quitar ejecutor y remover rol"]');
  }

  /** Abre el listado y espera paneles de dependencia o el aviso de vacío. */
  async abrir() {
    await this.abrirRuta(RUTA_EJECUTORES, this.titulo);
    await expect(this.paneles.first().or(this.sinResultados)).toBeVisible({ timeout: 60_000 });
  }
}

/** Modal de ejecutores del plan: «Asignación de ejecutores al plan» (editable) o «Ejecutores del plan» (solo lectura). */
export class ModalEjecutoresPlan extends BasePage {
  readonly dialogo: Locator;

  constructor(page: Page) {
    super(page);
    this.dialogo = page.locator('mat-dialog-container').filter({ has: page.locator('app-modal-asignar-ejecutores-plan') });
  }

  async esperarAbierto(titulo: string) {
    await expect(this.dialogo).toBeVisible({ timeout: 30_000 });
    await expect(this.dialogo.getByText(titulo).first()).toBeVisible();
    await expect(this.dialogo.locator('mat-spinner, mat-progress-spinner')).toHaveCount(0, { timeout: 60_000 });
  }
}
