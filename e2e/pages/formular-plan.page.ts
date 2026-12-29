/**
 * Plan de mejoramiento › Formulación de planes › Registrar plan (registrar-plan + tabla-hallazgos) y el modal
 * de la acción (modal-registrar-accion), #905 y #947.
 * Ruta: /gestion-auditoria/plan-mejoramiento/registrar-plan/:auditoriaId
 */
import { expect, type Locator, type Page, type Response } from '@playwright/test';
import { BasePage } from '../core/base.page';
import { PanelFirmaPlan } from './panel-firma-plan.page';

export const RUTA_REGISTRAR_PLAN = '/gestion-auditoria/plan-mejoramiento/registrar-plan';

export class FormularPlanPage extends BasePage {
  readonly titulo: Locator;
  /** Filas de hallazgo (fila de grupo: una sola celda que ocupa toda la tabla). */
  readonly filasHallazgo: Locator;
  /** Filas de acción (las que tienen celda de la columna Causa). */
  readonly filasAccion: Locator;
  /** Select de la fuente del plan (tarjeta «Información del plan»; #959). */
  readonly selectFuente: Locator;
  /** Encabezado: chip del estado, auditor asignado y botón de ejecutores. */
  readonly chipEstado: Locator;
  readonly metadatos: Locator;
  readonly botonAsignarEjecutores: Locator;
  /** «Estado de cumplimiento de formulación»: porcentaje, hallazgos formulados / pendientes y plazo. */
  readonly avance: Locator;
  readonly valorAvance: Locator;
  readonly contadores: Locator;
  /** Barra inferior fija (solo en modo edición). */
  readonly mensajeBarra: Locator;
  readonly botonVistaPrevia: Locator;
  readonly botonGuardarBorrador: Locator;
  /** Panel de confirmación y firma por dependencia (#979): reemplaza el botón «Enviar a auditor». */
  readonly panel: PanelFirmaPlan;
  readonly botonExportarMatriz: Locator;
  readonly botonFormularPrimeraAccion: Locator;
  /** Paginador de la tabla (paginación por hallazgo, 5/10/20). */
  readonly paginador: Locator;

  constructor(page: Page) {
    super(page);
    this.chipEstado = page.locator('.encabezado-plan .chip-estado');
    this.metadatos = page.locator('.encabezado-plan .metadatos');
    this.botonAsignarEjecutores = page.getByRole('button', { name: /Asignar ejecutores/ });
    this.avance = page.locator('.avance');
    this.valorAvance = page.locator('.avance .valor-avance');
    this.contadores = page.locator('.avance .contadores');
    this.mensajeBarra = page.locator('.barra-acciones .mensaje-revision span');
    this.botonVistaPrevia = page.getByRole('button', { name: /Vista previa/ });
    this.botonGuardarBorrador = page.getByRole('button', { name: /Guardar borrador/ });
    this.panel = new PanelFirmaPlan(page);
    this.botonExportarMatriz = page.getByRole('button', { name: /Exportar matriz/ });
    this.botonFormularPrimeraAccion = page.getByRole('button', { name: /Formular primera acción/ });
    this.paginador = page.locator('mat-paginator[aria-label="Paginación de hallazgos"]');
    // Modo edición: el título cambia a «Ver Plan de Mejoramiento» si el plan no es editable
    this.titulo = page.getByRole('heading', { name: 'Editar Plan de Mejoramiento', level: 2 });
    this.filasHallazgo = page.locator('tr.mat-mdc-row').filter({ has: page.locator('td[colspan]') });
    this.filasAccion = page
      .locator('tr.mat-mdc-row')
      .filter({ has: page.locator('td.mat-column-causa'), hasNot: page.locator('td[colspan]') });
    // desde #979 la tarjeta tiene tres campos .campo-fuente (Fuente, inicio y fin del plan): solo el del select
    this.selectFuente = page.locator('mat-form-field.campo-fuente mat-select');
  }

  /**
   * Abre Registrar plan en modo edición. Desde #987 la tabla espera el alcance del auditado y los hallazgos remitidos (MID):
   * si el MID los responde con error, el plan queda en solo lectura y el título no aparece; el error lo dice.
   */
  async abrir(auditoriaId: string) {
    const fallos: string[] = [];
    const vigilar = (r: Response) => {
      if (r.status() >= 400 && /plan-mejoramiento\/alcance\/auditado\/|hallazgo-remision\/formulacion/.test(r.url())) fallos.push(`${r.status()} ${new URL(r.url()).pathname}`);
    };
    this.page.on('response', vigilar);
    try {
      await this.abrirRuta(`${RUTA_REGISTRAR_PLAN}/${auditoriaId}`, this.titulo);
    } catch (error) {
      if (fallos.length) {
        throw new Error(`Registrar plan quedó en solo lectura: el MID respondió con error al alcance o a los remitidos (${fallos.join('; ')}). ¿Está arriba el MID con las rutas de #987 y el MF apunta a él?`, { cause: error });
      }
      throw error;
    } finally {
      this.page.off('response', vigilar);
    }
    await expect(this.filasHallazgo.first()).toBeVisible({ timeout: 60_000 });
  }

  /** Expande el hallazgo solo si está cerrado (ícono «add»); si ya está abierto no lo toca. */
  async asegurarExpandido(fila: Locator) {
    if ((await fila.locator('.icono-grupo').innerText()).trim() === 'add') await this.expandirHallazgo(fila);
  }

  /** Fila del hallazgo cuyo texto incluye ese título. */
  filaHallazgo(titulo: string): Locator {
    return this.filasHallazgo.filter({ hasText: titulo });
  }

  /**
   * Chip del hallazgo remitido (#987). En el origen: «Remitido a <dependencia> · N acción(es) · En formulación/Terminado»;
   * en el destino: «Remitido · En formulación» o «Formulación terminada».
   */
  chipRemitido(fila: Locator): Locator {
    return fila.locator('.estado-remitido');
  }

  /** Chip «Pendiente de aceptación» del destino, mientras no responde la remisión (#987). */
  chipPendienteAceptacion(fila: Locator): Locator {
    return fila.locator('.estado-pendiente-aceptacion');
  }

  /** Causa que muestra la tabla en una fila de acción. */
  causaEnFila(fila: Locator): Locator {
    return fila.locator('td.mat-column-causa');
  }

  /** Expande el hallazgo (clic en su número) si tiene acciones y aún no se ven. */
  async expandirHallazgo(fila: Locator) {
    const antes = await this.filasAccion.count();
    await fila.locator('span[style*="cursor"]').first().click();
    await expect.poll(() => this.filasAccion.count()).not.toBe(antes);
  }

  /**
   * Menú de utilidades del hallazgo (Agregar Acción, Remitir Hallazgo, Histórico de Remisiones).
   * El botón solo tiene el ícono more_vert, sin nombre accesible: se ubica por CSS dentro de la fila.
   */
  async abrirAgregarAccion(fila: Locator): Promise<ModalAccionDialog> {
    await fila.locator('button[mat-icon-button]').last().click();
    await this.page.getByRole('menuitem', { name: /Agregar Acción/ }).click();
    const modal = new ModalAccionDialog(this.page);
    await modal.esperarAbierto();
    return modal;
  }

  /** Abre el menú con ese botón, lee el texto de sus opciones (sin el nombre del ícono) y lo cierra con Escape. */
  private async leerMenu(boton: Locator): Promise<string[]> {
    await boton.click();
    const opciones = this.page.getByRole('menuitem');
    await expect(opciones.first()).toBeVisible();
    const textos = (await opciones.allInnerTexts()).map((t) => t.replace(/^[a-z_]+\s+/, '').replace(/\s+/g, ' ').trim());
    await this.page.keyboard.press('Escape');
    await expect(opciones).toHaveCount(0);
    return textos;
  }

  /** Opciones del menú de utilidades de un hallazgo (Agregar Acción, Remitir Hallazgo, Histórico de Remisiones). */
  opcionesMenuHallazgo(fila: Locator): Promise<string[]> {
    return this.leerMenu(fila.locator('button[mat-icon-button]').last());
  }

  /** Opciones del menú de una fila de acción (Editar Acción, Eliminar Acción, Ver observaciones). */
  opcionesMenuAccion(fila: Locator): Promise<string[]> {
    return this.leerMenu(fila.locator('td.mat-column-acciones button'));
  }

  /** Elige una opción del menú de utilidades del hallazgo (el modal que abre lo maneja quien llama). */
  async elegirOpcionHallazgo(fila: Locator, opcion: RegExp) {
    await fila.locator('button[mat-icon-button]').last().click();
    await this.page.getByRole('menuitem', { name: opcion }).click();
  }

  /** Elige una opción del menú de una fila de acción. */
  async elegirOpcionAccion(fila: Locator, opcion: RegExp) {
    await fila.locator('td.mat-column-acciones button').click();
    await this.page.getByRole('menuitem', { name: opcion }).click();
  }

  /** Menú de la fila de acción → Editar Acción (mismo caso: botón solo con ícono). */
  async abrirEditarAccion(fila: Locator): Promise<ModalAccionDialog> {
    await fila.locator('td.mat-column-acciones button').click();
    await this.page.getByRole('menuitem', { name: /Editar Acción/ }).click();
    const modal = new ModalAccionDialog(this.page);
    await modal.esperarAbierto();
    return modal;
  }
}

export class ModalAccionDialog extends BasePage {
  readonly dialogo: Locator;
  readonly causa: Locator;
  readonly contadorCausa: Locator;
  readonly errorCausa: Locator;
  readonly botonGuardar: Locator;
  readonly botonDescartar: Locator;
  /** Select múltiple de dependencias líderes de la sección 4 (#947) */
  readonly selectLideres: Locator;
  readonly errorLider: Locator;
  readonly apoyoNo: Locator;
  readonly apoyoSi: Locator;
  /** Selector y botón para vincular dependencias de apoyo (solo con «Sí») */
  readonly selectorApoyo: Locator;
  readonly botonVincular: Locator;
  readonly chipsApoyo: Locator;
  readonly estadoFormulario: Locator;
  /** Bloque «Hallazgo N» + título (o descripción de respaldo) de la sección 1 (#959). */
  readonly textoHallazgo: Locator;
  /** Inicio del plan (solo lectura) y fecha límite de ejecución (editable, 12 meses como máximo), #959. */
  readonly fechaInicio: Locator;
  readonly fechaLimite: Locator;

  constructor(page: Page) {
    super(page);
    this.dialogo = page.locator('mat-dialog-container').filter({ has: page.locator('app-modal-registrar-accion') });
    this.causa = this.dialogo.getByRole('textbox', { name: /Causa del hallazgo/ });
    // `has` se resuelve dentro del campo: va un locator relativo, no this.causa (que empieza en el diálogo)
    const campoCausa = this.dialogo
      .locator('mat-form-field')
      .filter({ has: page.getByRole('textbox', { name: /Causa del hallazgo/ }) });
    this.contadorCausa = campoCausa.locator('mat-hint').filter({ hasText: /\/\s*\d+/ });
    this.errorCausa = campoCausa.locator('mat-error');
    this.botonGuardar = this.dialogo.getByRole('button', { name: /Guardar acción/ });
    this.botonDescartar = this.dialogo.getByRole('button', { name: /Descartar/ });
    this.selectLideres = this.dialogo.getByRole('combobox', { name: /Dependencias líderes/ });
    this.errorLider = this.dialogo.getByText('Seleccione al menos una dependencia líder.');
    const grupoApoyo = this.dialogo.getByRole('radiogroup', { name: /Vincular dependencias corresponsables/ });
    this.apoyoNo = grupoApoyo.getByRole('radio', { name: 'No' });
    this.apoyoSi = grupoApoyo.getByRole('radio', { name: 'Sí' });
    this.selectorApoyo = this.dialogo.locator('app-search-selection');
    this.botonVincular = this.dialogo.getByRole('button', { name: /Vincular dependencia/ });
    this.chipsApoyo = this.dialogo.locator('.chip-dependencia');
    this.estadoFormulario = this.dialogo.locator('.estado-formulario');
    this.textoHallazgo = this.dialogo.locator('.seccion-cuerpo .hallazgo').first();
    this.fechaInicio = this.dialogo.getByRole('textbox', { name: 'Fecha inicio' });
    this.fechaLimite = this.dialogo.getByRole('textbox', { name: /Fecha límite de ejecución/ });
  }

  /**
   * Abre el select de líderes y devuelve sus opciones con su estado; lo cierra con Escape.
   * El panel de Material se abre fuera del diálogo (overlay), por eso las opciones se buscan en la página.
   */
  /** Abre el select de líderes: vacío, su etiqueta de Material lo tapa, así que se hace clic en el campo. */
  private async abrirSelectLideres() {
    await this.dialogo
      .locator('mat-form-field')
      .filter({ has: this.page.getByRole('combobox', { name: /Dependencias líderes/ }) })
      .click();
  }

  async opcionesLideres(): Promise<{ nombre: string; seleccionada: boolean }[]> {
    await this.abrirSelectLideres();
    const opciones = this.page.getByRole('option');
    await expect(opciones.first()).toBeVisible();
    const lista = await opciones.evaluateAll((els) =>
      els.map((e) => ({ nombre: (e.textContent ?? '').trim(), seleccionada: e.getAttribute('aria-selected') === 'true' })),
    );
    await this.page.keyboard.press('Escape');
    await expect(opciones).toHaveCount(0);
    return lista;
  }

  /** Marca o desmarca en el select de líderes las dependencias indicadas (en una sola apertura). */
  async alternarLideres(nombres: string[]) {
    await this.abrirSelectLideres();
    for (const nombre of nombres) await this.page.getByRole('option', { name: nombre, exact: true }).click();
    await this.page.keyboard.press('Escape');
    await expect(this.page.getByRole('option')).toHaveCount(0);
  }

  async esperarAbierto() {
    await expect(this.causa).toBeVisible({ timeout: 30_000 });
    // Fin de la animación de apertura (Material agrega mdc-dialog--open) y de la carga de dependencias
    await expect(this.dialogo).toHaveClass(/mdc-dialog--open/);
    await expect(this.dialogo.locator('mat-spinner, mat-progress-spinner')).toHaveCount(0, { timeout: 30_000 });
    // Las dependencias (Oikos) llegan después de abrir: hasta entonces la sección 4 dice «Cargando dependencias…»
    await expect(this.dialogo.getByText('Cargando dependencias…')).toHaveCount(0, { timeout: 60_000 });
  }

  async escribirCausa(texto: string) {
    await this.causa.fill(texto);
  }

  /**
   * Llena lo obligatorio de la acción: causa, tipo (el primero) y acción planteada. La fecha límite ya viene con un
   * valor por defecto y, con una sola dependencia candidata, la líder queda elegida. No guarda.
   */
  async llenarObligatorios(causa: string, accionPlanteada: string) {
    await this.causa.fill(causa);
    await this.dialogo.locator('mat-radio-group[formcontrolname="tipoAccion"] mat-radio-button').first().click();
    await this.dialogo.getByRole('textbox', { name: /Acción planteada/ }).fill(accionPlanteada);
  }

  async descartar() {
    await this.botonDescartar.click();
    await expect(this.dialogo).toBeHidden();
  }
}
