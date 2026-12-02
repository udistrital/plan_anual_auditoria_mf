/**
 * Plan de mejoramiento › Ver Plan › modales de la revisión del auditor (#906): dictamen de la acción,
 * aprobación del plan y devolución con observaciones.
 */
import { expect, type Locator, type Page } from '@playwright/test';
import { BasePage } from '../core/base.page';

/** Modal «Revisión y dictamen de la acción» (modal-observacion-accion). */
export class ModalDictamenAccion extends BasePage {
  readonly dialogo: Locator;
  readonly opcionConforme: Locator;
  readonly opcionNoConforme: Locator;
  readonly concepto: Locator;
  readonly contadorConcepto: Locator;
  readonly errorConcepto: Locator;
  readonly errorSentido: Locator;
  readonly botonRegistrar: Locator;
  readonly botonCancelar: Locator;
  readonly botonCerrar: Locator;

  constructor(page: Page) {
    super(page);
    this.dialogo = page.locator('mat-dialog-container').filter({ has: page.locator('app-modal-observacion-accion') });
    this.opcionConforme = this.dialogo.locator('mat-radio-button').filter({ hasText: 'Conforme / Aprobada' });
    this.opcionNoConforme = this.dialogo.locator('mat-radio-button').filter({ hasText: 'No conforme / Rechazada' });
    this.concepto = this.dialogo.getByRole('textbox', { name: /Concepto técnico del auditor/ });
    const campo = this.dialogo.locator('mat-form-field').filter({ has: page.locator('textarea.concepto') });
    this.contadorConcepto = campo.locator('mat-hint');
    this.errorConcepto = this.dialogo.getByText('El concepto técnico es obligatorio.');
    this.errorSentido = this.dialogo.getByText('Seleccione el sentido del dictamen.');
    this.botonRegistrar = this.dialogo.getByRole('button', { name: /Registrar dictamen/ });
    this.botonCancelar = this.dialogo.getByRole('button', { name: /Cancelar/ });
    this.botonCerrar = this.dialogo.getByRole('button', { name: /Cerrar/ });
  }

  async esperarAbierto() {
    await expect(this.dialogo).toBeVisible({ timeout: 30_000 });
    await expect(this.dialogo).toHaveClass(/mdc-dialog--open/);
    await expect(this.dialogo.locator('mat-spinner, mat-progress-spinner')).toHaveCount(0, { timeout: 30_000 });
  }

  /** ¿Está deshabilitada la opción (es el dictamen vigente de la acción)? */
  async opcionDeshabilitada(opcion: Locator): Promise<boolean> {
    return (await opcion.locator('input[type="radio"]').isDisabled());
  }

  async cerrar() {
    await (await this.botonCancelar.count() ? this.botonCancelar : this.botonCerrar).click();
    await expect(this.dialogo).toBeHidden();
  }
}

/** Modal «Confirmar aprobación del plan de mejoramiento» (modal-aprobacion-plan). */
export class ModalAprobacionPlan extends BasePage {
  readonly dialogo: Locator;
  readonly botonRegresar: Locator;
  readonly botonConfirmar: Locator;
  readonly conteo: Locator;

  constructor(page: Page) {
    super(page);
    this.dialogo = page.locator('mat-dialog-container').filter({ has: page.locator('app-modal-aprobacion-plan') });
    this.botonRegresar = this.dialogo.getByRole('button', { name: /Regresar a la revisión/ });
    this.botonConfirmar = this.dialogo.getByRole('button', { name: /Confirmar y aprobar plan/ });
    this.conteo = this.dialogo.locator('.resumen-conteo');
  }

  async esperarAbierto() {
    await expect(this.dialogo).toBeVisible({ timeout: 30_000 });
    await expect(this.dialogo.getByText('Confirmar aprobación del plan de mejoramiento')).toBeVisible();
  }
}

/** Modal «Devolver plan con observaciones» (modal-rechazo-plan). */
export class ModalDevolucionPlan extends BasePage {
  readonly dialogo: Locator;
  readonly motivo: Locator;
  readonly contador: Locator;
  readonly errorMotivo: Locator;
  readonly botonCancelar: Locator;
  readonly botonConfirmar: Locator;
  readonly aviso: Locator;

  constructor(page: Page) {
    super(page);
    this.dialogo = page.locator('mat-dialog-container').filter({ has: page.locator('app-modal-rechazo-plan') });
    this.motivo = this.dialogo.getByRole('textbox', { name: /Motivo de la devolución/ });
    this.contador = this.dialogo.locator('mat-hint');
    this.errorMotivo = this.dialogo.getByText('La observación de devolución es obligatoria.');
    this.botonCancelar = this.dialogo.getByRole('button', { name: /Cancelar/ });
    this.botonConfirmar = this.dialogo.getByRole('button', { name: /Confirmar devolución/ });
    this.aviso = this.dialogo.locator('.aviso');
  }

  async esperarAbierto() {
    await expect(this.dialogo).toBeVisible({ timeout: 30_000 });
    await expect(this.dialogo.getByText('Devolver plan con observaciones').first()).toBeVisible();
  }
}
