/**
 * Pasos reutilizables del ciclo de una auditoría interna (los comparten los escenarios de Planeación, Ejecución y el recorrido
 * completo). Cada paso comprueba su resultado contra el CRUD y registra su limpieza apenas crea algo.
 */
import path from 'node:path';
import { test } from '../../core/fixtures';
import { AuditoriasInternasPage, InformeAuditoriaPage } from '../../pages/auditorias-internas.page';
import { EditarAuditoriaPage } from '../../pages/editar-auditoria.page';
import { RevisionDocumentosPage } from '../../pages/revision-documentos.page';
import { SeguimientoInformesPage } from '../../pages/seguimiento-informes.page';
import { FormulacionPlanesPage } from '../../pages/formulacion-planes.page';
import { environment } from '../../../src/environments/environment.development';
import { expect, type APIRequestContext, type Page, type TestInfo } from '@playwright/test';
import { resolverAlertas } from '../../pages/alertas';
import { AsignarAuditorModal } from '../../pages/asignar-auditorias.page';
import { AuditoriasEspecialesPage } from '../../pages/auditorias-especiales.page';
import { AuditoriaModal, type DatosAuditoria } from '../../pages/registrar-auditorias.page';
import { ApiCrud } from '../plan-mejoramiento/semilla-ciclo';
import { auditoriaSimple } from '../programacion/ciclo';
import { AUDITORIA_ESTADO_PROGRAMACION, VIGENCIA_E2E } from '../programacion/datos';
import { ApiProgramacion, interceptarCorreos, personaDe, tokenDe } from '../programacion/limpieza';
import { borrarLoDeLaAuditoria } from './semilla-auditoria';

type Limpieza = { registrar: (descripcion: string, accion: () => Promise<unknown>) => void };

/** Dependencia auditada: la que ve el jefe de dependencia de prueba (la de las auditorías de plan-mejoramiento). */
export const DEPENDENCIA_AUDITADA = process.env['E2E_DEPENDENCIA_AUDITADO'] || 'ADMINISTRACION AMBIENTAL';

export interface AuditoriaDelCiclo {
  datos: DatosAuditoria;
  padreId: string;
  auditoriaId: string;
  api: ApiProgramacion;
  crud: ApiCrud;
}

/**
 * El auditor experto (página `page`) crea una auditoría especial por la interfaz, la edita para generar su concreta y el auditor de
 * prueba (`paginaAuditor`) queda asignado como líder (por el CRUD: el selector de la interfaz no ofrece la cuenta de prueba y esa
 * asignación ya la prueba Programación). Termina en AUDITOR_ASIGNADO.
 */
export async function crearAuditoriaAsignada(c: {
  page: Page;
  paginaAuditor: Page;
  request: APIRequestContext;
  limpieza: Limpieza;
  marca: string;
  /** Token para la API: el de la página que está actuando (el root revoca el de las que llevan 15 min sin actividad). */
  token?: () => Promise<string>;
  /** «Auditoría Interna» (por defecto), «Seguimiento», «Informe de Ley»… */
  tipoEvaluacion?: string;
}): Promise<AuditoriaDelCiclo> {
  const { page, paginaAuditor, request, limpieza, marca } = c;
  const token = c.token ?? (() => tokenDe(page));
  const api = new ApiProgramacion(request, token);
  const crud = new ApiCrud(request, token);
  const datos: DatosAuditoria = { ...auditoriaSimple(marca), nombre: `${marca} auditoría especial`, dependencias: [DEPENDENCIA_AUDITADA], ...(c.tipoEvaluacion ? { tipoEvaluacion: c.tipoEvaluacion } : {}) };

  const especiales = new AuditoriasEspecialesPage(page);
  await especiales.abrir();
  await api.liberarEspeciales(VIGENCIA_E2E);
  await especiales.elegirVigencia(VIGENCIA_E2E);
  const padreId = await especiales.crear();
  limpieza.registrar(`borrar la auditoría especial de la prueba (${padreId}) y sus concretas`, () => api.borrarEspecial(padreId));
  await resolverAlertas(page);
  await expect(await especiales.mostrarFilaPadre('Sin Titulo')).toBeVisible({ timeout: 90_000 });
  await especiales.accion(especiales.filaPadre('Sin Titulo'), 'Editar Auditoría Especial');
  const modal = new AuditoriaModal(page);
  await expect(modal.dialogo).toBeVisible();
  await modal.llenar(datos);
  await modal.botonGuardar.click();
  await resolverAlertas(page);
  const asignacion = new AsignarAuditorModal(page);
  await asignacion.esperarCarga();
  await asignacion.cerrar();

  const [{ _id: auditoriaId }] = await api.concretasDe(padreId);
  // Todo lo que cuelga de la auditoría durante el ciclo se borra primero (la limpieza corre en orden inverso)
  limpieza.registrar(`todo lo del ciclo de la auditoría ${auditoriaId}`, () => borrarLoDeLaAuditoria(crud, auditoriaId));
  const asignadoPor = (await personaDe(page))!;
  await crud.crear('auditor', { auditoria_id: auditoriaId, auditor_id: (await personaDe(paginaAuditor))!, asignado: true, asignado_por_id: asignadoPor, auditor_lider: true, activo: true });
  await crud.crear('auditoria-estado', { auditoria_id: auditoriaId, estado_id: AUDITORIA_ESTADO_PROGRAMACION.AUDITOR_ASIGNADO, fase_id: environment.AUDITORIA_FASE.PROGRAMACION, usuario_id: asignadoPor, usuario_rol: environment.ROL.AUDITOR_EXPERTO, observacion: 'Asignación E2E' });
  await expect
    .poll(() => api.estadoActualAuditoria(auditoriaId), { timeout: 60_000, message: 'la auditoría queda con el auditor asignado' })
    .toBe(AUDITORIA_ESTADO_PROGRAMACION.AUDITOR_ASIGNADO);
  return { datos, padreId, auditoriaId, api, crud };
}

/**
 * Lleva la auditoría a «por ejecutar» por el CRUD, sin repetir la Planeación (ya la prueba `ciclo-programa`, con firmas y
 * documentos reales): llena el programa de trabajo mínimo y deja el historial de estados de la fase. Para los escenarios de Ejecución.
 */
export async function sembrarHastaPorEjecutar(a: AuditoriaDelCiclo, marca: string, usuarioId: string | number): Promise<void> {
  const { crud, api, auditoriaId } = a;
  const [actual] = await crud.listar(`auditoria?query=_id:${auditoriaId}&limit=1`);
  await crud.llamar('PUT', `auditoria/${auditoriaId}`, {
    ...actual,
    consecutivo_OCI: `${marca}-OCI`,
    consecutivo_no_auditoria: '1',
    fecha_inicio: '2026-03-03T05:00:00.000Z',
    fecha_fin: '2026-04-04T05:00:00.000Z',
    objetivo: `${marca} objetivo`,
    alcance: `${marca} alcance`,
    criterio: `${marca} criterio`,
    rec_fisico: `${marca} recursos físicos`,
    rec_tecnologico: `${marca} recursos tecnológicos`,
    tema: `${marca} solicitud de información`,
  });
  const P = environment.AUDITORIA_ESTADO.PLANEACION;
  for (const [estado, fase] of [
    [P.CREANDO_PROGRAMA, environment.AUDITORIA_FASE.PLANEACION],
    [P.APROBADO_PROGRAMA_AUDITADO, environment.AUDITORIA_FASE.PLANEACION],
    [environment.AUDITORIA_ESTADO.EJECUCION.POR_EJECUTAR, environment.AUDITORIA_FASE.EJECUCION_PRELIMINAR],
  ] as const) {
    await crud.crear('auditoria-estado', { auditoria_id: auditoriaId, estado_id: estado, fase_id: fase, usuario_id: usuarioId, usuario_rol: environment.ROL.AUDITOR_EXPERTO, observacion: 'Siembra E2E' });
  }
  await expect
    .poll(() => api.estadoActualAuditoria(auditoriaId), { timeout: 60_000, message: 'la auditoría queda por ejecutar' })
    .toBe(environment.AUDITORIA_ESTADO.EJECUCION.POR_EJECUTAR);
}

// ─────────────────────────────────────────────────────────────────────────────────────────────────
// Pasos del ciclo de una auditoría interna, por fase y por rol. Cada método es un `test.step` que actúa por la interfaz y
// comprueba el resultado contra el CRUD (estado en `auditoria-estado` y los datos guardados). Firma y gestor documental reales.
// ─────────────────────────────────────────────────────────────────────────────────────────────────

const FIXTURES = path.resolve(__dirname, '../../fixtures');
const PLAN = environment.AUDITORIA_ESTADO.PLANEACION;
const EJEC = environment.AUDITORIA_ESTADO.EJECUCION;

export interface ContextoCiclo {
  page: Page;
  request: APIRequestContext;
  limpieza: Limpieza;
  comoRol: (rol: string) => Promise<Page>;
  testInfo: TestInfo;
  marca: string;
  tipoEvaluacion?: string;
  /** Correos interceptados (se comparte con el de la página principal); cada rol que se abre también se intercepta. */
  correos?: string[];
}

export class CicloAuditoria {
  private readonly paginas = new Map<string, Page>();
  a!: AuditoriaDelCiclo;
  auditor!: Page;

  constructor(readonly c: ContextoCiclo) {}

  get marca() { return this.c.marca; }
  get auditoriaId() { return this.a.auditoriaId; }
  get api() { return this.a.api; }
  get crud() { return this.a.crud; }
  get nombre() { return this.a.datos.nombre; }
  /** Listado de Planeación que corresponde al tipo de la auditoría. */
  private get fasePlaneacion(): 'planeacion' | 'planeacion-seguimiento' { return this.c.tipoEvaluacion ? 'planeacion-seguimiento' : 'planeacion'; }

  /** Última página que actuó: de ella sale el token de la API (la sesión de las inactivas la revoca el root). */
  private activa!: Page;

  /**
   * Página de un rol (una sola por rol durante el ciclo). Cada vez que se pide, todas las páginas del ciclo reciben un movimiento
   * de mouse: así el core-mf no las cierra por inactividad (15 min) mientras otro rol actúa, y la API usa el token de la que actúa.
   */
  async pagina(rol: string): Promise<Page> {
    let p = this.paginas.get(rol);
    if (!p) {
      p = await this.c.comoRol(rol);
      // Cada rol abre su propio contexto: sin esto, los correos de sus acciones saldrían de verdad
      await interceptarCorreos(p.context(), this.c.testInfo, this.c.correos ?? (this.c.correos = []));
      this.paginas.set(rol, p);
    }
    for (const otra of [this.c.page, ...this.paginas.values()]) await otra.mouse.move(10 + Math.random() * 50, 10 + Math.random() * 50).catch(() => undefined);
    this.activa = p;
    return p;
  }

  private token = () => tokenDe(this.activa ?? this.c.page);

  private estado = (esperado: number, mensaje: string, timeout = 90_000) =>
    expect.poll(() => this.api.estadoActualAuditoria(this.auditoriaId), { timeout, message: mensaje }).toBe(esperado);

  private informe = async () => (await this.crud.listar(`informe?query=auditoria_id:${this.auditoriaId},activo:true&limit=1`))[0];
  private documentos = (tipo?: number) =>
    this.crud.listar(`documento?query=referencia_id:${this.auditoriaId}${tipo ? `,tipo_id:${tipo}` : ''},activo:true&limit=0`);

  /** Fila de la auditoría en el listado de la fase para el rol dado. */
  private async fila(rol: string, fase: 'planeacion' | 'ejecucion' | 'planeacion-seguimiento') {
    const p = await this.pagina(rol);
    const lista = new AuditoriasInternasPage(p, fase);
    await lista.abrir();
    await lista.elegirVigencia(VIGENCIA_E2E);
    const fila = lista.filaAuditoria(this.nombre);
    await expect(fila).toBeVisible({ timeout: 120_000 });
    return { p, lista, fila };
  }

  /**
   * Lo que un rol ve de la auditoría en el listado de una fase: `null` si no aparece, o los nombres de las acciones de su menú.
   * Espera a que llegue la respuesta del listado antes de concluir que no está.
   */
  async accionesVisibles(rol: string, fase: 'planeacion' | 'ejecucion' | 'planeacion-seguimiento'): Promise<string[] | null> {
    const p = await this.pagina(rol);
    const lista = new AuditoriasInternasPage(p, fase);
    await lista.abrir();
    const respuesta = p.waitForResponse((r) => r.request().method() === 'GET' && /\/auditoria(\/|\?)/.test(r.url()) && r.ok(), { timeout: 60_000 });
    await lista.elegirVigencia(VIGENCIA_E2E);
    await respuesta;
    const fila = lista.filaAuditoria(this.nombre);
    // la tabla se repinta tras la respuesta: se da un margen a que la fila aparezca antes de decir que no está
    const aparece = await fila.waitFor({ state: 'visible', timeout: 20_000 }).then(() => true, () => false);
    if (!aparece) return null;
    // En algunos estados la fila no ofrece menú (sin acciones para ese rol)
    if ((await fila.locator('td:last-child button').count()) === 0) return [];
    const acciones = await lista.abrirAcciones(fila);
    await lista.cerrarAcciones();
    return acciones;
  }

  // ── Arranque ────────────────────────────────────────────────────────────────────────────────────

  /** El auditor de prueba ya con sesión; el experto (`page`) crea la auditoría especial y deja asignado al auditor. */
  async crear() {
    this.auditor = await this.pagina('auditor');
    await this.auditor.goto('/');
    await expect.poll(() => personaDe(this.auditor), { timeout: 60_000 }).toBeDefined();
    await test.step('el auditor experto crea una auditoría especial y la deja con su concreta y el auditor asignado', async () => {
      this.a = await crearAuditoriaAsignada({ page: this.c.page, paginaAuditor: this.auditor, request: this.c.request, limpieza: this.c.limpieza, marca: this.marca, token: this.token, tipoEvaluacion: this.c.tipoEvaluacion });
    });
  }

  /** Salta la Planeación (ya probada por el ciclo de Planeación) y deja la auditoría «por ejecutar». */
  async sembrarPorEjecutar() {
    await test.step('se lleva la auditoría a «por ejecutar» por el CRUD', async () => {
      await sembrarHastaPorEjecutar(this.a, this.marca, (await personaDe(this.c.page))!);
    });
  }

  /** Validación: con la Información vacía el programa no avanza ni cambia de estado. */
  async programaVacioNoAvanza() {
    await test.step('con la información vacía, «Guardar y continuar» no guarda ni cambia el estado de la auditoría', async () => {
      const { lista, fila } = await this.fila('auditor', 'planeacion');
      await lista.accion(fila, 'Editar Auditoría');
      const editar = new EditarAuditoriaPage(this.auditor);
      await editar.esperarCarga();
      const antes = await this.api.estadoActualAuditoria(this.auditoriaId);
      const boton = editar.botonGuardarYContinuar;
      if (await boton.isEnabled()) {
        await boton.click();
        await expect(this.auditor.locator('mat-error').first(), 'se señalan los campos obligatorios').toBeVisible({ timeout: 30_000 });
      } else {
        await expect(boton, 'el botón está deshabilitado con el formulario inválido').toBeDisabled();
      }
      await expect(this.auditor.locator('mat-step-header[aria-selected="true"], .mat-step-header[aria-selected="true"]').first()).toContainText(/Informaci/i);
      expect(await this.api.estadoActualAuditoria(this.auditoriaId), 'el estado no cambia').toBe(antes);
    });
  }

  // ── Planeación ──────────────────────────────────────────────────────────────────────────────────

  /** Programa de trabajo completo (4 pasos, documentos reales) y envío al Jefe. Si ya fue rechazado solo se reenvía. */
  async programaCompletoYEnviado() {
    const { c, marca, auditoriaId, api, crud, auditor } = this;
    const { testInfo } = c;
    await test.step('el auditor abre «Editar Auditoría» desde Planeación', async () => {
      const { lista, fila } = await this.fila('auditor', 'planeacion');
      await testInfo.attach('opciones de planeación del auditor', { body: (await lista.abrirAcciones(fila)).join('\n'), contentType: 'text/plain' });
      await lista.cerrarAcciones();
      await lista.accion(fila, 'Editar Auditoría');
    });
    const editar = new EditarAuditoriaPage(auditor);
    const info = {
      numero: 1,
      consecutivoOci: `${marca}-OCI`,
      fechaInicial: '03/03/2026',
      fechaFinal: '04/04/2026',
      objetivo: `${marca} Verificar el cumplimiento de los controles del proceso auditado.`,
      alcance: `${marca} Procesos y actividades de la dependencia durante la vigencia.`,
      criterios: `${marca} Normatividad interna y externa aplicable al proceso.`,
    };
    const texto = (html: string) => String(html ?? '').replace(/<[^>]+>/g, '').replace(/&nbsp;| /g, ' ');
    await test.step('paso 1 Información: llena lo obligatorio y guarda; la auditoría pasa a «creando programa»', async () => {
      await editar.esperarCarga();
      await editar.llenarInformacion(info);
      await editar.botonGuardarYContinuar.click();
      await resolverAlertas(auditor);
      await this.estado(PLAN.CREANDO_PROGRAMA, 'la auditoría pasa a creando programa', 60_000);
      const [guardada] = await crud.listar(`auditoria?query=_id:${auditoriaId}&limit=1`);
      expect(guardada.consecutivo_OCI).toBe(info.consecutivoOci);
      expect(texto(guardada.objetivo)).toContain('Verificar el cumplimiento');
      expect(texto(guardada.alcance)).toContain('Procesos y actividades');
      expect(texto(guardada.criterio)).toContain('Normatividad interna');
    });
    await test.step('paso 2 Actividades: crea una actividad dentro de las fechas de la auditoría', async () => {
      await expect(editar.botonCrearActividad).toBeVisible({ timeout: 30_000 });
      await editar.crearActividad({ nombre: `${marca} Revisión documental`, fechaInicio: '03/03/2026', fechaFin: '04/04/2026', observaciones: `${marca} actividad de prueba` });
      await resolverAlertas(auditor);
      const actividades = () => crud.listar(`actividad?query=auditoria_id:${auditoriaId},activo:true&limit=0`);
      await expect.poll(async () => (await actividades()).length, { timeout: 60_000, message: 'la actividad debe quedar guardada' }).toBe(1);
      expect((await actividades())[0].titulo).toBe(`${marca} Revisión documental`);
      await expect(editar.filasActividad).toHaveCount(1);
    });
    await test.step('paso 3 Recursos: llena recursos y solicitud de información y guarda', async () => {
      await editar.continuar();
      await editar.llenarRecursos({
        tecnologicos: `${marca} Computador portátil y acceso a los sistemas de información.`,
        fisicos: `${marca} Sala de reuniones y archivo físico del proceso.`,
        solicitud: `${marca} Solicitud de información: soportes de los controles del periodo.`,
      });
      await editar.botonGuardarYContinuar.click();
      await editar.confirmarPregunta(/guardar los recursos y temas/);
      await expect
        .poll(async () => (await crud.listar(`auditoria?query=_id:${auditoriaId}&limit=1`))[0]?.rec_fisico, { timeout: 60_000, message: 'los recursos deben quedar guardados' })
        .toContain('Sala de reuniones');
      const [guardada] = await crud.listar(`auditoria?query=_id:${auditoriaId}&limit=1`);
      expect(guardada.rec_tecnologico).toContain('Computador portátil');
      expect(texto(guardada.tema)).toContain('Solicitud de información');
    });
    const guardarPlantilla = async (nombre: string, esperados: number, guardar?: RegExp) => {
      await editar.generarYGuardar(nombre, guardar);
      await resolverAlertas(auditor);
      await expect.poll(async () => (await this.documentos()).length, { timeout: 120_000, message: `${nombre} debe quedar registrado` }).toBeGreaterThanOrEqual(esperados);
      // El visor de cartas sigue abierto tras guardar: se cierra para poder seguir
      if (await editar.visorDocumento.isVisible()) await editar.visorDocumento.locator('button', { hasText: 'Regresar' }).click();
      await expect(editar.visorDocumento).toBeHidden();
    };
    await test.step('paso 4 Documentos anexos: genera y guarda el programa, el oficio y las cartas en el gestor documental', async () => {
      await expect(editar.tarjetaDocumento('Programa de Auditoría')).toBeVisible({ timeout: 30_000 });
      await guardarPlantilla('Programa de Auditoría', 1);
      await guardarPlantilla('Oficio Anuncio Solicitud de Información', 2);
      const antes = (await this.documentos()).length;
      await guardarPlantilla('Cartas de Representación', antes + 1, /Guardar (carta\s*$|todas)/); // una dependencia: «Guardar carta»; varias: «Guardar todas»
    });
    await test.step('paso 4: carga el compromiso ético firmado (PDF)', async () => {
      const antes = (await this.documentos()).length;
      await editar.cargarCompromisoEtico(path.join(FIXTURES, 'acta-e2e.pdf'));
      await resolverAlertas(auditor);
      await expect.poll(async () => (await this.documentos()).length, { timeout: 120_000, message: 'el compromiso ético debe quedar registrado' }).toBeGreaterThan(antes);
    });
    await test.step('el auditor envía el programa a aprobación del Jefe', async () => {
      await editar.enviarAAprobacion(`${marca} programa listo para revisión`);
      await resolverAlertas(auditor);
      await this.estado(PLAN.REVISION_PROGRAMA_JEFE, 'la auditoría pasa a revisión del Jefe', 60_000);
    });
  }

  /** El Jefe abre «Revisar Auditoría» de Planeación. */
  private async revisarComoJefe() {
    const { p, lista, fila } = await this.fila('jefe-oci', this.fasePlaneacion);
    await lista.accion(fila, 'Revisar Auditoría');
    const revision = new RevisionDocumentosPage(p);
    await revision.esperarCarga();
    return { p, revision };
  }

  async jefeRechazaPrograma(motivo: string) {
    await test.step('el Jefe OCI rechaza el programa de trabajo con su motivo', async () => {
      const { p, revision } = await this.revisarComoJefe();
      await revision.botonRechazar.click();
      await this.rechazarEnModal(p, motivo);
      await this.estado(PLAN.RECHAZADO_PROGRAMA_JEFE, 'el programa queda rechazado por el Jefe');
      const rechazos = await this.crud.listar(`auditoria-estado?query=auditoria_id:${this.auditoriaId},estado_id:${PLAN.RECHAZADO_PROGRAMA_JEFE},activo:true&limit=0`);
      expect(rechazos.map((r) => r.observacion).join(' '), 'el motivo queda en el historial de estados').toContain(motivo);
    });
  }

  /** Modal «Motivos del rechazo» (Planeación y Ejecución): escribe el motivo y confirma. */
  private async rechazarEnModal(p: Page, motivo: string) {
    const modal = p.locator('mat-dialog-container').last();
    await expect(modal).toBeVisible({ timeout: 30_000 });
    await modal.locator('textarea').fill(motivo);
    // El botón dice «Sí, rechazar» (Planeación) o el texto de la etapa (Ejecución): es el último botón del modal
    await modal.locator('button.mat-mdc-raised-button').last().click();
    await resolverAlertas(p, { timeout: 180_000 });
  }

  /** El auditor ve el motivo en «Historial de Observaciones» y reenvía el programa sin tocarlo. */
  async auditorVeElRechazoYReenvia(fase: 'planeacion' | 'ejecucion', motivo: string, esperado: number) {
    const faseLista = fase === 'planeacion' ? this.fasePlaneacion : fase;
    await test.step('el auditor ve el motivo en el historial de observaciones y reenvía a aprobación del Jefe', async () => {
      const { p, lista, fila } = await this.fila('auditor', faseLista);
      expect(await lista.abrirAcciones(fila)).toContain('Historial de Observaciones');
      await lista.cerrarAcciones();
      await lista.accion(fila, 'Historial de Observaciones');
      const historial = p.locator('mat-dialog-container').last();
      await expect(historial).toContainText(motivo, { timeout: 60_000 });
      await historial.locator('button', { hasText: /Regresar|Cerrar/ }).first().click();
      await lista.accion(fila, 'Enviar a Aprobación por Jefe');
      await this.confirmarEnvioAlJefe(p, `${this.marca} corregido tras el rechazo`);
      await resolverAlertas(p);
      await this.estado(esperado, 'la auditoría vuelve a revisión del Jefe', 60_000);
    });
  }

  async jefeApruebaPrograma() {
    await test.step('el Jefe OCI firma el oficio desde Firmar Documentos y aprueba con la firma del programa: la auditoría pasa al auditado', async () => {
      const { p, revision } = await this.revisarComoJefe();
      await expect(revision.botonPrincipal).toContainText('Firmar Documentos');
      await revision.botonPrincipal.click();
      const dialogo = p.locator('mat-dialog-container').last();
      await expect(dialogo).toContainText('Firmar Documentos', { timeout: 60_000 });
      await expect(dialogo).toContainText('Oficio Anuncio Solicitud de información');
      // El seguimiento solo muestra el Programa de trabajo si la auditoría lo generó
      if (this.fasePlaneacion === 'planeacion') {
        await expect(dialogo).toContainText('Programa de trabajo');
      }
      await revision.aplicarFirmaElectronica();
      const firma = await resolverAlertas(p, { hasta: /firmado electrónicamente/, timeout: 240_000 });
      expect(firma.join(' ')).toContain('Oficio Anuncio Solicitud de información');
      await p.locator('mat-dialog-container').last().locator('button', { hasText: this.fasePlaneacion === 'planeacion' ? 'Aprobar y enviar a Auditado' : 'Aprobar y enviar' }).click();
      await resolverAlertas(p, { hasta: /enviada al auditado/i, timeout: 300_000 });
      await this.estado(PLAN.REVISION_PROGRAMA_AUDITADO, 'la auditoría queda en revisión del auditado');
    });
  }

  async auditadoFirmaCartaYEnvia() {
    await test.step('el auditado (jefe de la dependencia) firma la carta de representación y envía la auditoría al auditor', async () => {
      const { p, lista, fila } = await this.fila('jefe-dependencia', this.fasePlaneacion);
      await lista.accion(fila, 'Revisar Auditoría');
      const revision = new RevisionDocumentosPage(p);
      await revision.esperarCarga();
      await expect(revision.botonPrincipal).toContainText('Firmar Carta');
      await revision.botonPrincipal.click();
      await revision.aplicarFirmaElectronica();
      const firma = await resolverAlertas(p, { hasta: /firmad[ao] electrónicamente/, timeout: 240_000 });
      expect(firma.join(' ')).toContain('Carta de representación');
      await p.locator('mat-dialog-container').last().locator('button', { hasText: 'Enviar a Auditor' }).click();
      await resolverAlertas(p, { hasta: /enviada al auditor/i, timeout: 120_000 });
      await this.estado(PLAN.APROBADO_PROGRAMA_AUDITADO, 'la auditoría queda aprobada por el auditado');
    });
  }

  async auditorIniciaEjecucion() {
    await test.step('el auditor inicia la ejecución: la auditoría pasa a «por ejecutar»', async () => {
      const { p, lista, fila } = await this.fila('auditor', this.fasePlaneacion);
      expect(await lista.abrirAcciones(fila)).toContain('Iniciar Ejecución');
      await lista.cerrarAcciones();
      await lista.accion(fila, 'Iniciar Ejecución');
      await resolverAlertas(p);
      await this.estado(EJEC.POR_EJECUTAR, 'la auditoría pasa a por ejecutar', 60_000);
    });
  }

  // ── Ejecución: preinforme ───────────────────────────────────────────────────────────────────────

  /** Informe preliminar completo (información, aspectos, tema/eje/hallazgo) con su PDF en el gestor, y envío al Jefe. */
  async preinformeCompletoYEnviado() {
    const { marca, crud, auditoriaId, auditor } = this;
    await test.step('el auditor edita el preinforme: información, aspectos generales y evaluados, y guarda el PDF', async () => {
      const { lista, fila } = await this.fila('auditor', 'ejecucion');
      expect(await lista.abrirAcciones(fila)).toEqual(['Editar Preinforme']);
      await lista.cerrarAcciones();
      await lista.accion(fila, 'Editar Preinforme');
      await expect(auditor).toHaveURL(/editar-informe/, { timeout: 90_000 });
      const pagina = new InformeAuditoriaPage(auditor);
      await pagina.esperarCarga();
      await pagina.llenarInformacion({ fechaEmision: '05/05/2026', muestra: `${marca} muestra del informe` });
      await pagina.botonGuardarYContinuar.click();
      await resolverAlertas(auditor);
      expect((await this.informe()).fecha_emision).toContain('2026-05-05');
      await pagina.llenarAspectosGenerales(`${marca} aspectos generales del informe`);
      await pagina.botonGuardarYContinuar.click();
      await resolverAlertas(auditor);
      expect((await this.informe()).aspecto_general).toContain('aspectos');
      await pagina.llenarAspectosEvaluados({
        tema: `${marca} Tema`, descripcionTema: `${marca} descripción del tema`,
        subtema: `${marca} Eje temático`, descripcionSubtema: `${marca} descripción del eje`,
        criterio: `${marca} Criterio normativo`, hallazgo: `${marca} Hallazgo uno`, descripcionHallazgo: `${marca} descripción del hallazgo`,
      });
      await pagina.botonGuardarYContinuar.click();
      await resolverAlertas(auditor);
      expect((await crud.listar(`tema?query=informe_id:${(await this.informe())._id},activo:true&limit=0`)).length).toBe(1);
      const preliminar = () => this.documentos(environment.TIPO_DOCUMENTO_PARAMETROS.INFORME_PRELIMINAR);
      await pagina.generarYGuardarInforme(/Ver informe preliminar/);
      await resolverAlertas(auditor);
      await expect.poll(async () => (await preliminar()).length, { timeout: 120_000, message: 'el preinforme debe quedar guardado' }).toBe(1);
    });
    await this.auditorEnviaAlJefe(EJEC.REVISION_PREINFORME_JEFE, 'el preinforme pasa a revisión del Jefe');
    void auditoriaId;
  }

  /** Diálogo de envío al Jefe, con observación opcional (Planeación y, desde #994, los informes de Ejecución). */
  private async confirmarEnvioAlJefe(p: Page, observacion: string) {
    const dialogo = p.locator('mat-dialog-container').filter({ hasText: 'Observación (opcional)' });
    await expect(dialogo).toBeVisible();
    await dialogo.locator('textarea').fill(observacion);
    await dialogo.locator('button', { hasText: 'Sí, enviar' }).click();
  }

  /** «Enviar a Aprobación por Jefe» de Ejecución. */
  async auditorEnviaAlJefe(esperado: number, mensaje: string) {
    await test.step('el auditor envía a aprobación del Jefe', async () => {
      const { p, lista, fila } = await this.fila('auditor', 'ejecucion');
      await lista.accion(fila, 'Enviar a Aprobación por Jefe');
      await this.confirmarEnvioAlJefe(p, `${this.marca} informe listo para revisión`);
      await resolverAlertas(p);
      await this.estado(esperado, mensaje, 60_000);
    });
  }

  /** El Jefe abre «Ver Documentos del informe». */
  private async revisarInformeComoJefe() {
    const { p, lista, fila } = await this.fila('jefe-oci', 'ejecucion');
    await lista.accion(fila, 'Ver Documentos del informe');
    return p;
  }

  async jefeApruebaPreinforme() {
    await test.step('el Jefe OCI aprueba el preinforme: pasa a revisión del auditado con su plazo', async () => {
      const p = await this.revisarInformeComoJefe();
      const aprobar = p.locator('button', { hasText: 'Aprobar y Enviar a Auditado' });
      await expect(aprobar).toBeVisible({ timeout: 90_000 });
      await aprobar.click();
      const alertas = await resolverAlertas(p, { timeout: 240_000 });
      expect(alertas.join(' ')).toContain('enviado al auditado');
      await this.estado(EJEC.REVISION_PREINFORME_AUDITADO, 'el preinforme queda en revisión del auditado');
      expect(new Date((await this.informe()).fecha_fin_revision).getTime(), 'plazo de revisión del auditado en el futuro').toBeGreaterThan(Date.now());
    });
  }

  async jefeRechazaInforme(boton: 'Rechazar Informe' | 'Rechazar Informe Final', motivo: string, esperado: number) {
    await test.step(`el Jefe OCI rechaza (${boton}) con su motivo`, async () => {
      const p = await this.revisarInformeComoJefe();
      const rechazar = p.locator('button', { hasText: boton });
      await expect(rechazar).toBeVisible({ timeout: 90_000 });
      await rechazar.click();
      await this.rechazarEnModal(p, motivo);
      await this.estado(esperado, 'el informe queda rechazado por el Jefe');
      const rechazos = await this.crud.listar(`auditoria-estado?query=auditoria_id:${this.auditoriaId},estado_id:${esperado},activo:true&limit=0`);
      expect(rechazos.map((r) => r.observacion).join(' '), 'el motivo queda en el historial de estados').toContain(motivo);
    });
  }

  /** El auditor amplía el plazo de revisión del auditado (modal con calendario). */
  async auditorAmpliaElPlazo() {
    await test.step('el auditor amplía el plazo de revisión del auditado', async () => {
      const antes = new Date((await this.informe()).fecha_fin_revision).getTime();
      const { p, lista, fila } = await this.fila('auditor', 'ejecucion');
      expect(await lista.abrirAcciones(fila)).toContain('Ampliar tiempo de revisión auditado');
      await lista.cerrarAcciones();
      await lista.accion(fila, 'Ampliar tiempo de revisión auditado');
      const modal = p.locator('mat-dialog-container').filter({ hasText: 'Ampliar tiempo de revisión' });
      await expect(modal).toBeVisible({ timeout: 30_000 });
      await modal.locator('mat-datepicker-toggle button').click();
      // Último día habilitado del mes visible, posterior al plazo actual
      const dias = p.locator('.mat-calendar-body-cell:not(.mat-calendar-body-disabled)');
      await expect(dias.first()).toBeVisible({ timeout: 15_000 });
      await dias.last().click();
      await modal.locator('button', { hasText: /Sí|Confirmar|Ampliar|Guardar/ }).last().click();
      await resolverAlertas(p);
      await expect
        .poll(async () => new Date((await this.informe()).fecha_fin_revision).getTime(), { timeout: 60_000, message: 'el plazo del auditado debe ampliarse' })
        .toBeGreaterThan(antes);
    });
  }

  /** Revisión del auditado: con `observar`, escribe una observación y termina; si no, acepta el informe. */
  async auditadoRevisaPreinforme(observar: boolean) {
    await test.step(observar ? 'el auditado revisa los hallazgos: observa y termina las observaciones' : 'el auditado acepta el informe sin observaciones', async () => {
      const { p, lista, fila } = await this.fila('jefe-dependencia', 'ejecucion');
      expect(await lista.abrirAcciones(fila)).toEqual(['Ver Documentos del informe']);
      await lista.cerrarAcciones();
      await lista.accion(fila, 'Ver Documentos del informe');
      if (!observar) {
        const aceptar = p.locator('button', { hasText: 'Aceptar informe' });
        await expect(aceptar).toBeVisible({ timeout: 90_000 });
        await aceptar.click();
        const alertas = await resolverAlertas(p, { timeout: 240_000 });
        expect(alertas.join(' ')).toMatch(/decidido|aceptad|etapa final/i);
        await this.estado(EJEC.CREANDO_INFORME_FINAL, 'sin observaciones pasa a crear el informe final');
        const historial = (await this.crud.listar(`auditoria-estado?query=auditoria_id:${this.auditoriaId},activo:true&limit=0`)).map((e) => e.estado_id);
        expect(historial, 'el historial conserva la aprobación del auditado').toContain(EJEC.APROBADO_PREINFORME_AUDITADO);
        return;
      }
      const revisar = p.locator('button', { hasText: 'Revisar hallazgos' });
      await expect(revisar).toBeVisible({ timeout: 90_000 });
      await revisar.click();
      await expect(p).toHaveURL(/editar-informe\/.*step=4/, { timeout: 90_000 });
      const editor = p.locator('.ql-editor[data-placeholder="Ingrese su observación..."]').filter({ visible: true }).first();
      await expect(editor).toBeVisible({ timeout: 60_000 });
      await editor.fill(`${this.marca} observación del auditado sobre el hallazgo`);
      await p.locator('button', { hasText: 'Guardar observación' }).filter({ visible: true }).first().click();
      await resolverAlertas(p);
      const [hallazgo] = await this.crud.listar(`hallazgo?query=auditoria_id:${this.auditoriaId},activo:true&limit=0`);
      const observaciones = await this.crud.listar(`observacion?query=hallazgo_id:${hallazgo._id},activo:true&limit=0`);
      expect(observaciones).toHaveLength(1);
      expect(observaciones[0].usuario_rol).toBe('JEFE_DEPENDENCIA');
      expect(observaciones[0].observacion).toContain('observación');
      await p.locator('button', { hasText: 'Terminar observaciones' }).filter({ visible: true }).first().click();
      const alertas = await resolverAlertas(p, { timeout: 240_000 });
      expect(alertas.join(' ')).toContain('Todas las dependencias han decidido');
      await this.estado(EJEC.CREANDO_INFORME_FINAL, 'con todas las dependencias decididas pasa a crear el informe final');
      const historial = (await this.crud.listar(`auditoria-estado?query=auditoria_id:${this.auditoriaId},activo:true&limit=0`)).map((e) => e.estado_id);
      expect(historial, 'el historial conserva la decisión con observaciones').toContain(EJEC.OBSERVACIONES_PREINFORME_AUDITADO);
    });
  }

  /** Tras las observaciones del auditado, el auditor rechaza el hallazgo (queda marcado y con quién lo rechazó). */
  async auditorRechazaElHallazgo() {
    await test.step('el auditor rechaza el hallazgo observado: queda marcado como rechazado', async () => {
      const { lista, fila } = await this.fila('auditor', 'ejecucion');
      await lista.accion(fila, 'Editar Informe');
      const pagina = new InformeAuditoriaPage(this.auditor);
      await pagina.esperarCarga();
      await this.auditor.locator('mat-stepper .mat-step-header', { hasText: 'Revisión de hallazgos' }).first().click();
      const rechazar = this.auditor.locator('button', { hasText: 'Rechazar hallazgo' }).filter({ visible: true }).first();
      await expect(rechazar).toBeVisible({ timeout: 60_000 });
      await rechazar.click();
      const alertas = await resolverAlertas(this.auditor, { hasta: /Hallazgo rechazado/i, timeout: 120_000 });
      expect(alertas.join(' ')).toContain('Hallazgo rechazado');
      const [hallazgo] = await this.crud.listar(`hallazgo?query=auditoria_id:${this.auditoriaId},activo:true&limit=0`);
      expect(hallazgo.rechazado, 'el hallazgo queda rechazado').toBe(true);
      expect(hallazgo.rechazado_por, 'queda quién lo rechazó').toBeTruthy();
      await expect(this.auditor.getByText('Hallazgo rechazado').first(), 'la pantalla lo muestra rechazado').toBeVisible({ timeout: 60_000 });
      await expect(this.auditor.locator('button', { hasText: 'Rechazar hallazgo' }).filter({ visible: true }), 'ya no se puede rechazar de nuevo').toHaveCount(0);
    });
  }

  // ── Ejecución: informe final ────────────────────────────────────────────────────────────────────

  /** Respuesta del auditor (a la observación, si la hubo), respuesta preliminar e informe final (PDF) y envío al Jefe. */
  async informeFinalCompletoYEnviado(hayObservacion: boolean) {
    const { marca, auditor } = this;
    await test.step('el auditor responde, redacta la respuesta preliminar y guarda el informe final', async () => {
      const { lista, fila } = await this.fila('auditor', 'ejecucion');
      expect(await lista.abrirAcciones(fila)).toEqual(['Editar Informe', 'Ver Documentos del informe', 'Enviar a Aprobación por Jefe']);
      await lista.cerrarAcciones();
      await lista.accion(fila, 'Editar Informe');
      const pagina = new InformeAuditoriaPage(auditor);
      await pagina.esperarCarga();
      const irAlPaso = (nombre: string) => auditor.locator('mat-stepper .mat-step-header', { hasText: nombre }).first().click();
      if (hayObservacion) {
        await irAlPaso('Revisión de hallazgos');
        await auditor.locator('.ql-editor[data-placeholder="Ingrese la observación del auditor..."]').filter({ visible: true }).first().fill(`${marca} respuesta del auditor a la observación`);
        await auditor.locator('button', { hasText: 'Guardar observación' }).filter({ visible: true }).first().click();
        await resolverAlertas(auditor);
        const [hallazgo] = await this.crud.listar(`hallazgo?query=auditoria_id:${this.auditoriaId},activo:true&limit=0`);
        expect(await this.crud.listar(`observacion?query=hallazgo_id:${hallazgo._id},activo:true&limit=0`), 'queda la observación del auditado y la respuesta del auditor').toHaveLength(2);
      }
      await irAlPaso('Respuesta Preliminar');
      await pagina.llenarAspectosGenerales(`${marca} respuesta preliminar del auditor`);
      await auditor.locator('button', { hasText: /^\s*Guardar\s*$/ }).filter({ visible: true }).first().click();
      await resolverAlertas(auditor);
      expect((await this.informe()).respuesta_preliminar).toContain('respuesta');
      const final = () => this.documentos(environment.TIPO_DOCUMENTO_PARAMETROS.INFORME_FINAL);
      await pagina.generarYGuardarInforme(/Ver informe final/);
      await resolverAlertas(auditor);
      await expect.poll(async () => (await final()).length, { timeout: 120_000, message: 'el informe final debe quedar guardado' }).toBe(1);
    });
    await this.auditorEnviaAlJefe(EJEC.REVISION_INFORME_FINAL_JEFE, 'el informe final pasa a revisión del Jefe');
  }

  async jefeApruebaInformeFinal() {
    await test.step('el Jefe OCI aprueba el informe final con la fecha de emisión final: se firma y nace el plan de mejoramiento', async () => {
      const p = await this.revisarInformeComoJefe();
      const aprobar = p.locator('button', { hasText: 'Aprobar Informe Final' });
      await expect(aprobar).toBeVisible({ timeout: 90_000 });
      await aprobar.click();
      const modal = p.locator('mat-dialog-container').last();
      await expect(modal).toBeVisible({ timeout: 60_000 });
      // El campo es de solo lectura: la fecha se elige en el calendario (primer día habilitado, que respeta el mínimo)
      await modal.locator('mat-datepicker-toggle button').click();
      const dia = p.locator('.mat-calendar-body-cell:not(.mat-calendar-body-disabled)').first();
      await expect(dia).toBeVisible({ timeout: 15_000 });
      await dia.click();
      await expect(modal.locator('input[formcontrolname="fecha_emision_final"]')).not.toHaveValue('');
      await modal.locator('button', { hasText: 'Aprobar Informe Final' }).click();
      const alertas = await resolverAlertas(p, { timeout: 300_000, hasta: /aprobad/i });
      expect(alertas.join(' ')).toContain('aprobado');
      await this.estado(EJEC.APROBADO_INFORME_FINAL_JEFE, 'el informe final queda aprobado por el Jefe', 120_000);
      expect((await this.informe()).fecha_emision_final, 'queda la fecha de emisión final').toBeTruthy();
      const planes = await this.crud.listar(`plan-mejoramiento?query=auditoria_id:${this.auditoriaId},activo:true&limit=0`);
      expect(planes, 'al aprobar el informe final nace el plan de mejoramiento').toHaveLength(1);
      expect(planes[0].estado_id, 'el plan nace «sin plan»').toBe(environment.AUDITORIA_ESTADO.PLAN_MEJORAMIENTO.SIN_PLAN_MEJORAMIENTO);
      const [documento] = await this.documentos(environment.TIPO_DOCUMENTO_PARAMETROS.INFORME_FINAL);
      expect(documento?.metadatos?.firmado, 'el informe final queda firmado electrónicamente').toBe(true);
    });
  }

  /** Empalme con el Plan de Mejoramiento: el plan que nació «sin plan» aparece al auditado y al auditor en sus bandejas. */
  async planDeMejoramientoVisible() {
    await test.step('el plan que nació «sin plan» aparece en la bandeja del auditado y en la del auditor', async () => {
      const [plan] = await this.crud.listar(`plan-mejoramiento?query=auditoria_id:${this.auditoriaId},activo:true&limit=0`);
      expect(plan, 'existe el plan de la auditoría').toBeTruthy();
      const auditado = await this.pagina('jefe-dependencia');
      const bandejaAuditado = new FormulacionPlanesPage(auditado);
      await bandejaAuditado.abrirConVigencia('Registro de Planes de Mejoramiento', VIGENCIA_E2E);
      const filaAuditado = bandejaAuditado.filas.filter({ hasText: this.nombre });
      await expect(filaAuditado, 'el auditado ve su plan').toHaveCount(1, { timeout: 90_000 });
      await expect(filaAuditado).toContainText(/Sin plan|Sin formular/i);
      const auditor = await this.pagina('auditor');
      const bandejaAuditor = new FormulacionPlanesPage(auditor);
      await bandejaAuditor.abrirConVigencia('Bandeja de Revisión y Dictamen de Planes', VIGENCIA_E2E);
      await expect(bandejaAuditor.filas.filter({ hasText: this.nombre }), 'el auditor ve el plan en su bandeja').toHaveCount(1, { timeout: 90_000 });
    });
  }

  // ── Ejecución: seguimiento / informe (solo informe final) ───────────────────────────────────────

  private async filaSeguimiento(rol: string) {
    const p = await this.pagina(rol);
    const lista = new SeguimientoInformesPage(p);
    await lista.abrir();
    await lista.elegirVigencia(VIGENCIA_E2E);
    const fila = lista.filaSeguimiento(this.nombre);
    await expect(fila).toBeVisible({ timeout: 120_000 });
    return { p, lista, fila };
  }

  /** Informe de seguimiento completo (4 pasos) con su PDF en el gestor documental, y envío al Jefe. */
  async informeSeguimientoCompletoYEnviado() {
    const { marca, auditor } = this;
    await test.step('el auditor redacta el informe de seguimiento: información, aspectos generales y evaluados, conclusiones y PDF', async () => {
      const { lista, fila } = await this.filaSeguimiento('auditor');
      await lista.accion(fila, 'Editar Informe');
      await expect(auditor).toHaveURL(/seguimiento-informes\/editar-informe/, { timeout: 90_000 });
      await expect(auditor.locator('mat-stepper .mat-step-header').first()).toBeVisible({ timeout: 90_000 });
      const guardarYContinuar = auditor.locator('button', { hasText: 'Guardar y Continuar' }).filter({ visible: true }).first();
      const campo = (etiqueta: string) => auditor.locator('mat-form-field').filter({ hasText: etiqueta }).locator('input, textarea').first();
      const editores = () => auditor.locator('app-editor-enriquecido .ql-editor').filter({ visible: true });

      const fecha = campo('Fecha Emisión de Informe');
      await fecha.fill('05/05/2026');
      await fecha.press('Tab');
      await campo('Muestra').fill(`${marca} muestra del seguimiento`);
      await guardarYContinuar.click();
      await resolverAlertas(auditor);
      expect((await this.informe()).fecha_emision).toContain('2026-05-05');

      await editores().first().fill(`${marca} aspectos generales del seguimiento`);
      await guardarYContinuar.click();
      await resolverAlertas(auditor);
      expect((await this.informe()).aspecto_general).toContain('aspectos');

      const aspectos = auditor.locator('app-aspectos-evaluados-seguimiento');
      await aspectos.getByRole('button', { name: 'Agregar Tema' }).click();
      await aspectos.getByLabel('Nombre del Tema').first().fill(`${marca} Tema del seguimiento`);
      await aspectos.getByRole('button', { name: /Agregar Subtema/ }).click();
      await aspectos.getByLabel('Nombre del Subtema').first().fill(`${marca} Subtema del seguimiento`);
      const quills = aspectos.locator('quill-editor .ql-editor');
      for (let i = 0; i < await quills.count(); i++) await quills.nth(i).fill(`${marca} descripción ${i + 1}`);
      await guardarYContinuar.click();
      await resolverAlertas(auditor);
      expect((await this.crud.listar(`tema?query=informe_id:${(await this.informe())._id},activo:true&limit=0`)).length).toBe(1);

      await editores().nth(0).fill(`${marca} observaciones y conclusiones del seguimiento`);
      await editores().nth(1).fill(`${marca} nota del seguimiento`);
      await auditor.locator('button', { hasText: /^\s*Guardar\s*$/ }).filter({ visible: true }).first().click();
      await resolverAlertas(auditor);
      expect((await this.informe()).observacion_conclusion).toContain('conclusiones');

      const final = () => this.documentos(environment.TIPO_DOCUMENTO_PARAMETROS.INFORME_FINAL);
      await new InformeAuditoriaPage(auditor).generarYGuardarInforme(/Ver informe final/);
      await resolverAlertas(auditor);
      await expect.poll(async () => (await final()).length, { timeout: 120_000, message: 'el informe final debe quedar guardado' }).toBe(1);
    });
    await test.step('el auditor envía el informe a aprobación del Jefe', async () => {
      const { p, lista, fila } = await this.filaSeguimiento('auditor');
      await lista.accion(fila, 'Enviar a Aprobación por Jefe');
      await resolverAlertas(p);
      await this.estado(EJEC.REVISION_INFORME_FINAL_JEFE, 'el informe pasa a revisión del Jefe', 60_000);
    });
  }

  /** El Jefe abre «Ver Documentos del informe» del seguimiento. */
  private async revisarSeguimientoComoJefe() {
    const { p, lista, fila } = await this.filaSeguimiento('jefe-oci');
    await lista.accion(fila, 'Ver Documentos del informe');
    return p;
  }

  async jefeRechazaSeguimiento(motivo: string) {
    await test.step('el Jefe OCI rechaza el informe de seguimiento con su motivo', async () => {
      const p = await this.revisarSeguimientoComoJefe();
      const rechazar = p.locator('button', { hasText: 'Rechazar Informe' });
      await expect(rechazar).toBeVisible({ timeout: 90_000 });
      await rechazar.click();
      await this.rechazarEnModal(p, motivo);
      await this.estado(EJEC.RECHAZADO_INFORME_FINAL_JEFE, 'el informe queda rechazado por el Jefe');
      const rechazos = await this.crud.listar(`auditoria-estado?query=auditoria_id:${this.auditoriaId},estado_id:${EJEC.RECHAZADO_INFORME_FINAL_JEFE},activo:true&limit=0`);
      expect(rechazos.map((r) => r.observacion).join(' '), 'el motivo queda en el historial de estados').toContain(motivo);
    });
  }

  /** El auditor ve el motivo en «Historial de Observaciones» y reenvía el informe de seguimiento. */
  async auditorVeElRechazoDelSeguimientoYReenvia(motivo: string) {
    await test.step('el auditor ve el motivo en el historial de observaciones y reenvía a aprobación del Jefe', async () => {
      const { p, lista, fila } = await this.filaSeguimiento('auditor');
      await lista.accion(fila, 'Historial de Observaciones');
      const historial = p.locator('mat-dialog-container').last();
      await expect(historial).toContainText(motivo, { timeout: 60_000 });
      await historial.locator('button', { hasText: /Regresar|Cerrar/ }).first().click();
      await lista.accion(fila, 'Enviar a Aprobación por Jefe');
      await resolverAlertas(p);
      await this.estado(EJEC.REVISION_INFORME_FINAL_JEFE, 'el informe vuelve a revisión del Jefe', 60_000);
    });
  }

  /** El Jefe aprueba el informe de seguimiento: se firma, queda aprobado y NO nace plan de mejoramiento. */
  async jefeApruebaSeguimiento() {
    await test.step('el Jefe OCI aprueba el informe de seguimiento: se firma y no se crea plan de mejoramiento', async () => {
      const p = await this.revisarSeguimientoComoJefe();
      const aprobar = p.locator('button', { hasText: 'Aprobar y Enviar informe' });
      await expect(aprobar).toBeVisible({ timeout: 90_000 });
      await aprobar.click();
      await resolverAlertas(p, { timeout: 300_000, hasta: /aprobad|enviad/i });
      await this.estado(EJEC.APROBADO_INFORME_FINAL_JEFE, 'el informe queda aprobado por el Jefe', 120_000);
      const [documento] = await this.documentos(environment.TIPO_DOCUMENTO_PARAMETROS.INFORME_FINAL);
      expect(documento?.metadatos?.firmado, 'el informe queda firmado electrónicamente').toBe(true);
      expect(await this.crud.listar(`plan-mejoramiento?query=auditoria_id:${this.auditoriaId},activo:true&limit=0`), 'un seguimiento no crea plan de mejoramiento').toHaveLength(0);
    });
  }

  // ── Planeación: seguimiento / informe (3 pasos, sin cartas de representación) ────────────────────

  /** Programa del seguimiento: información, actividades, oficio generado y compromiso ético, y envío al Jefe. */
  async seguimientoProgramaCompletoYEnviado() {
    const { marca, auditoriaId, crud, auditor } = this;
    await test.step('el auditor completa el programa del seguimiento (información, actividades, documentos) y lo envía al Jefe', async () => {
      const { lista, fila } = await this.fila('auditor', 'planeacion-seguimiento');
      await lista.accion(fila, 'Editar Auditoría');
      const editar = new EditarAuditoriaPage(auditor);
      await editar.esperarCarga();
      await editar.llenarInformacion({
        numero: 1, consecutivoOci: `${marca}-OCI`, fechaInicial: '03/03/2026', fechaFinal: '04/04/2026',
        objetivo: `${marca} Verificar el seguimiento a los compromisos del proceso.`,
        alcance: `${marca} Compromisos vigentes de la dependencia.`,
        criterios: `${marca} Normatividad aplicable al seguimiento.`,
      });
      await editar.editor('Escriba aquí los temas a tratar en la auditoría').fill(`${marca} Solicitud de información del seguimiento`);
      await editar.botonGuardarYContinuar.click();
      await resolverAlertas(auditor);
      await this.estado(PLAN.CREANDO_PROGRAMA, 'el seguimiento pasa a creando programa', 60_000);
      expect((await crud.listar(`auditoria?query=_id:${auditoriaId}&limit=1`))[0].consecutivo_OCI).toBe(`${marca}-OCI`);

      await expect(editar.botonCrearActividad).toBeVisible({ timeout: 30_000 });
      await editar.crearActividad({ nombre: `${marca} Verificación`, fechaInicio: '03/03/2026', fechaFin: '04/04/2026' });
      await resolverAlertas(auditor);
      await expect.poll(async () => (await crud.listar(`actividad?query=auditoria_id:${auditoriaId},activo:true&limit=0`)).length, { timeout: 60_000 }).toBe(1);
      await editar.continuar();

      await editar.generarYGuardar('Oficio');
      await resolverAlertas(auditor);
      await expect.poll(async () => (await this.documentos()).length, { timeout: 120_000, message: 'el oficio debe quedar registrado' }).toBeGreaterThanOrEqual(1);
      const antes = (await this.documentos()).length;
      await editar.cargarCompromisoEtico(path.join(FIXTURES, 'acta-e2e.pdf'));
      await resolverAlertas(auditor);
      await expect.poll(async () => (await this.documentos()).length, { timeout: 120_000, message: 'el compromiso ético debe quedar registrado' }).toBeGreaterThan(antes);
      await editar.enviarAAprobacion(`${marca} seguimiento listo para revisión`);
      await resolverAlertas(auditor);
      await this.estado(PLAN.REVISION_PROGRAMA_JEFE, 'el seguimiento pasa a revisión del Jefe', 60_000);
    });
  }

  /** Seguimiento: el auditado revisa el programa y lo aprueba (sin cartas de representación) para devolverlo al auditor. */
  async auditadoApruebaProgramaDelSeguimiento() {
    await test.step('el auditado aprueba el programa del seguimiento y lo envía al auditor', async () => {
      const { p, lista, fila } = await this.fila('jefe-dependencia', 'planeacion-seguimiento');
      await lista.accion(fila, 'Revisar Auditoría');
      const revision = new RevisionDocumentosPage(p);
      await revision.esperarCarga();
      await expect(revision.botonPrincipal).toContainText('Aprobar y enviar');
      await revision.botonPrincipal.click();
      await resolverAlertas(p, { hasta: /enviada al auditor/i, timeout: 120_000 });
      await this.estado(PLAN.APROBADO_PROGRAMA_AUDITADO, 'la auditoría queda aprobada por el auditado');
    });
  }
}
