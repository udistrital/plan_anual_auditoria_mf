/**
 * Planeación › Auditorías internas › Revisar Auditoría (revision-documentos): el Jefe OCI y el auditado revisan los documentos
 * del programa de trabajo y aprueban, rechazan o cargan la carta firmada.
 * Ruta: /gestion-auditoria/planeacion/auditorias-internas/revision-documentos/:auditoriaId
 */
import { expect, type Locator, type Page } from '@playwright/test';
import { BasePage } from '../core/base.page';

export class RevisionDocumentosPage extends BasePage {
  readonly barraAcciones: Locator;
  readonly botonRechazar: Locator;

  constructor(page: Page) {
    super(page);
    // Por CSS: tras alertas con diálogos el root deja aria-hidden y getByRole no encuentra los botones
    this.barraAcciones = page.locator('.sui-barra-acciones');
    this.botonRechazar = this.barraAcciones.locator('button', { hasText: 'Rechazar Auditoría' });
  }

  async esperarCarga() {
    await expect(this.barraAcciones).toBeVisible({ timeout: 90_000 });
  }

  /** Botones de acción visibles (el texto depende del rol: aprobar, firmar/cargar carta…). */
  async textosDeAcciones(): Promise<string[]> {
    return (await this.barraAcciones.locator('button').allInnerTexts()).map((t) => t.replace(/\s+/g, ' ').replace(/^\S+\s/, '').trim());
  }

  /** Botón principal (el que no es «Rechazar Auditoría»): aprobar, o cargar/firmar la carta del auditado. */
  get botonPrincipal(): Locator {
    return this.barraAcciones.locator('button.mat-mdc-raised-button').first();
  }

  /** Diálogo de documentos (Firmar Documentos / Firmar Carta / Cargar Carta Firmada). */
  get dialogoDocumentos(): Locator {
    return this.page.locator('mat-dialog-container').filter({ has: this.page.locator('button', { hasText: /Aplicar Firma Electrónica|Cargar|Descargar/ }) });
  }

  /** Aplica la firma electrónica (real) al documento del diálogo abierto; las alertas las atiende quien llama. */
  async aplicarFirmaElectronica() {
    const dialogo = this.page.locator('mat-dialog-container').last();
    await expect(dialogo).toBeVisible({ timeout: 60_000 });
    await dialogo.locator('button', { hasText: 'Aplicar Firma Electrónica' }).filter({ visible: true }).first().click();
  }
}
