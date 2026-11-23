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

  constructor(page: Page) {
    super(page);
    this.titulo = page.getByRole('heading', { name: /(Ver Plan|Revisión y Evaluación del Plan) de Mejoramiento|Revisión y Evaluación del Plan de Mejoramiento/ });
    this.filasHallazgo = page.locator('tr.mat-mdc-row').filter({ has: page.locator('td[colspan]') });
    this.botonExportarMatriz = page.getByRole('button', { name: /Exportar matriz/ });
  }

  async abrir(auditoriaId: string) {
    await this.abrirRuta(`${RUTA_VER_PLAN}/${auditoriaId}`, this.titulo);
    await expect(this.filasHallazgo.first()).toBeVisible({ timeout: 60_000 });
  }
}
