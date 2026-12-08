/**
 * Planeación › Auditorías internas › Editar Auditoría (editar-auditoria): stepper de 4 pasos
 * (Información · Actividades · Recursos · Documentos anexos) que arma el programa de trabajo.
 * Ruta: /gestion-auditoria/planeacion/auditorias-internas/editar/:auditoriaId
 */
import { expect, type Locator, type Page } from '@playwright/test';
import { BasePage } from '../core/base.page';

export interface DatosInformacion {
  numero: number;
  consecutivoOci: string;
  /** dd/MM/yyyy (formato del datepicker en español) */
  fechaInicial: string;
  fechaFinal: string;
  objetivo: string;
  alcance: string;
  criterios: string;
}

export interface DatosActividad {
  nombre: string;
  /** dd/MM/yyyy dentro del rango de fechas de la auditoría */
  fechaInicio: string;
  fechaFin: string;
  observaciones?: string;
}

export class EditarAuditoriaPage extends BasePage {
  readonly pasos: Locator;
  readonly numero: Locator;
  readonly consecutivoOci: Locator;
  readonly fechaInicial: Locator;
  readonly fechaFinal: Locator;
  readonly botonGuardarYContinuar: Locator;

  constructor(page: Page) {
    super(page);
    this.pasos = page.locator('mat-stepper .mat-step-header');
    this.numero = page.getByRole('spinbutton', { name: /No Auditoría/ });
    this.consecutivoOci = page.getByRole('textbox', { name: /Consecutivo OCI/ });
    this.fechaInicial = page.getByRole('textbox', { name: /Fecha de Ejecución Inicial/ });
    this.fechaFinal = page.getByRole('textbox', { name: /Fecha de Ejecución Final/ });
    // Hay un «Guardar y continuar» por paso; solo uno es visible a la vez. Por CSS: tras un diálogo con alerta el root deja aria-hidden
    this.botonGuardarYContinuar = page.locator('button', { hasText: 'Guardar y continuar' }).filter({ visible: true }).first();
  }

  /** Editor Quill por el texto que muestra vacío (los editores no tienen nombre accesible propio). */
  editor(placeholder: string): Locator {
    return this.page.locator(`.ql-editor[data-placeholder="${placeholder}"]`);
  }

  /**
   * Cierra el aviso «No hay actividades registradas…» que sale al entrar (no es un error). Mientras está abierto deja el
   * <main> del root con aria-hidden y los selectores por rol no encuentran los campos, por eso se atiende primero.
   */
  async cerrarAvisoDeActividades() {
    const aviso = this.page.locator('.swal2-popup').filter({ hasText: 'No hay actividades registradas' });
    try {
      await aviso.waitFor({ state: 'visible', timeout: 15_000 });
      await aviso.locator('.swal2-confirm').click();
      await expect(aviso).toBeHidden();
    } catch {
      // No siempre sale (depende de las actividades de la vigencia)
    }
  }

  async esperarCarga() {
    // A veces la pantalla carga vacía (el MF no termina de montar): se recarga una vez antes de dar el fallo
    if (!(await this.pasos.first().waitFor({ state: 'visible', timeout: 45_000 }).then(() => true, () => false))) await this.page.reload();
    await expect(this.pasos.first()).toBeVisible({ timeout: 90_000 });
    await this.cerrarAvisoDeActividades();
    await expect(this.consecutivoOci).toBeVisible({ timeout: 60_000 });
  }

  /** Llena el paso 1 sin guardar. */
  async llenarInformacion(d: DatosInformacion) {
    await this.numero.fill(String(d.numero));
    await this.consecutivoOci.fill(d.consecutivoOci);
    await this.fechaInicial.fill(d.fechaInicial);
    await this.fechaInicial.press('Tab');
    // La fecha final depende de la inicial: se habilita cuando el datepicker la acepta
    await expect(this.fechaFinal).toBeEnabled({ timeout: 15_000 });
    await this.fechaFinal.fill(d.fechaFinal);
    await this.fechaFinal.press('Tab');
    await this.editor('Escriba aquí el objetivo de la auditoría').fill(d.objetivo);
    await this.editor('Escriba aquí el alcance de la auditoría').fill(d.alcance);
    await this.editor('Escriba aquí los criterios de la auditoría').fill(d.criterios);
  }

  // ── Paso 2 · Actividades ──────────────────────────────────────────────────────────────────────

  get botonCrearActividad(): Locator {
    return this.page.getByRole('button', { name: /Crear Actividad/ });
  }

  get filasActividad(): Locator {
    return this.page.locator('app-actividades-auditoria tr[mat-row]');
  }

  /** Diálogo «Crear Actividad». */
  get dialogoActividad(): Locator {
    return this.page.locator('mat-dialog-container').filter({ has: this.page.locator('app-actividad-formulario, app-actividad-seguimiento-formulario') });
  }

  /** Crea una actividad con el diálogo: llena lo obligatorio y guarda (la alerta la atiende quien llama). */
  async crearActividad(d: DatosActividad) {
    await this.botonCrearActividad.click();
    const dialogo = this.dialogoActividad;
    await expect(dialogo).toBeVisible();
    // El formulario a veces deja lo escrito en otro campo (el texto del último campo terminó añadido al nombre). Cada campo se
    // escribe y se comprueba; si el valor no es el esperado se vuelve a escribir, hasta que todos queden bien.
    const nombre = dialogo.locator('[formcontrolname="actividad"]');
    const inicio = dialogo.locator('[formcontrolname="fechaInicio"]');
    const fin = dialogo.locator('[formcontrolname="fechaFin"]');
    const observaciones = dialogo.locator('[formcontrolname="observaciones"]');
    // El datepicker reformatea la fecha que se escribe («03/03/2026» → «3/3/2026»)
    const comoEsperado = (valor: string) => (/^\d{1,2}\/\d{1,2}\/\d{4}$/.test(valor) ? new RegExp(`^${valor.split('/').map((n) => `0?${Number(n)}`).join('/')}$`) : valor);
    const escribir = async (campo: Locator, valor: string) => {
      await expect(async () => {
        await campo.fill(valor);
        await campo.press('Tab');
        await expect(campo).toHaveValue(comoEsperado(valor), { timeout: 2_000 });
      }).toPass({ timeout: 30_000 });
    };
    await escribir(inicio, d.fechaInicio);
    await expect(fin).toBeEnabled({ timeout: 15_000 });
    await escribir(fin, d.fechaFin);
    if (d.observaciones) await escribir(observaciones, d.observaciones);
    await escribir(nombre, d.nombre);
    // Nada de lo escrito después debe haberse movido de campo
    await expect(inicio).toHaveValue(comoEsperado(d.fechaInicio));
    await expect(fin).toHaveValue(comoEsperado(d.fechaFin));
    if (d.observaciones) await expect(observaciones).toHaveValue(d.observaciones);
    await dialogo.getByRole('button', { name: /Sí, guardar y cerrar/ }).click();
  }

  /** «Continuar» del paso actual (paso 2 en adelante usa matStepperNext). */
  async continuar() {
    // Por CSS: tras un diálogo con alerta el <main> del root queda con aria-hidden y getByRole no encuentra el botón
    await this.page.locator('button', { hasText: 'Continuar' }).filter({ visible: true }).first().click();
  }

  // ── Paso 3 · Recursos ─────────────────────────────────────────────────────────────────────────

  /** Llena los recursos y la solicitud de información (todo obligatorio) sin guardar. */
  async llenarRecursos(d: { tecnologicos: string; fisicos: string; solicitud: string }) {
    // Por CSS (formcontrolname): tras la alerta de la actividad el <main> del root queda con aria-hidden
    const campo = (etiqueta: string) => this.page.locator('mat-form-field').filter({ hasText: etiqueta }).locator('input, textarea').first();
    await campo('Tecnológicos').fill(d.tecnologicos);
    await campo('Fisicos').fill(d.fisicos);
    await this.editor('Escriba aquí los temas a tratar en la auditoría').fill(d.solicitud);
  }

  /**
   * Confirma la pregunta «¿Está seguro(a) de guardar…?». Si la auditoría ya estaba en «creando programa» la aplicación no
   * muestra aviso de éxito después, así que no se espera otra alerta: el resultado se comprueba en el CRUD.
   */
  async confirmarPregunta(texto: RegExp | string) {
    const pregunta = this.page.locator('.swal2-popup').filter({ hasText: texto });
    await expect(pregunta).toBeVisible({ timeout: 30_000 });
    await pregunta.locator('.swal2-confirm').click();
  }

  // ── Paso 4 · Documentos anexos ────────────────────────────────────────────────────────────────

  tarjetaDocumento(nombre: string): Locator {
    return this.page.locator('app-documentos-anexos-auditoria mat-card, app-documentos-anexos-seguimiento mat-card').filter({ hasText: nombre });
  }

  /** Visor de documento (plantilla generada por el MID) con «Guardar documento». */
  get visorDocumento(): Locator {
    return this.page.locator('mat-dialog-container').filter({ hasText: 'Visualizador de documento' });
  }

  /**
   * Genera la plantilla de la tarjeta, espera a que el visor la muestre y la guarda en el gestor documental (real).
   * Las cartas (varias, una por dependencia) se guardan con «Guardar todas». La alerta de resultado la atiende quien llama.
   */
  async generarYGuardar(nombre: string, guardar: RegExp = /Guardar documento/) {
    await this.tarjetaDocumento(nombre).locator('button', { hasText: /Generar documento/ }).click();
    const visor = this.visorDocumento;
    await expect(visor).toBeVisible({ timeout: 60_000 });
    // El texto de la plantilla llega después del marco del visor
    await expect.poll(async () => ((await visor.textContent()) ?? '').length, { timeout: 90_000 }).toBeGreaterThan(400);
    await visor.locator('button', { hasText: guardar }).click();
  }

  /** Carga el compromiso ético firmado (PDF) con el diálogo «Cargar archivo». */
  async cargarCompromisoEtico(ruta: string) {
    await this.tarjetaDocumento('Compromiso Ético').locator('button', { has: this.page.locator('mat-icon', { hasText: 'upload' }) }).click();
    const dialogo = this.page.locator('mat-dialog-container').filter({ hasText: 'Cargar archivo' });
    await expect(dialogo).toBeVisible();
    await dialogo.locator('input[type=file]').setInputFiles(ruta);
    await dialogo.locator('button', { hasText: 'Sí, subir' }).click();
  }

  /** «Enviar a Aprobación» (paso 4) y el diálogo de observación opcional. */
  async enviarAAprobacion(observacion?: string) {
    await this.page.locator('button', { hasText: 'Enviar a Aprobación' }).filter({ visible: true }).first().click();
    const dialogo = this.page.locator('mat-dialog-container').filter({ hasText: 'Observación (opcional)' });
    await expect(dialogo).toBeVisible();
    if (observacion) await dialogo.locator('textarea').fill(observacion);
    await dialogo.locator('button', { hasText: 'Sí, enviar' }).click();
  }
}
