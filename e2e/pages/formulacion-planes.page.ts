/**
 * Plan de mejoramiento › Formulación de planes (#907): bandeja por rol. Auditado: «Registro de Planes de
 * Mejoramiento»; auditor, auditor experto y Jefe OCI: «Bandeja de Revisión y Dictamen de Planes».
 * Ruta: /gestion-auditoria/plan-mejoramiento/formulacion-planes
 */
import { expect, type Locator, type Page } from '@playwright/test';
import { BasePage } from '../core/base.page';

export const RUTA_FORMULACION_PLANES = '/gestion-auditoria/plan-mejoramiento/formulacion-planes';

/** GET del listado del MID (no el resumen): .../formulacion/auditado/<persona>/<cargo> o .../formulacion/auditor/<persona>. */
export const GET_LISTADO_FORMULACION = /\/plan-mejoramiento\/formulacion\/(auditado|auditor)\/(?!resumen(\/|\?|$))[^?]+(\?|$)/;
/** GET del resumen de indicadores del listado: .../formulacion/auditado/resumen/<persona>/<cargo> o .../formulacion/auditor/resumen/<persona>. */
export const GET_RESUMEN_FORMULACION = /\/plan-mejoramiento\/formulacion\/(auditado|auditor)\/resumen\/[^?]+$/;

export class FormulacionPlanesPage extends BasePage {
  readonly etiqueta: Locator;
  readonly botonFlujo: Locator;
  readonly indicadores: Locator;
  readonly chipsAccesoRapido: Locator;
  readonly campoVigencia: Locator;
  readonly campoTipo: Locator;
  readonly campoEstado: Locator;
  readonly busqueda: Locator;
  readonly botonLimpiar: Locator;
  readonly totalRegistros: Locator;
  readonly filas: Locator;
  readonly sinResultados: Locator;
  readonly paginador: Locator;

  constructor(page: Page) {
    super(page);
    this.etiqueta = page.locator('.descripcion-vista .estado-chip');
    this.botonFlujo = page.getByRole('button', { name: /Flujo del plan/ });
    this.indicadores = page.locator('app-tarjeta-indicador');
    this.chipsAccesoRapido = page.locator('.acceso-rapido .chip-acceso');
    this.campoVigencia = page.locator('mat-form-field').filter({ hasText: 'Vigencia' }).locator('mat-select');
    this.campoTipo = page.locator('mat-form-field').filter({ hasText: 'Tipo de Evaluación' }).locator('mat-select');
    this.campoEstado = page.locator('mat-form-field').filter({ hasText: 'Estado Plan' }).locator('mat-select');
    this.busqueda = page.getByPlaceholder('Buscar por proceso, facultad o área...');
    this.botonLimpiar = page.getByRole('button', { name: /Limpiar filtros/ });
    this.totalRegistros = page.locator('.titulo-con-contador .estado-chip');
    this.filas = page.locator('table.tabla-auditorias tr.mat-mdc-row').filter({ hasNot: page.locator('.estado-vacio') });
    this.sinResultados = page.getByText('No se encontraron auditorías con los filtros aplicados.');
    this.paginador = page.locator('mat-paginator');
  }

  /** Abre la bandeja del rol y espera el primer listado: filas o el aviso de vacío. */
  async abrir(titulo: string | RegExp) {
    const listado = this.page.waitForResponse(
      (r) => r.request().method() === 'GET' && GET_LISTADO_FORMULACION.test(new URL(r.url()).pathname + new URL(r.url()).search),
      { timeout: 90_000 },
    );
    // los chips y los indicadores muestran su cuenta cuando llega el resumen: se espera junto con el listado
    const resumen = this.page.waitForResponse(
      (r) => r.request().method() === 'GET' && GET_RESUMEN_FORMULACION.test(new URL(r.url()).pathname),
      { timeout: 90_000 },
    );
    await this.abrirRuta(RUTA_FORMULACION_PLANES, this.page.getByRole('heading', { name: titulo }));
    await Promise.all([listado, resumen]);
    await expect(this.filas.first().or(this.sinResultados)).toBeVisible({ timeout: 60_000 });
  }

  /** Abre la bandeja y cambia a otra vigencia (la del E2E); espera el listado nuevo. */
  async abrirConVigencia(titulo: string | RegExp, vigencia: string) {
    await this.abrir(titulo);
    const listado = this.page.waitForResponse(
      (r) => r.request().method() === 'GET' && GET_LISTADO_FORMULACION.test(new URL(r.url()).pathname + new URL(r.url()).search),
      { timeout: 90_000 },
    );
    await this.campoVigencia.click();
    await this.page.getByRole('option', { name: vigencia, exact: true }).click();
    await listado;
    await expect(this.filas.first().or(this.sinResultados)).toBeVisible({ timeout: 60_000 });
  }

  /** Valor numérico de la tarjeta de indicador con ese título. */
  async valorIndicador(titulo: string | RegExp): Promise<number> {
    const tarjeta = this.indicadores.filter({ hasText: titulo });
    await expect(tarjeta).toBeVisible();
    const texto = await tarjeta.innerText();
    return Number((texto.match(/\d+/) ?? ['NaN'])[0]);
  }

  /** Número que el chip de acceso rápido muestra entre paréntesis (undefined si no lo trae). */
  async cuentaChip(nombre: RegExp): Promise<number | undefined> {
    const texto = await this.chipsAccesoRapido.filter({ hasText: nombre }).first().innerText();
    const m = texto.match(/\((\d+)\)/);
    return m ? Number(m[1]) : undefined;
  }

  /** Opciones del menú de la fila (sin el nombre del ícono); lo cierra con Escape. */
  async opcionesMenuFila(fila: Locator): Promise<string[]> {
    await fila.locator('td.mat-column-acciones button[mat-icon-button]').click();
    const opciones = this.page.getByRole('menuitem');
    await expect(opciones.first()).toBeVisible();
    const textos = (await opciones.allInnerTexts()).map((t) => t.replace(/^[a-z_]+\s+/, '').replace(/\s+/g, ' ').trim());
    await this.page.keyboard.press('Escape');
    await expect(opciones).toHaveCount(0);
    return textos;
  }

  /** Elige una opción del menú de la fila. */
  async elegirOpcionFila(fila: Locator, opcion: RegExp) {
    await fila.locator('td.mat-column-acciones button[mat-icon-button]').click();
    await this.page.getByRole('menuitem', { name: opcion }).click();
  }

  /** Modal «Flujo del plan»: título y pasos. */
  async abrirFlujo(titulo: string): Promise<Locator> {
    await this.botonFlujo.click();
    const modal = this.page.locator('mat-dialog-container').last();
    await expect(modal.getByText(titulo)).toBeVisible();
    return modal;
  }
}
