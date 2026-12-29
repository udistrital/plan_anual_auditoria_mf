/**
 * Panel «Confirmación y firma de las dependencias» de Registrar plan y Ver plan (#979). Reemplaza el botón
 * «Enviar a auditor»: cada dependencia confirma sus acciones y, con la última, el MID genera el documento
 * (internas) o envía el plan al auditor (externas). Con hallazgos remitidos sin formulación terminada el
 * panel avisa y deshabilita confirmar y enviar (#987).
 *
 * Locators por CSS dentro del panel: tras una alerta con un modal cerrado el <main> del root queda
 * aria-hidden y getByRole no encuentra los botones.
 */
import type { Locator, Page } from '@playwright/test';

export class PanelFirmaPlan {
  readonly raiz: Locator;
  readonly avisos: Locator;
  /** Aviso de remitidos pendientes (#987) */
  readonly avisoRemitidos: Locator;
  readonly botonConfirmar: Locator;
  readonly botonQuitarConfirmacion: Locator;
  readonly botonGenerar: Locator;
  readonly botonEnviarExterna: Locator;
  readonly botonFirmar: Locator;

  constructor(page: Page) {
    this.raiz = page.locator('app-panel-firma-plan');
    this.avisos = this.raiz.locator('.aviso');
    this.avisoRemitidos = this.avisos.filter({ hasText: 'sin formulación terminada' });
    this.botonConfirmar = this.raiz.locator('button', { hasText: 'Confirmar acciones' });
    this.botonQuitarConfirmacion = this.raiz.locator('button', { hasText: 'Quitar confirmación' });
    this.botonGenerar = this.raiz.locator('button', { hasText: 'Generar documento' });
    this.botonEnviarExterna = this.raiz.locator('button', { hasText: 'Enviar al auditor' });
    this.botonFirmar = this.raiz.locator('button', { hasText: 'Firmar' });
  }

  /** Fila de una dependencia en la tabla del panel */
  filaDependencia(nombre: string): Locator {
    return this.raiz.locator('tbody tr').filter({ hasText: nombre });
  }
}
