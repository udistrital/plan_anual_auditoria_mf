/**
 * Planeación y Ejecución › Auditorías internas (auditorias-internas + tabla-auditorias-internas: las
 * dos fases tienen la misma pantalla de listado por vigencia) y el informe de Ejecución
 * (editar-informe: stepper de 4 pasos; el 4 es el resumen de hallazgos, resumen-hallazgos).
 * Rutas: /gestion-auditoria/<fase>/auditorias-internas y .../ejecucion/auditorias-internas/editar-informe/:id
 */
import { expect, type Locator, type Page } from '@playwright/test';
import { BasePage } from '../core/base.page';

export type FaseAuditoriasInternas = 'planeacion' | 'ejecucion' | 'planeacion-seguimiento';

export class AuditoriasInternasPage extends BasePage {
  readonly selectorVigencia: Locator;
  readonly tabla: Locator;
  readonly filas: Locator;
  readonly menuAcciones: Locator;

  constructor(page: Page, private readonly fase: FaseAuditoriasInternas) {
    super(page);
    this.selectorVigencia = page.getByRole('combobox', { name: 'Seleccione una vigencia:' });
    // El seguimiento de Planeación tiene su propia ruta y tabla, con las mismas filas y acciones
    this.tabla = page.locator(fase === 'planeacion-seguimiento' ? 'app-tabla-seguimiento table' : 'app-tabla-auditorias-internas table').first();
    this.filas = this.tabla.locator('tbody tr, tr[mat-row]');
    this.menuAcciones = page.getByRole('menu');
  }

  async abrir() {
    const ruta = this.fase === 'planeacion-seguimiento' ? 'planeacion/seguimiento' : `${this.fase}/auditorias-internas`;
    await this.abrirRuta(`/gestion-auditoria/${ruta}`, this.selectorVigencia);
  }

  async elegirVigencia(vigencia: string) {
    await this.selectorVigencia.click();
    await this.page.getByRole('option', { name: vigencia, exact: true }).click();
  }

  /** Fila de la auditoría por su título (la tabla no muestra el consecutivo OCI). */
  filaAuditoria(texto: string | RegExp): Locator {
    return this.filas.filter({ hasText: texto }).first();
  }

  /** Abre el menú de la fila y devuelve los nombres de sus acciones. */
  async abrirAcciones(fila: Locator): Promise<string[]> {
    await fila.locator('td:last-child button').click();
    await expect(this.menuAcciones).toBeVisible();
    return (await this.menuAcciones.getByRole('menuitem').allInnerTexts()).map((t) => t.split('\n').pop()!.trim());
  }

  /** Cierra el menú de acciones sin elegir nada. */
  async cerrarAcciones() {
    await this.page.keyboard.press('Escape');
    await expect(this.menuAcciones).toBeHidden();
  }

  /** Abre el menú de la fila y elige la acción ("Ver Preinforme", "Iniciar Ejecución", …). */
  async accion(fila: Locator, nombre: string) {
    await this.abrirAcciones(fila);
    await this.menuAcciones.getByRole('menuitem', { name: new RegExp(`${nombre}$`) }).click();
  }
}

export class InformeAuditoriaPage extends BasePage {
  readonly stepper: Locator;
  readonly pasoAspectos: Locator;
  readonly aspectos: Locator;
  readonly temas: Locator;
  readonly botonGuardarAspectos: Locator;
  readonly pasoResumen: Locator;
  readonly tablaResumen: Locator;
  readonly encabezadosResumen: Locator;
  readonly filasResumen: Locator;

  constructor(page: Page) {
    super(page);
    this.stepper = page.locator('mat-stepper, mat-horizontal-stepper, mat-vertical-stepper').first();
    this.pasoAspectos = page.getByRole('tab', { name: /Aspectos Evaluados/ });
    this.aspectos = page.locator('app-aspectos-evaluados');
    // Cada tema es un nodo del árbol de aspecto-evaluados (no tiene nombre accesible propio)
    this.temas = this.aspectos.locator('.tree > .tree-node');
    this.botonGuardarAspectos = page.getByRole('button', { name: 'Guardar', exact: true });
    this.pasoResumen = page.getByRole('tab', { name: /Resumen de Hallazgos/ });
    this.tablaResumen = page.locator('app-resumen-hallazgos table');
    this.encabezadosResumen = this.tablaResumen.getByRole('columnheader');
    this.filasResumen = this.tablaResumen.locator('tr[mat-row]');
  }

  async esperarCarga() {
    await expect(this.page).toHaveURL(/\/ejecucion\/auditorias-internas\/editar-informe\//, { timeout: 60_000 });
    await expect(this.pasoResumen).toBeVisible({ timeout: 60_000 });
  }

  async irAAspectos() {
    await this.pasoAspectos.click();
    await expect(this.aspectos).toBeVisible({ timeout: 60_000 });
  }

  /** "Guardar" del paso 3, aceptando la confirmación ("¿Está seguro(a) de guardar la información?"). */
  async guardarAspectos() {
    await this.botonGuardarAspectos.click();
    expect(await this.textoAlerta()).toContain('¿Está seguro(a) de guardar la información?');
    await this.confirmarAlerta();
  }

  /** "Guardar y continuar" del paso 3, aceptando la confirmación. */
  async guardarYContinuarAspectos() {
    await this.page.getByRole('button', { name: 'Guardar y continuar', exact: true }).click();
    expect(await this.textoAlerta()).toContain('¿Está seguro(a) de guardar la información?');
    await this.confirmarAlerta();
  }

  /**
   * Agrega un tema al final con su nombre y una imagen en la descripción (botón de imagen del editor).
   * Desde #958 la interfaz lo llama «desarrollo de la auditoría» (antes «Tema»).
   */
  async agregarTemaConImagen(nombre: string, imagen: { name: string; mimeType: string; buffer: Buffer }) {
    const antes = await this.temas.count();
    await this.aspectos.getByRole('button', { name: 'Agregar desarrollo de la auditoría' }).click();
    const tema = this.temas.nth(antes);
    await tema.getByLabel('Nombre del desarrollo de la auditoría').fill(nombre);
    const selector = this.page.waitForEvent('filechooser');
    await this.filasTema(antes).locator('quill-editor button.ql-image').click();
    await (await selector).setFiles(imagen);
    await expect(this.editorDescripcion(antes).locator('img')).toHaveCount(1);
  }

  /** Nombre del tema (campo "Nombre del desarrollo de la auditoría") del nodo indicado. */
  async nombreTema(indice: number): Promise<string> {
    return this.temas.nth(indice).getByLabel('Nombre del desarrollo de la auditoría').inputValue();
  }

  /**
   * Filas propias del tema (nombre y descripción), sin las de sus subtemas: desde #942 el subtema también
   * tiene editor y aviso de descripción, dentro de `.node-children`.
   */
  private filasTema(indice: number): Locator {
    return this.temas.nth(indice).locator(':scope > :not(.node-children)');
  }

  /** Aviso de que la descripción del tema no se pudo cargar desde el gestor documental. */
  avisoDescripcionNoDisponible(indice: number): Locator {
    return this.filasTema(indice).getByRole('alert').filter({ hasText: 'No se pudo cargar la descripción' });
  }

  /** Editor de texto enriquecido de la descripción del tema. */
  editorDescripcion(indice: number): Locator {
    return this.filasTema(indice).locator('quill-editor .ql-editor');
  }

  /** Bloque de la descripción del primer hallazgo del tema. */
  descripcionHallazgo(indice: number): Locator {
    return this.temas.nth(indice).locator('.hallazgo-desc-editor').first();
  }

  /** Editor de texto enriquecido de la descripción del primer hallazgo del tema. */
  editorDescripcionHallazgo(indice: number): Locator {
    return this.descripcionHallazgo(indice).locator('quill-editor .ql-editor');
  }

  /** Aviso de que la descripción del primer hallazgo no se pudo cargar desde el gestor documental. */
  avisoDescripcionHallazgoNoDisponible(indice: number): Locator {
    return this.descripcionHallazgo(indice).getByRole('alert').filter({ hasText: 'No se pudo cargar la descripción' });
  }

  /** Subtemas y hallazgos del tema (cantidad de campos "Nombre del eje temático" y "Hallazgo"). */
  async conteoTema(indice: number): Promise<{ subtemas: number; hallazgos: number }> {
    const tema = this.temas.nth(indice);
    return {
      subtemas: await tema.getByLabel('Nombre del eje temático').count(),
      hallazgos: await tema.getByLabel('Hallazgo', { exact: true }).count(),
    };
  }

  // ── Edición del informe (pasos 1-3) ───────────────────────────────────────────────────────────

  /** Campo del formulario dinámico por su etiqueta (no tiene formcontrolname en el DOM). */
  campoPorEtiqueta(etiqueta: string): Locator {
    return this.page.locator('mat-form-field').filter({ hasText: etiqueta }).locator('input, textarea').first();
  }

  /** «Guardar y continuar» del paso visible. Por CSS: tras alertas el root queda con aria-hidden. */
  get botonGuardarYContinuar(): Locator {
    return this.page.locator('button', { hasText: 'Guardar y continuar' }).filter({ visible: true }).first();
  }

  /** Paso 1: fecha de emisión preliminar (dd/MM/yyyy válida en ambos formatos) y, opcional, la muestra. */
  async llenarInformacion(d: { fechaEmision: string; muestra?: string }) {
    const fecha = this.campoPorEtiqueta('Fecha de Emisión Preliminar');
    await fecha.fill(d.fechaEmision);
    await fecha.press('Tab');
    if (d.muestra) await this.campoPorEtiqueta('Muestra').fill(d.muestra);
  }

  /** Paso 2: texto de los aspectos generales (editor enriquecido del paso visible). */
  async llenarAspectosGenerales(texto: string) {
    await this.page.locator('app-editor-enriquecido .ql-editor').filter({ visible: true }).first().fill(texto);
  }

  /**
   * Paso 3: un desarrollo de la auditoría (tema) con su descripción, un eje temático (subtema) con descripción y un hallazgo
   * (criterio, título y descripción). Los editores van en el orden del árbol: tema, subtema, hallazgo.
   */
  async llenarAspectosEvaluados(d: {
    tema: string;
    descripcionTema: string;
    subtema: string;
    descripcionSubtema: string;
    criterio: string;
    hallazgo: string;
    descripcionHallazgo: string;
  }) {
    await this.aspectos.getByRole('button', { name: 'Agregar desarrollo de la auditoría' }).click();
    const tema = this.temas.first();
    await tema.getByLabel('Nombre del desarrollo de la auditoría').fill(d.tema);
    await tema.getByRole('button', { name: /Agregar eje temático/ }).click();
    await tema.getByLabel('Nombre del eje temático').first().fill(d.subtema);
    await tema.getByRole('button', { name: /Agregar Hallazgo/ }).click();
    await tema.getByLabel('Criterio').first().fill(d.criterio);
    await tema.getByLabel('Hallazgo', { exact: true }).first().fill(d.hallazgo);
    const editores = this.aspectos.locator('quill-editor .ql-editor');
    await expect(editores).toHaveCount(3);
    await editores.nth(0).fill(d.descripcionTema);
    await editores.nth(1).fill(d.descripcionSubtema);
    await editores.nth(2).fill(d.descripcionHallazgo);
  }

  /** Visor del documento generado por el MID (informe preliminar / final) con «Guardar documento». */
  get visorDocumento(): Locator {
    return this.page.locator('mat-dialog-container').filter({ hasText: 'Visualizador de documento' });
  }

  /**
   * Genera el informe con el botón indicado («Ver informe preliminar» / «Ver informe final»), espera a que el visor lo muestre y lo
   * guarda en el gestor documental (real). La alerta de resultado la atiende quien llama.
   */
  async generarYGuardarInforme(boton: RegExp) {
    await this.page.locator('button', { hasText: boton }).filter({ visible: true }).first().click();
    const visor = this.visorDocumento;
    await expect(visor).toBeVisible({ timeout: 120_000 });
    await expect.poll(async () => ((await visor.textContent()) ?? '').length, { timeout: 90_000 }).toBeGreaterThan(400);
    await visor.locator('button', { hasText: /Guardar documento/ }).click();
  }

  async irAlResumen() {
    await this.pasoResumen.click();
    await expect(this.tablaResumen).toBeVisible({ timeout: 60_000 });
  }

  /**
   * "Ver informe preliminar" (paso 4): el MID genera el PDF (GET plantilla/informe-auditoria/:auditoriaId) y el
   * MF lo abre en un modal. Devuelve el PDF tal como lo respondió el MID.
   */
  async verInformePreliminar(): Promise<Buffer> {
    const respuesta = this.page.waitForResponse(
      (r) => r.request().method() === 'GET' && /\/plantilla\/informe-auditoria\/[0-9a-f]{24}$/.test(new URL(r.url()).pathname),
      { timeout: 120_000 },
    );
    await this.page.getByRole('button', { name: 'Ver informe preliminar' }).click();
    const r = await respuesta;
    expect(r.status(), 'el MID genera el preinforme').toBe(200);
    const base64 = String((await r.json())?.Data ?? '');
    expect(base64, 'el MID devuelve el PDF en Data').not.toBe('');
    await expect(this.page.locator('mat-dialog-container')).toBeVisible({ timeout: 60_000 });
    return Buffer.from(base64, 'base64');
  }

  /** Filas del resumen como { numero, criterio, descripcion } (en el orden de las columnas). */
  async resumen(): Promise<{ numero: string; criterio: string; descripcion: string }[]> {
    const filas: { numero: string; criterio: string; descripcion: string }[] = [];
    for (const fila of await this.filasResumen.all()) {
      const [numero, criterio, descripcion] = (await fila.locator('td').allInnerTexts()).map((t) => t.trim());
      filas.push({ numero, criterio, descripcion });
    }
    return filas;
  }
}
