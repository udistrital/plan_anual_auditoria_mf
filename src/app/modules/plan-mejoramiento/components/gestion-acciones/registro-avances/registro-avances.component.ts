import { ChangeDetectorRef, Component, HostListener, OnDestroy, OnInit } from '@angular/core';
import { PageEvent } from '@angular/material/paginator';
import { ActivatedRoute, Router } from '@angular/router';
import { MatDialog, MatDialogConfig } from '@angular/material/dialog';
import { catchError, EMPTY, firstValueFrom, forkJoin, map, Observable, of, switchMap } from 'rxjs';
import { Auditoria, tituloYSubtituloAuditoria } from 'src/app/shared/data/models/auditoria';
import { PlanAnualAuditoriaMid } from 'src/app/core/services/plan-anual-auditoria-mid.service';
import { PlanAnualAuditoriaService } from 'src/app/core/services/plan-anual-auditoria.service';
import { AlertService } from 'src/app/shared/services/alert.service';
import { UserService } from 'src/app/core/services/user.service';
import { CargarArchivoComponent } from 'src/app/shared/elements/components/cargar-archivo/cargar-archivo.component';
import { environment } from 'src/environments/environment';
import { ModalVerDocumentoComponent } from 'src/app/shared/elements/components/dialogs/modal-ver-documento/modal-ver-documento.component';
import { RolService } from 'src/app/core/services/rol.service';
import { ReferenciaPdfService } from 'src/app/core/services/referencia-pdf.service';
import type { DocumentoReferenciaPdf } from 'src/app/core/services/referencia-pdf.service';
import { NuxeoService } from 'src/app/core/services/nuxeo.service';
import { DescargaError, DescargaService, MENSAJE_DOCUMENTO_NO_DISPONIBLE } from 'src/app/shared/services/descarga.service';
import { TercerosService } from 'src/app/shared/services/terceros.service';
import { CriterioEvaluacion, TIPOS_ACCION, criterioPorId, nombreRol } from './registro-avances.utilidades';
import { ValoresCalificacion } from './formulario-calificacion/formulario-calificacion.component';
import { DatosFichaAccion, PanelFichaAccionComponent, PestanaFicha } from './panel-ficha-accion/panel-ficha-accion.component';
import { CalificacionHistorial, PanelHistorialCalificacionesComponent } from './panel-historial-calificaciones/panel-historial-calificaciones.component';
import { DatosPanelForo, PanelForoAccionComponent } from './panel-foro-accion/panel-foro-accion.component';
import { EntradaNotificacionPlan, NotificacionesPlanMejoramientoService } from 'src/app/shared/services/notificaciones-plan-mejoramiento.service';
import { nombreTercero } from "src/app/shared/utils/nombre-completo.util";
import { ConsultaEvidencias, FILTROS_TIPO_EVIDENCIA, TAMANO_PAGINA_EVIDENCIAS } from 'src/app/shared/utils/evidencias-consulta.util';
import { datosDeDescarga, esImagen, extensionesPermitidasTexto, iconoEvidencia, MENSAJE_SIN_VISTA_PREVIA, puedeVerse, tipoMimeDe } from 'src/app/shared/utils/evidencias-cargue.util';
import { agruparPorCarga, CargueBloqueadoError, crearEstadoCargue, EstadoCargue, GrupoCarga, ItemCargue, metadatosDeCarga, subirEnSecuencia } from './cargue-evidencias';
import { ProgresoCargueEvidenciasComponent } from './progreso-cargue-evidencias/progreso-cargue-evidencias.component';

/** Tipo de documento de las evidencias de avance de una acción. */
const TIPO_EVIDENCIA = environment.TIPO_DOCUMENTO_PARAMETROS.SOPORTE_AVANCE_ACCIONES;

interface DocumentoAvances extends DocumentoReferenciaPdf {
  tipoArchivo: string;
  usuario: string;
  rol: string;
  archivo?: File
}

interface Calificacion {
  _id?: string;
  accion_mejora_id: string;
  auditor_id: number;
  calificacion: number;
  criterio_evaluacion?: number;
  observacion: string;
  fecha_calificacion: Date;
  actual: boolean;
  activo?: boolean;
}

/**
 * Prioridad del rol con el que se consulta el foro de la acción. El MID decide
 * quién puede comentar; aquí solo se elige con qué rol se consulta cuando el
 * usuario tiene varios. El Ejecutor va antes que los roles de dependencia: quien
 * es Ejecutor y Jefe/Asistente de Dependencia entra como Ejecutor, para comentar
 * en las acciones de los planes que tiene asignados (ejecutor_plan).
 */
export const PRIORIDAD_ROL_FORO: string[] = [
  environment.ROL.JEFE,
  environment.ROL.AUDITOR_EXPERTO,
  environment.ROL.AUDITOR,
  environment.ROL.AUDITOR_ASISTENTE,
  environment.ROL.SECRETARIO,
  environment.ROL.EJECUTOR,
  environment.ROL.JEFE_DEPENDENCIA,
  environment.ROL.ASISTENTE_DEPENDENCIA,
  environment.ROL.ADMIN,
];

/** Configuración común de los paneles laterales (ficha, historial y foro). */
const CONFIG_PANEL_LATERAL: MatDialogConfig = {
  position: { right: '0', top: '0' },
  height: '100vh',
  width: '520px',
  maxWidth: '100vw',
  maxHeight: '100vh',
  panelClass: 'panel-lateral',
  autoFocus: 'dialog',
};

@Component({
  selector: 'app-registro-avances',
  templateUrl: './registro-avances.component.html',
  styleUrl: './registro-avances.component.css',
  standalone: false,
})
export class RegistroAvancesComponent implements OnInit, OnDestroy {
  readonly nombreRol = nombreRol;

  accionId!: string;
  accion: any = null;
  hallazgo: any = null;
  auditoria: Auditoria | null = null;
  responsables: any[] = [];
  /** Auditores vigentes del plan: deciden quién revisa y califica. */
  auditores: any[] = [];
  /** Todos los auditores que ha tenido el plan: nombran al autor de calificaciones antiguas. */
  auditoresHistorial: any[] = [];
  /** Evidencias de la página que se está viendo (la lista se pagina en el servidor). */
  documentos: DocumentoAvances[] = [];
  /** La misma página agrupada por carga (se recalcula cada vez que cambia la lista). */
  grupos: GrupoCarga<DocumentoAvances>[] = [];
  /** Total que deja el filtro vigente (para el paginador) y total de la acción sin filtros (para el encabezado). */
  totalDocumentos = 0;
  totalGuardados = 0;
  pagina = 0;
  readonly tamanoPagina = TAMANO_PAGINA_EVIDENCIAS;
  textoBusqueda = '';
  autorBusqueda = '';
  tipoFiltro = '';
  readonly filtrosTipo = FILTROS_TIPO_EVIDENCIA;
  cargandoEvidencias = false;
  errorEvidencias = false;
  private temporizadorBusqueda?: ReturnType<typeof setTimeout>;
  calificaciones: Calificacion[] = [];
  calificacionActual: Calificacion | null = null;

  cargando = true;
  errorCarga = false;
  habilitado = true;
  editandoCalificacion = false;
  guardandoCalificacion = false;

  usuarioId = 0;
  roles: string[] = [];

  /** Hay evidencias subiéndose: se avisa antes de recargar o salir de la pantalla (#980). */
  subiendoEvidencias = false;
  private reintentando = false;
  /** Número de la última consulta de la lista: una respuesta de una anterior se descarta. */
  private peticionEvidencias = 0;
  readonly iconoEvidencia = iconoEvidencia;
  readonly puedeVerse = puedeVerse;
  readonly mensajeSinVistaPrevia = MENSAJE_SIN_VISTA_PREVIA;
  readonly formatosPermitidos = extensionesPermitidasTexto();

  constructor(
    private readonly route: ActivatedRoute,
    private readonly router: Router,
    private readonly planAuditoriaMid: PlanAnualAuditoriaMid,
    private readonly planAuditoriaCrud: PlanAnualAuditoriaService,
    private readonly changeDetector: ChangeDetectorRef,
    private readonly alertService: AlertService,
    private readonly userService: UserService,
    private readonly rolService: RolService,
    private readonly dialog: MatDialog,
    private readonly referenciaService: ReferenciaPdfService,
    private readonly gestorDocumentalService: NuxeoService,
    private readonly descargaService: DescargaService,
    private readonly tercerosService: TercerosService,
    private readonly notificacionesPlan: NotificacionesPlanMejoramientoService
  ) { }

  ngOnInit(): void {
    this.accionId = this.route.snapshot.paramMap.get("id")!;
    this.roles = this.rolService.getRoles();
    this.userService.getPersonaId()
      .then(id => {
        this.usuarioId = id;
        this.obtenerDatos(this.accionId);
      })
      .catch((err) => {
        // Sin persona_id (sesión vencida o borrada) no se puede decidir la variante: se ofrece reintentar
        console.error(err);
        this.errorCarga = true;
        this.cargando = false;
      });
  }

  // ─── Carga de datos ─────────────────────────────────────────────────────────

  obtenerDatos(accionId: string) {
    this.cargando = true;
    this.errorCarga = false;
    forkJoin({
      accion: this.planAuditoriaCrud.get(`accion-mejora?query=_id:${accionId}&populate=true`),
      responsables: this.planAuditoriaMid.get(`responsable-accion?query=activo:true,accion_mejora_id:${accionId}`),
      calificaciones: this.planAuditoriaCrud.get(`calificacion-accion?query=activo:true,accion_mejora_id:${accionId}&sortby=fecha_calificacion&order=desc&limit=0`),
      // Solo la primera página de evidencias (#980): la lista puede tener cientos y se pagina en el servidor
      documentos: this.referenciaService.consultarDocumentosPaginados(accionId, TIPO_EVIDENCIA, { limit: this.tamanoPagina }).pipe(
        // Un fallo de la lista no tumba la pantalla: se avisa en la lista, con «Reintentar»
        catchError((error) => {
          console.error(error);
          return of({ documentos: [] as DocumentoReferenciaPdf[], total: 0, fallo: true });
        }),
      ),
    }).pipe(
      switchMap(({ accion, responsables, calificaciones, documentos }) => {
        this.accion = accion?.Data?.[0] ?? null;
        this.habilitado = Boolean(this.accion?.en_revision);
        this.hallazgo = this.accion?.hallazgo_id;
        this.responsables = responsables?.Data || [];
        this.calificaciones = (calificaciones?.Data || []).map((c: Calificacion) => ({
          ...c,
          fecha_calificacion: new Date(c.fecha_calificacion),
        }));
        this.calificacionActual = this.calificaciones.find(c => c.actual) ?? null;
        this.documentos = (documentos.documentos as DocumentoAvances[]) || [];
        this.totalDocumentos = documentos.total;
        this.totalGuardados = documentos.total;
        this.errorEvidencias = 'fallo' in documentos;
        this.completarDatosDocs();
        return forkJoin({
          auditoria: this.planAuditoriaMid.get(`auditoria/${this.hallazgo?.auditoria_id}`),
          // Todos los auditores del plan (también los retirados) para mostrar quién emitió cada calificación
          auditores_plan: this.planAuditoriaMid.get(`plan-mejoramiento-auditor?query=plan_mejoramiento_id:${this.accion?.plan_mejoramiento_id?._id}&limit=0`)
        });
      }),
      catchError((err) => {
        // Sin los auditores del plan no se sabe qué variante mostrar: se ofrece reintentar en lugar de una vista incompleta
        console.error(err);
        this.errorCarga = true;
        this.cargando = false;
        this.changeDetector.detectChanges();
        return EMPTY;
      }),
    ).subscribe(({ auditoria, auditores_plan }) => {
      this.errorCarga = false;
      this.auditoria = auditoria?.Data ?? null;
      this.auditoresHistorial = auditores_plan?.Data || [];
      // Solo los auditores vigentes califican: los retirados del plan quedan con activo:false
      this.auditores = this.auditoresHistorial.filter(a => a.activo);
      // Solo el auditor asignado al plan califica, y el formulario se abre si aún no hay calificación (G-03)
      this.editandoCalificacion = this.esAuditorAsignado() && !this.calificacionActual;
      this.cargando = false;
      this.changeDetector.detectChanges();
    });
  }

  completarDatosDocs() {
    for (const doc of this.documentos) {
      const metadata = doc.metadatos;
      doc.nombre = metadata?.['nombre'] || 'Sin nombre';
      doc.rol = metadata?.['rol'] || '';
      doc.usuario = metadata?.['creado_por'];
      doc.tipoArchivo = tipoMimeDe(doc.nombre);
    }
    this.grupos = agruparPorCarga(this.documentos);
  }

  /** Los encabezados por carga solo se muestran si algún documento de la página pertenece a una. */
  get hayGrupos(): boolean {
    return this.grupos.some((g) => g.cargaId);
  }

  // ─── Datos derivados para la vista ──────────────────────────────────────────

  get tipoAccionNombre(): string {
    return TIPOS_ACCION[this.accion?.tipo_id] ?? '—';
  }

  get dependenciasLideres(): any[] {
    const lideres = this.responsables.filter(r => r.dependencia_lider);
    return lideres.length ? lideres : (this.auditoria?.datos_dependencias ?? []);
  }

  get dependenciasApoyo(): any[] {
    return this.responsables.filter(r => !r.dependencia_lider);
  }

  get nombreDependencia(): string {
    return this.dependenciasLideres.map(d => d.dependencia_nombre).filter(Boolean).join(', ') || '—';
  }

  get nombreAuditoria(): string {
    if (!this.auditoria) return '';
    return tituloYSubtituloAuditoria(this.auditoria);
  }

  /** Documentos guardados de la acción (todos, no solo los de la página ni los que deja el filtro). */
  get documentosGuardados(): number {
    return this.totalGuardados;
  }

  // ─── Lista de evidencias: página, búsqueda y filtros (#980) ─────────────────

  get hayFiltros(): boolean {
    return Boolean(this.textoBusqueda.trim() || this.autorBusqueda.trim() || this.tipoFiltro);
  }

  private consultaActual(): ConsultaEvidencias {
    return {
      texto: this.textoBusqueda,
      autor: this.autorBusqueda,
      tipo: this.tipoFiltro,
      limit: this.tamanoPagina,
      offset: this.pagina * this.tamanoPagina,
    };
  }

  /** Pide al servidor la página actual con los filtros vigentes. Un fallo conserva lo que ya se veía. */
  async cargarEvidencias(): Promise<void> {
    const peticion = ++this.peticionEvidencias;
    this.cargandoEvidencias = true;
    this.changeDetector.detectChanges();
    try {
      const { documentos, total } = await firstValueFrom(
        this.referenciaService.consultarDocumentosPaginados(this.accionId, TIPO_EVIDENCIA, this.consultaActual()),
      );
      // Una respuesta que llega después de pedir otra consulta ya no corresponde a lo que se ve: se descarta
      if (peticion !== this.peticionEvidencias) return;
      // Si se borró lo último de la página, se vuelve a la anterior (solo si realmente retrocede: el total del servidor
      // puede incluir filas que no se muestran y así no se repite la misma consulta sin fin)
      const ultimaPagina = Math.max(0, Math.ceil(total / this.tamanoPagina) - 1);
      if (!documentos.length && total > 0 && ultimaPagina < this.pagina) {
        this.pagina = ultimaPagina;
        return this.cargarEvidencias();
      }
      this.documentos = documentos as DocumentoAvances[];
      this.totalDocumentos = total;
      if (!this.hayFiltros) this.totalGuardados = total;
      this.errorEvidencias = false;
      this.completarDatosDocs();
    } catch (error) {
      if (peticion !== this.peticionEvidencias) return;
      console.error(error);
      this.errorEvidencias = true;
      this.alertService.showErrorAlert('No se pudieron cargar las evidencias. Intente de nuevo.');
    } finally {
      if (peticion === this.peticionEvidencias) {
        this.cargandoEvidencias = false;
        this.changeDetector.detectChanges();
      }
    }
  }

  alCambiarPagina(evento: PageEvent): void {
    this.pagina = evento.pageIndex;
    void this.cargarEvidencias();
  }

  /** Mientras el usuario escribe se espera una pausa antes de consultar (no se pide una página por tecla). */
  alEscribirBusqueda(): void {
    clearTimeout(this.temporizadorBusqueda);
    this.temporizadorBusqueda = setTimeout(() => this.aplicarFiltros(), 400);
  }

  aplicarFiltros(): void {
    clearTimeout(this.temporizadorBusqueda);
    this.pagina = 0;
    void this.cargarEvidencias();
  }

  limpiarFiltros(): void {
    this.textoBusqueda = '';
    this.autorBusqueda = '';
    this.tipoFiltro = '';
    this.aplicarFiltros();
  }

  ngOnDestroy(): void {
    clearTimeout(this.temporizadorBusqueda);
  }

  /**
   * Jefe OCI y Auditor Experto solo bloquean y habilitan el cargue (desde el listado, de todo el plan): no suben
   * evidencias. Se usa la misma prioridad de roles que el foro, donde ambos van primero (#980).
   */
  get soloBloqueaCargue(): boolean {
    const rol = this.rolService.getRolPrioritario(PRIORIDAD_ROL_FORO);
    return rol === environment.ROL.JEFE || rol === environment.ROL.AUDITOR_EXPERTO;
  }

  get puedeCargarEvidencias(): boolean {
    return !this.esAuditorAsignado() && !this.soloBloqueaCargue;
  }

  get criterioActual(): CriterioEvaluacion | undefined {
    return criterioPorId(this.calificacionActual?.criterio_evaluacion);
  }

  nombreAuditor(auditorId: number): string {
    return this.auditoresHistorial.find(a => a.auditor_id === auditorId)?.auditor_nombre ?? 'Auditor de Control Interno';
  }

  esAuditorAsignado(): boolean {
    return this.auditores.some(auditor => auditor.auditor_id === this.usuarioId);
  }

  /**
   * NOT-009, 010 y 011: avisos por acción a las dependencias responsables y a sus ejecutores. Pueden salir muchas veces,
   * por eso tienen un interruptor rápido (`NOTIFICACIONES_POR_ACCION_HABILITADAS`) y no se repiten el mismo día.
   */
  private notificarPorAccion(
    evento: 'cargue_bloqueado' | 'cargue_habilitado' | 'calificacion_registrada',
    extra: Partial<EntradaNotificacionPlan> = {}
  ): void {
    const planId = this.accion?.plan_mejoramiento_id?._id ?? this.accion?.plan_mejoramiento_id;
    if (!planId) return;
    void this.notificacionesPlan.notificar({
      evento,
      planId,
      accionId: this.accionId,
      accionCode: String(this.accion?.no_accion ?? ''),
      rol: this.rolService.getRolPrioritario(this.roles),
      ...extra,
    });
  }

  // ─── Cargue de evidencias (auditor) ─────────────────────────────────────────

  alternarCargue() {
    const habilitar = !this.habilitado;
    const [mensaje, titulo] = habilitar
      ? ['¿Está seguro de habilitar la subida de documentos al auditado?', 'Habilitar cargue']
      : ['¿Está seguro de bloquear el cargue para revisar? La dependencia no podrá subir documentos hasta que lo habilite de nuevo.', 'Bloquear cargue'];
    this.alertService.showConfirmAlert(mensaje, titulo).then((resp) => {
      if (!resp.isConfirmed) return;
      const accionPayload = {
        ...this.accion,
        en_revision: habilitar,
        plan_mejoramiento_id: this.accion?.plan_mejoramiento_id?._id ?? this.accion?.plan_mejoramiento_id,
        hallazgo_id: this.accion?.hallazgo_id?._id ?? this.accion?.hallazgo_id,
      };
      this.planAuditoriaCrud.put(`accion-mejora/${this.accionId}`, accionPayload).subscribe({
        next: () => {
          this.accion.en_revision = habilitar;
          this.habilitado = habilitar;
          this.notificarPorAccion(habilitar ? 'cargue_habilitado' : 'cargue_bloqueado');
          this.alertService.showSuccessAlert(habilitar
            ? 'Se ha habilitado el cargue de documentos para esta acción.'
            : 'Se ha bloqueado el cargue de documentos para esta acción.');
        },
        error: () => this.alertService.showErrorAlert('No se pudo actualizar el estado del cargue.'),
      });
    });
  }

  // ─── Evidencias ─────────────────────────────────────────────────────────────

  /** Elige varios archivos; al confirmar se validan y se suben de a uno, sin paso «Guardar» posterior (#980). */
  agregarDocumento() {
    if (!this.habilitado || !this.puedeCargarEvidencias || this.subiendoEvidencias) return;
    const ref = this.dialog.open(CargarArchivoComponent, {
      width: "800px",
      data: {
        tipoArchivo: "pdf",
        id: this.accionId,
        cargaLambda: false,
        soloSeleccionar: true,
        multiple: true,
      }
    });
    ref.afterClosed().subscribe((data) => {
      const documentos = data?.documentos as { archivo: File; nombre: string }[] | undefined;
      if (documentos?.length) void this.iniciarCargue(documentos);
    });
  }

  async verDocumento(index: number) {
    const docSeleccionado = this.documentos[index];
    let base64Doc: string;
    if (docSeleccionado.nuxeo_enlace) {
      base64Doc = await this.gestorDocumentalService.obtenerPorUUID(docSeleccionado.nuxeo_enlace);
    } else {
      base64Doc = await this.gestorDocumentalService.fileABase64(docSeleccionado.archivo) as string;
    }
    // Las imágenes se muestran con <img>; el PDF, con el visor de siempre
    const data = esImagen(docSeleccionado.nombre)
      ? { modoImagen: true, base64: base64Doc, tipo: tipoMimeDe(docSeleccionado.nombre), titulo: docSeleccionado.nombre }
      : base64Doc;
    this.dialog.open(ModalVerDocumentoComponent, {
      width: "1000px",
      data,
      autoFocus: false,
    });
  }

  /** Autor de los documentos: se consulta una sola vez; sin él no se carga nada (no se guarda un documento sin autor). */
  private async obtenerAutor(): Promise<{ usuario: string; rol: string } | null> {
    try {
      const usuario = nombreTercero(await firstValueFrom(this.tercerosService.getTerceroById(this.usuarioId)));
      if (!usuario) throw new Error('El tercero no tiene nombre');
      return { usuario, rol: this.rolService.getRolPrioritario(PRIORIDAD_ROL_FORO) ?? '' };
    } catch (error) {
      console.error(error);
      this.alertService.showErrorAlert('No se pudo verificar su usuario, por eso no se cargó ningún archivo. Intente de nuevo.');
      return null;
    }
  }

  private async iniciarCargue(documentos: { archivo: File; nombre: string }[]) {
    const autor = await this.obtenerAutor();
    if (!autor) return;
    // Lo nuevo se ve arriba de la lista: sin filtros y en la primera página
    if (this.hayFiltros || this.pagina > 0) {
      this.textoBusqueda = '';
      this.autorBusqueda = '';
      this.tipoFiltro = '';
      this.pagina = 0;
      await this.cargarEvidencias();
    }
    const estado = crearEstadoCargue(documentos);
    this.dialog.open(ProgresoCargueEvidenciasComponent, {
      width: '640px',
      disableClose: true,
      autoFocus: 'dialog',
      data: { estado, reintentar: () => void this.reintentarCargue(estado, autor) },
    });
    await this.subirPendientes(estado, autor);
  }

  private async subirPendientes(estado: EstadoCargue, autor: { usuario: string; rol: string }, nombresGuardados?: Set<string>) {
    this.subiendoEvidencias = true;
    try {
      await subirEnSecuencia(estado, (item) => this.subirUno(item, autor, estado), {
        existe: nombresGuardados ? (item) => nombresGuardados.has(item.nombre) : undefined,
        alCambiar: () => this.changeDetector.detectChanges(),
      });
    } finally {
      this.subiendoEvidencias = false;
      this.changeDetector.detectChanges();
      // La lista queda como la tiene el servidor (con lo que se guardó y en su orden)
      await this.cargarEvidencias();
    }
  }

  /**
   * El cargue puede bloquearse (por la acción o de forma masiva) con la pantalla ya abierta: antes de cada archivo se
   * vuelve a leer `en_revision` y, si ya no está habilitado, no se sube y la pantalla pasa a «bloqueado» (#980).
   */
  private async verificarCargueHabilitado(): Promise<void> {
    const res: any = await firstValueFrom(this.planAuditoriaCrud.get(`accion-mejora?query=_id:${this.accionId}&fields=en_revision&limit=1`));
    if (res?.Data?.[0]?.en_revision !== true) {
      this.habilitado = false;
      if (this.accion) this.accion.en_revision = false;
      this.changeDetector.detectChanges();
      throw new CargueBloqueadoError();
    }
  }

  /** Un archivo: se sube al gestor y, apenas termina, se guarda su referencia en la acción. */
  private async subirUno(item: ItemCargue, autor: { usuario: string; rol: string }, estado: EstadoCargue) {
    await this.verificarCargueHabilitado();
    const guardado = await firstValueFrom(this.gestorDocumentalService.guardarArchivo({
      IdTipoDocumento: environment.TIPO_DOCUMENTO.PLAN_MEJORAMIENTO,
      nombre: item.nombre,
      descripcion: "Soporte de avance de acciones del plan de mejoramiento",
      file: item.archivo,
    }));
    const referencia: any = await firstValueFrom(this.referenciaService.guardarReferencia(
      guardado,
      "Accion Mejora",
      this.accionId,
      environment.TIPO_DOCUMENTO_PARAMETROS.SOPORTE_AVANCE_ACCIONES,
      { creado_por: autor.usuario, nombre: item.nombre, rol: autor.rol, ...metadatosDeCarga(estado) },
      true,
    ));
    if (!referencia?.Data) throw new Error('No se guardó la referencia del documento');
    // La lista es una página del servidor: lo recién guardado se ve arriba apenas termina y, al acabar el cargue, se recarga
    this.totalGuardados++;
    if (!this.hayFiltros) {
      this.totalDocumentos++;
      if (this.pagina === 0) {
        this.documentos = [referencia.Data as DocumentoAvances, ...this.documentos].slice(0, this.tamanoPagina);
        this.completarDatosDocs();
      }
    }
  }

  /**
   * Reintenta solo los fallidos. Antes pregunta al servidor, por cada nombre pendiente, si la acción ya lo tiene: un
   * archivo puede haberse guardado aunque su respuesta se perdiera, y subirlo otra vez lo duplicaría. Se consulta solo
   * por esos nombres (como mucho 10), no se trae toda la lista.
   */
  private async reintentarCargue(estado: EstadoCargue, autor: { usuario: string; rol: string }) {
    // Un segundo clic mientras se verifica o se sube no hace nada (y no apaga la protección de salida de la primera)
    if (estado.enCurso || this.reintentando) return;
    this.reintentando = true;
    this.subiendoEvidencias = true;
    try {
      const nombres = new Set<string>();
      for (const item of estado.items.filter((i) => i.estado !== 'guardado')) {
        // Solo cuenta un homónimo de esta misma carga: un archivo con igual nombre de otra carga no es este
        const { total } = await firstValueFrom(
          this.referenciaService.consultarDocumentosPaginados(this.accionId, TIPO_EVIDENCIA, {
            nombreExacto: item.nombre,
            cargaId: estado.cargaId,
            limit: 1,
          }),
        );
        if (total > 0) nombres.add(item.nombre);
      }
      await this.subirPendientes(estado, autor, nombres);
    } catch (error) {
      console.error(error);
      this.subiendoEvidencias = false;
      this.alertService.showErrorAlert('No se pudo verificar lo ya guardado; no se reintentó para no duplicar archivos.');
    } finally {
      this.reintentando = false;
    }
  }

  @HostListener('window:beforeunload', ['$event'])
  avisarAntesDeSalir(evento: BeforeUnloadEvent) {
    if (!this.subiendoEvidencias) return;
    evento.preventDefault();
    evento.returnValue = '';
  }

  /** Guardia de salida de la ruta: no se abandona la pantalla con archivos subiéndose. */
  puedeSalir(): boolean {
    if (!this.subiendoEvidencias) return true;
    this.alertService.showErrorAlert('Hay archivos guardándose. Espere a que termine el cargue para salir.');
    return false;
  }

  async descargarDocumento(index: number) {
    const doc = this.documentos[index];
    try {
      if (!doc?.nuxeo_enlace) {
        throw new DescargaError(MENSAJE_DOCUMENTO_NO_DISPONIBLE);
      }
      const archivo = await this.gestorDocumentalService.obtenerPorUUID(doc.nuxeo_enlace);
      const { base, tipo } = datosDeDescarga(doc.nombre || 'documento');
      await this.descargaService.descargarArchivo(archivo, tipo, base);
    } catch (error) {
      console.error('Error al descargar el documento:', error);
      this.alertService.showErrorAlert(DescargaService.mensajeError(error, 'No se pudo descargar el documento.'));
    }
  }

  eliminarDocumento(index: number) {
    const doc = this.documentos[index];
    if (!doc.nuxeo_enlace) {
      this.documentos.splice(index, 1);
      return;
    }
    this.alertService.showConfirmAlert('¿Está seguro de eliminar este documento?', 'Eliminar documento').then((resp) => {
      if (!resp.isConfirmed) return;
      this.planAuditoriaCrud.put(`documento/${doc._id}`, { ...doc, activo: false }).subscribe({
        next: (res: any) => {
          if (res?.Success) {
            this.totalGuardados = Math.max(0, this.totalGuardados - 1);
            this.alertService.showSuccessAlert('Documento eliminado con éxito.');
            void this.cargarEvidencias();
          }
        },
        error: () => this.alertService.showErrorAlert('No se pudo eliminar el documento.'),
      });
    });
  }

  // ─── Calificación (auditor asignado) ────────────────────────────────────────

  guardarCalificacion({ calificacion, criterio, observaciones }: ValoresCalificacion) {
    const criterioNombre = criterioPorId(criterio)?.nombre ?? '';
    this.alertService.showConfirmAlert(
      `Calificación: ${calificacion}% · ${criterioNombre}. Para corregirla después deberá emitir una nueva calificación.`,
      '¿Está seguro de calificar la acción?'
    ).then(res => {
      if (!res.isConfirmed) return;
      const nuevaCalificacion: Calificacion = {
        accion_mejora_id: this.accionId,
        auditor_id: this.usuarioId,
        calificacion,
        criterio_evaluacion: criterio,
        observacion: observaciones,
        fecha_calificacion: new Date(),
        actual: true,
      };
      this.guardandoCalificacion = true;
      const anterior = this.calificacionActual;
      // Primero se crea la nueva y luego se desmarca la anterior: si algo falla, la acción nunca queda sin calificación vigente
      // (la vigente es la más reciente con actual:true, así que dos marcadas no confunden la vista).
      (this.planAuditoriaCrud.post('calificacion-accion', nuevaCalificacion) as Observable<any>).pipe(
        switchMap((res: any) => {
          const desmarcar$: Observable<unknown> = anterior?._id
            ? this.planAuditoriaCrud.put(`calificacion-accion/${anterior._id}`, { ...anterior, actual: false }).pipe(
                catchError((err) => {
                  console.error('No se pudo desmarcar la calificación anterior', err);
                  return of(null);
                }),
              )
            : of(null);
          return desmarcar$.pipe(map(() => res));
        }),
        catchError((err) => {
          console.error(err);
          this.guardandoCalificacion = false;
          this.alertService.showErrorAlert('No se pudo registrar la calificación.');
          return EMPTY;
        }),
      ).subscribe((res: any) => {
        const guardada: Calificacion = { ...res?.Data, fecha_calificacion: new Date(res?.Data?.fecha_calificacion) };
        this.calificaciones = [guardada, ...this.calificaciones.map(c => ({ ...c, actual: false }))];
        this.calificacionActual = guardada;
        this.guardandoCalificacion = false;
        this.editandoCalificacion = false;
        this.notificarPorAccion('calificacion_registrada', { calificacion: guardada.calificacion });
        this.alertService.showSuccessAlert('La calificación ha sido registrada.');
      });
    });
  }

  // ─── Paneles laterales ──────────────────────────────────────────────────────

  abrirFicha(pestana: PestanaFicha = 'accion') {
    const datos: DatosFichaAccion = {
      pestana,
      accion: {
        noAccion: this.accion?.no_accion,
        tipo: this.tipoAccionNombre,
        descripcion: this.accion?.descripcion,
        nombreIndicador: this.accion?.nombre_indicador,
        formulaIndicador: this.accion?.formula_indicador,
        meta: this.accion?.meta,
        fechaInicio: this.accion?.fecha_inicio,
        fechaFin: this.accion?.fecha_fin,
      },
      hallazgo: {
        numero: this.hallazgo?.no_hallazgo,
        titulo: this.hallazgo?.titulo,
        descripcion: this.hallazgo?.descripcion,
        // La causa la escribe la dependencia en la acción; no es el criterio de fase 3 (#947)
        causa: this.accion?.causa,
      },
      auditoria: {
        numero: this.auditoria?.consecutivo_no_auditoria,
        nombre: this.nombreAuditoria,
        tipoEvaluacion: this.auditoria?.tipo_evaluacion_nombre,
        vigencia: this.auditoria?.vigencia_nombre,
      },
      dependenciasLideres: this.dependenciasLideres,
      dependenciasApoyo: this.dependenciasApoyo,
      // plan-mejoramiento-auditor puede traer al mismo auditor repetido
      auditores: this.auditores.filter((a, i, lista) => lista.findIndex(b => b.auditor_id === a.auditor_id) === i),
    };
    this.dialog.open(PanelFichaAccionComponent, { ...CONFIG_PANEL_LATERAL, ariaLabelledBy: 'tituloPanelFicha', data: datos });
  }

  abrirHistorial() {
    const calificaciones: CalificacionHistorial[] = this.calificaciones.map(c => ({
      porcentaje: c.calificacion,
      criterio: criterioPorId(c.criterio_evaluacion),
      observacion: c.observacion,
      fecha: c.fecha_calificacion,
      auditor: this.nombreAuditor(c.auditor_id),
      vigente: c.actual,
    }));
    this.dialog.open(PanelHistorialCalificacionesComponent, { ...CONFIG_PANEL_LATERAL, ariaLabelledBy: 'tituloPanelHistorial', data: { calificaciones } });
  }

  abrirForo() {
    const rol = this.rolService.getRolPrioritario(PRIORIDAD_ROL_FORO);
    const datos: DatosPanelForo = { accionId: this.accionId, personaId: this.usuarioId, rol };
    this.dialog.open(PanelForoAccionComponent, {
      ...CONFIG_PANEL_LATERAL,
      ariaLabelledBy: 'tituloPanelForo',
      data: datos,
    });
  }

  regresar() {
    this.router.navigate(['../../'], { relativeTo: this.route });
  }
}
