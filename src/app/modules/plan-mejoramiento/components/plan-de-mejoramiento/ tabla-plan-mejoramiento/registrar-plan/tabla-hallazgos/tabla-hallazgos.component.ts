import { ChangeDetectorRef, Component, EventEmitter, Input, OnInit, Output } from '@angular/core';
import { MatDialog } from '@angular/material/dialog';
import { PageEvent } from '@angular/material/paginator';
import { catchError, firstValueFrom, forkJoin, map, Observable, of, Subscription, switchMap, throwError } from 'rxjs';
import { PlanAnualAuditoriaService } from 'src/app/core/services/plan-anual-auditoria.service';
import { PlanAnualAuditoriaMid } from 'src/app/core/services/plan-anual-auditoria-mid.service';
import { AlertService } from 'src/app/shared/services/alert.service';
import { NotificacionesPlanMejoramientoService } from 'src/app/shared/services/notificaciones-plan-mejoramiento.service';
import { FirmaPlanMejoramientoService } from 'src/app/modules/plan-mejoramiento/services/firma-plan-mejoramiento.service';
import { DescargaService } from 'src/app/shared/services/descarga.service';
import { RolService } from 'src/app/core/services/rol.service';
import { UserService } from 'src/app/core/services/user.service';
import { environment } from 'src/environments/environment';
import { NuxeoService } from 'src/app/core/services/nuxeo.service';
import { descripcionAHtml, descripcionATexto, esEnlaceNuxeo, TEXTO_CONTENIDO_CON_IMAGENES } from 'src/app/shared/utils/html.util';
import { ModalRegistrarAccionComponent } from '../modal-registrar-accion/modal-registrar-accion.component';
import { ModalRemitirHallazgoComponent, ResultadoModalRemitirHallazgo } from '../modal-remitir-hallazgo/modal-remitir-hallazgo.component';
import { HistorialRechazosData, ModalHistorialRechazosComponent } from 'src/app/shared/elements/components/dialogs/modal-historial-rechazos/modal-historial-rechazos.component';
import { columnasVistaDictamen, hallazgosConstructorTabla, iconosAccionHallazgo, iconosUtilidadHallazgo } from './tabla-hallazgos.utilidades';
import { Auditoria } from 'src/app/shared/data/models/auditoria';
import { DatosModalObservacionAccion, ModalObservacionAccionComponent, ResultadoDictamenAccion } from '../modal-observacion-accion/modal-observacion-accion.component';
import { ModalHistorialObservacionesAccionComponent } from '../modal-historial-observaciones-accion/modal-historial-observaciones-accion.component';
import { formatearFechaCalendario } from "../../../../../../../shared/utils/fecha-calendario.util";
import { AlcanceAuditado, RemisionHallazgosService, RemitidoFormulacion } from '../../../../../services/remision-hallazgos.service';
import { DatosModalResponderRemision, ModalResponderRemisionComponent, ResultadoModalResponderRemision } from '../modal-responder-remision/modal-responder-remision.component';

export interface HallazgoTabla {
  hallazgoId: string;
  indice: string;
  titulo: string;
  descripcion: string;
  acciones: AccionPlan[];
  expandido: boolean;
  /** Dependencias a cargo del hallazgo (#987): vacío = las de la auditoría; con valor = hallazgo remitido */
  dependenciaResponsableIds?: number[];
}

export interface AccionPlan {
  accionId?: string;
  numero: string;
  /** Causa escrita por la dependencia en la acción (#947); las acciones anteriores pueden no tenerla */
  causa: string;
  tipoAccion: string;
  tipoAccionId?: number;
  accionPlanteada: string;
  nombreIndicador: string;
  formulaIndicador: string;
  meta: string;
  responsable: string;
  /** Responsables con su rol (líder / apoyo); se usa en el modal de dictamen */
  responsables?: { nombre: string; lider: boolean }[];
  fechaInicio: string;
  fechaFin: string;
  fechaInicioISO: string | null;
  fechaFinISO: string | null;
  estadoId: number;
  estadoNombre: string;
}

export interface ResultadoModalAccion {
  accion: {
    causa: string;
    tipoAccionId: number;
    accionPlanteada: string;
    nombreIndicador: string;
    formulaIndicador: string;
    meta: string;
    accionId?: string;
    fechaInicio?: string | null;
    fechaFin?: string | null;
  };
  /** `nombre` solo se informa al vincular apoyos desde el modal y lo usa el aviso a la dependencia de apoyo */
  responsablesNuevos: { dependencia_id: number; dependencia_lider: boolean; nombre?: string }[];
  responsablesAEliminar: string[];
  /** Responsables que siguen pero cambian entre líder y apoyo (#947) */
  responsablesActualizar: { _id: string; dependencia_lider: boolean }[];
  /** Dependencias líderes tras el cambio: pierden su check al guardar (#979) */
  lideres: number[];
}

export interface FilaTabla {
  esGrupo: boolean;
  hallazgoId: string;
  hallazgoIndice: string;
  hallazgoTitulo: string;
  hallazgoDescripcion: string;
  accion?: AccionPlan;
}

const TIPO_NOMBRES: Record<number, string> = { 1: 'Preventiva', 2: 'Correctiva' };

const ESTADO_ACCION = environment.ACCION_MEJORA_ESTADOS;

@Component({
    selector: 'app-tabla-hallazgos',
    templateUrl: './tabla-hallazgos.component.html',
    styleUrls: ['./tabla-hallazgos.component.css'],
    standalone: false
})
export class TablaHallazgosComponent implements OnInit {
  @Input() auditoriaId!: string;
  @Input() planMejoramientoId!: string;
  @Input() auditoria!: Auditoria;
  @Input() soloLectura = false;
  /** Plan de auditoría externa: los hallazgos vienen de auditoria-externa-hallazgo, no de informe. */
  @Input() esExterna = false;
  /** Muestra «Exportar matriz» aunque la tabla sea de solo lectura (Ver Plan, #959) */
  @Input() permitirExportar = false;
  // Modo revisión del auditor: permite dictaminar acciones pendientes de revisión.
  @Input() modoRevision = false;
  // Vista de Ver Plan: columnas de dictamen y resumen por hallazgo (con o sin modoRevision)
  @Input() vistaDictamen = false;
  /**
   * Alcance de la persona en el plan (#987). Si no es dependencia de la auditoría (destino), la tabla
   * solo trae los hallazgos remitidos a sus dependencias. null = sin alcance (auditor, Ejecutor).
   */
  @Input() alcance: AlcanceAuditado | null = null;
  /** Estado de los hallazgos remitidos del plan (#987): chip «Remitido a …» y acciones en solo lectura. */
  @Input() remitidos: RemitidoFormulacion[] = [];

  // Notifica al contenedor que cambiaron las acciones del plan (para refrescar sus totales)
  @Output() estadoAccionCambiado = new EventEmitter<void>();
  @Output() estadoPlanCambiado = new EventEmitter<number>();

  readonly ESTADO_ACCION = ESTADO_ACCION;

  usuarioId = 0;
  role: string | null = null;

  fechaAprobacionInforme: string | null = null;
  hallazgos: HallazgoTabla[] = [];
  filas: FilaTabla[] = [];
  cargando = true;

  // Paginación server-side por hallazgo (cada página trae los hallazgos completos con sus acciones)
  readonly opcionesTamanoPagina = [5, 10, 20];
  tamanoPagina = 10;
  indicePagina = 0;
  totalHallazgos = 0;
  private informeId: string | null = null;
  /** Carga en curso: se cancela si empieza otra, para que una respuesta vieja no pise la nueva */
  private cargaSub?: Subscription;
  /** Última página cargada con éxito: si falla el cambio de página, el paginador vuelve a ella */
  private paginaCargada = { indice: 0, tamano: 10 };
  /** Hallazgos expandidos/colapsados por el usuario; se conserva al cambiar de página */
  private readonly expansion = new Map<string, boolean>();

  constructorTabla = hallazgosConstructorTabla;
  columnas: string[] = [];

  readonly iconosAccion = iconosAccionHallazgo;
  readonly iconosUtilidad = iconosUtilidadHallazgo;
  utilidadesHallazgo = ['Agregar Acción', 'Remitir Hallazgo', 'Histórico de Remisiones'];
  readonly accionesHallazgo = ['Editar Acción', 'Eliminar Acción'];

  esFilaGrupo  = (_i: number, fila: FilaTabla) =>  fila.esGrupo;
  esFilaAccion = (_i: number, fila: FilaTabla) => !fila.esGrupo;

  getIconoAccion(accion: string): string {
    return this.iconosAccion.get(accion) ?? 'help';
  }

  getIconoUtilidad(utilidad: string): string {
    return this.iconosUtilidad.get(utilidad) ?? 'help';
  }

  realizarAccionHallazgo(hallazgoId: string, accion: string): void {
    const hallazgo = this.getHallazgo(hallazgoId);
    const acciones: Record<string, () => void> = {
      'Agregar Acción': () => this.abrirModalRegistrarAccion(hallazgo),
      'Remitir Hallazgo': () => this.remitirHallazgo(hallazgo),
      'Histórico de Remisiones': () => this.verHistoricoRemisiones(hallazgo),
      'Revisar remisión': () => this.revisarRemision(hallazgo),
      'Marcar formulación terminada': () => this.actualizarFormulacion(hallazgo, true),
      'Reabrir formulación': () => this.actualizarFormulacion(hallazgo, false),
    };
    acciones[accion]?.();
  }

  private construirColumnas(): void {
    if (this.vistaDictamen) {
      // En Ver Plan la columna "Descripción del Hallazgo" muestra el título; el detalle queda en los modales
      this.constructorTabla = hallazgosConstructorTabla
        .filter(c => columnasVistaDictamen.includes(c.columnDef))
        .map(c => c.columnDef === 'descripcion' ? { ...c, cell: (fila: any) => fila.hallazgoTitulo } : c);
      this.columnas = [...this.constructorTabla.map(c => c.columnDef), 'estadoDictamen', 'accionOci'];
    } else {
      this.constructorTabla = hallazgosConstructorTabla.filter(
        c => c.columnDef !== 'acciones' || !this.soloLectura
      );
      this.columnas = this.constructorTabla.map(c => c.columnDef);
    }
  }

  constructor(
    private readonly planAuditoriaService: PlanAnualAuditoriaService,
    private readonly changeDetector: ChangeDetectorRef,
    private readonly planAuditoriaMid: PlanAnualAuditoriaMid,
    private readonly alertService: AlertService,
    private readonly dialog: MatDialog,
    private readonly descargaService: DescargaService,
    private readonly rolService: RolService,
    private readonly userService: UserService,
    private readonly nuxeoService: NuxeoService,
    private readonly notificacionesPlan: NotificacionesPlanMejoramientoService,
    private readonly firmaPlan: FirmaPlanMejoramientoService,
  ) {}

  async ngOnInit(): Promise<void> {
    this.construirColumnas();
    this.role = this.rolService.getRolPrioritario([
      environment.ROL.JEFE,
      environment.ROL.AUDITOR_EXPERTO,
      environment.ROL.AUDITOR,
      environment.ROL.AUDITOR_ASISTENTE,
      environment.ROL.JEFE_DEPENDENCIA,
      environment.ROL.ASISTENTE_DEPENDENCIA,
      environment.ROL.EJECUTOR,
    ]);
    // Solo el jefe o el asistente de la dependencia remiten (#987); el Ejecutor no
    const rolesQueRemiten = [environment.ROL.JEFE_DEPENDENCIA, environment.ROL.ASISTENTE_DEPENDENCIA];
    if (!this.role || !rolesQueRemiten.includes(this.role)) {
      this.utilidadesHallazgo = this.utilidadesHallazgo.filter(u => u !== 'Remitir Hallazgo');
    }
    this.usuarioId = await this.userService.getPersonaId();
    this.cargarDatos();
  }

  // ─── Helpers ─────────────────────────────────────────────────────────────────

  getHallazgo(hallazgoId: string): HallazgoTabla | undefined {
    return this.hallazgos.find(h => h.hallazgoId === hallazgoId);
  }

  // ─── Hallazgos remitidos (#987) ──────────────────────────────────────────────

  /** La persona ve el plan solo por hallazgos remitidos a su dependencia */
  get esDestino(): boolean {
    return !!this.alcance && !this.alcance.es_dependencia_auditoria;
  }

  /**
   * Hallazgo remitido a una dependencia que no es de la persona (origen, auditor, Ejecutor):
   * se muestra con el chip «Remitido a …» y sus acciones en solo lectura.
   */
  esRemitidoAjeno(hallazgoId: string): boolean {
    const responsables = this.getHallazgo(hallazgoId)?.dependenciaResponsableIds ?? [];
    if (!responsables.length) return false;
    const propias = new Set(this.alcance?.dependencia_ids ?? []);
    return !responsables.some(id => propias.has(id));
  }

  /** «Remitido a X · N acciones · En formulación / Terminado», o «Remitido a X · Pendiente de aceptación» */
  chipRemitido(hallazgoId: string): { texto: string; terminado: boolean } {
    const remitido = this.remitidos.find(r => r.hallazgo_id === hallazgoId);
    const hallazgo = this.getHallazgo(hallazgoId);
    const destino = remitido?.dependencia_responsable_nombre || 'otra dependencia';
    if (RemisionHallazgosService.pendienteDeAceptacion(remitido)) {
      return { texto: `Remitido a ${destino} · Pendiente de aceptación`, terminado: false };
    }
    const acciones = remitido?.acciones ?? hallazgo?.acciones.length ?? 0;
    const terminado = !!remitido?.formulacion_terminada;
    return {
      texto: `Remitido a ${destino} · ${acciones} ${acciones === 1 ? 'acción' : 'acciones'} · ${terminado ? 'Terminado' : 'En formulación'}`,
      terminado,
    };
  }

  /** Hallazgo remitido a una dependencia de la persona: la destino lo formula y marca su formulación */
  esRemitidoPropio(hallazgoId: string): boolean {
    const responsables = this.getHallazgo(hallazgoId)?.dependenciaResponsableIds ?? [];
    return responsables.length > 0 && !this.esRemitidoAjeno(hallazgoId);
  }

  /** Remitido a la dependencia de la persona que aún no acepta: solo puede revisar la remisión (decisión 22) */
  pendienteDeAceptacion(hallazgoId: string): boolean {
    return this.esRemitidoPropio(hallazgoId)
      && RemisionHallazgosService.pendienteDeAceptacion(this.remitidos.find(r => r.hallazgo_id === hallazgoId));
  }

  /** «Formulación terminada» efectiva (posterior al último rechazo del plan), según el MID */
  formulacionTerminada(hallazgoId: string): boolean {
    return !!this.remitidos.find(r => r.hallazgo_id === hallazgoId)?.formulacion_terminada;
  }

  /** Con la formulación terminada, la destino no agrega, edita, elimina ni remite: primero la reabre */
  private bloqueadoPorTerminado(hallazgoId: string): boolean {
    return this.esRemitidoPropio(hallazgoId) && this.formulacionTerminada(hallazgoId);
  }

  /**
   * Utilidades del menú del hallazgo: en un remitido ajeno solo se consulta el histórico; en uno propio
   * se agrega marcar o reabrir la formulación (#987).
   */
  utilidadesDe(hallazgoId: string): string[] {
    if (this.esRemitidoAjeno(hallazgoId)) {
      return this.utilidadesHallazgo.filter(u => u === 'Histórico de Remisiones');
    }
    if (!this.esRemitidoPropio(hallazgoId)) return this.utilidadesHallazgo;
    if (this.pendienteDeAceptacion(hallazgoId)) {
      return ['Revisar remisión', ...this.utilidadesHallazgo.filter(u => u === 'Histórico de Remisiones')];
    }
    if (this.formulacionTerminada(hallazgoId)) {
      return [...this.utilidadesHallazgo.filter(u => u === 'Histórico de Remisiones'), 'Reabrir formulación'];
    }
    return [...this.utilidadesHallazgo, 'Marcar formulación terminada'];
  }

  /** Editar/eliminar no aplican a un remitido ajeno ni a uno propio con la formulación terminada */
  accionesDe(hallazgoId: string): string[] {
    return this.esRemitidoAjeno(hallazgoId) || this.bloqueadoPorTerminado(hallazgoId) || this.pendienteDeAceptacion(hallazgoId)
      ? []
      : this.accionesHallazgo;
  }

  /** Formulación en curso de marcar o reabrir: evita el doble envío */
  actualizandoFormulacion = false;

  /**
   * Marca o reabre la formulación de un hallazgo remitido a la dependencia de la persona (#987). El MID valida
   * rol, dependencia, plan editable y, al marcar, que tenga al menos una acción. Al marcar avisa a las dependencias de la auditoría (NOT-019) si el MID lo pide.
   */
  private actualizarFormulacion(hallazgo: HallazgoTabla | undefined, terminada: boolean): void {
    if (!hallazgo || this.actualizandoFormulacion) return;
    if (terminada && !hallazgo.acciones.length) {
      this.alertService.showAlert(
        'Sin acciones formuladas',
        'Formule al menos una acción antes de marcar la formulación como terminada.'
      );
      return;
    }
    const pregunta = terminada
      ? `¿Marcar como terminada la formulación del hallazgo ${hallazgo.indice}? No podrá agregar, editar ni eliminar acciones hasta reabrirla.`
      : `¿Reabrir la formulación del hallazgo ${hallazgo.indice}?`;

    this.alertService.showConfirmAlert(pregunta).then(conf => {
      if (!conf.value) return;
      const usuarioRol = this.rolService.getRolPrioritario([
        environment.ROL.JEFE_DEPENDENCIA,
        environment.ROL.ASISTENTE_DEPENDENCIA,
      ]);
      this.actualizandoFormulacion = true;
      this.planAuditoriaMid
        .put(`hallazgo-remision/formulacion/${hallazgo.hallazgoId}`, {
          terminada,
          usuario_id:  this.usuarioId,
          usuario_rol: usuarioRol,
        } as any)
        .subscribe({
          next: (res: any) => {
            this.actualizandoFormulacion = false;
            if (terminada && res?.Data?.notificar === true) {
              // NOT-019: aviso a las dependencias de la auditoría, que son las que envían el plan; con
              // re-remisiones (A → D → E) la intermedia ya no ve el hallazgo (inactivo con NOTIFICACIONES_HABILITADAS en false)
              void this.notificacionesPlan.notificar({
                evento: 'remitido_terminado',
                planId: this.planMejoramientoId,
                auditoriaId: this.auditoriaId,
                rol: usuarioRol,
                findingNumber: hallazgo.indice,
                destinationDependencyName: this.remitidos.find(r => r.hallazgo_id === hallazgo.hallazgoId)?.dependencia_responsable_nombre ?? '',
              });
            }
            this.recargarTrasCambio();
            this.alertService.showSuccessAlert(
              terminada
                ? `La formulación del hallazgo ${hallazgo.indice} quedó terminada.`
                : `La formulación del hallazgo ${hallazgo.indice} quedó abierta de nuevo.`,
              terminada ? 'Formulación terminada' : 'Formulación reabierta'
            );
          },
          error: (error) => {
            this.actualizandoFormulacion = false;
            // 400, 403 y 409 traen el motivo del MID (sin acciones, plan no editable, sin permiso)
            const detalle = error?.error?.message;
            const motivo = [400, 403, 409].includes(error?.status) && detalle
              ? (Array.isArray(detalle) ? detalle.join(' ') : String(detalle))
              : null;
            this.alertService.showErrorAlert(motivo ?? 'No se pudo actualizar la formulación del hallazgo.');
          },
        });
    });
  }

  private reconstruirFilas(): void {
    const filas: FilaTabla[] = [];

    this.hallazgos.forEach(h => {
      filas.push({
        esGrupo:             true,
        hallazgoId:          h.hallazgoId,
        hallazgoIndice:      h.indice,
        hallazgoTitulo:      h.titulo,
        hallazgoDescripcion: h.descripcion,
      });

      if (h.expandido && h.acciones.length > 0) {
        h.acciones.forEach(accion => {
          filas.push({
            esGrupo:             false,
            hallazgoId:          h.hallazgoId,
            hallazgoIndice:      h.indice,
            hallazgoTitulo:      h.titulo,
            hallazgoDescripcion: h.descripcion,
            accion,
          });
        });
      }
    });

    this.filas = filas;
    // Refresco de la tabla (array plano, red de seguridad post-migracion A21)
    this.changeDetector.markForCheck();
  }

  private mapearAccion(
    a: any,
    index: number,
    responsablesPorAccion?: Map<string, { nombre: string; lider: boolean }[]>
  ): AccionPlan {
    const responsables = responsablesPorAccion?.get(a._id) ?? [];
    const nombres = responsables.map(r => r.nombre);
    const estadoId = a.estado_id ?? ESTADO_ACCION.PENDIENTE_REVISION;
    return {
      accionId:         a._id,
      // no_accion solo existe desde la aprobación del plan; antes se usa la posición en el hallazgo
      numero:           a.no_accion || String(index + 1),
      causa:            a.causa ?? '',
      tipoAccionId:     a.tipo_id ?? 1,
      tipoAccion:       TIPO_NOMBRES[a.tipo_id] ?? '',
      accionPlanteada:  a.descripcion ?? '',
      nombreIndicador:  a.nombre_indicador ?? '',
      formulaIndicador: a.formula_indicador ?? '',
      meta:             a.meta ?? '',
      responsable:      nombres.join(', '),
      responsables,
      fechaInicio:      this.formatearFecha(a.fecha_inicio),
      fechaFin:         this.formatearFecha(a.fecha_fin),
      fechaInicioISO:   a.fecha_inicio ?? null,
      fechaFinISO:      a.fecha_fin ?? null,
      estadoId,
      estadoNombre:     a.estado_nombre ?? '',
    };
  }

  private formatearFecha(fecha: string | null | undefined): string {
    return formatearFechaCalendario(fecha);
  }

  // ─── Carga de datos ──────────────────────────────────────────────────────────

  /** Carga la página actual de hallazgos con sus acciones y responsables */
  cargarDatos(): void {
    this.cargando = true;

    const offset = this.indicePagina * this.tamanoPagina;
    const carga$ = this.esExterna
      ? this.consultarHallazgosExternos(this.tamanoPagina, offset)
      : this.obtenerInforme().pipe(
          switchMap(informeId => informeId
            ? this.consultarHallazgos(informeId, this.tamanoPagina, offset)
            : of({ hallazgos: [] as HallazgoTabla[], total: 0 })));

    this.cargaSub?.unsubscribe();
    this.cargaSub = carga$
      .subscribe({
        next: ({ hallazgos, total }) => {
          // Si la página quedó vacía (p. ej. tras remitir el último hallazgo), va a la última página con datos
          const ultimaPagina = Math.max(0, Math.ceil(total / this.tamanoPagina) - 1);
          if (!hallazgos.length && total > 0 && ultimaPagina < this.indicePagina) {
            this.indicePagina = ultimaPagina;
            this.cargarDatos();
            return;
          }
          this.totalHallazgos = total;
          this.hallazgos = hallazgos;
          this.paginaCargada = { indice: this.indicePagina, tamano: this.tamanoPagina };
          this.reconstruirFilas();
          this.cargando = false;
        },
        error: () => {
          // El paginador vuelve a la página que sí se muestra en la tabla
          this.indicePagina = this.paginaCargada.indice;
          this.tamanoPagina = this.paginaCargada.tamano;
          this.cargando = false;
          this.alertService.showErrorAlert('Error al consultar los hallazgos del plan.');
        }
      });
  }

  cambiarPagina(evento: PageEvent): void {
    this.tamanoPagina = evento.pageSize;
    this.indicePagina = evento.pageIndex;
    this.cargarDatos();
  }

  /** Recarga la página tras una modificación y avisa al contenedor */
  private recargarTrasCambio(): void {
    this.cargarDatos();
    this.estadoAccionCambiado.emit();
  }

  // Informe del que salen los hallazgos (se consulta una sola vez)
  private obtenerInforme(): Observable<string | null> {
    if (this.informeId) return of(this.informeId);
    return this.planAuditoriaService
      .get(`informe?query=auditoria_id:${this.auditoriaId},activo:true`)
      .pipe(map((resInforme) => {
        const informe = resInforme.Data?.[0];
        if (!informe) return null;
        this.fechaAprobacionInforme = informe.fecha_aprobacion_informe ?? null;
        this.informeId = informe._id;
        return this.informeId;
      }));
  }

  /**
   * Consulta hallazgos (limit = 0 → todos) y, solo para ellos, sus acciones y responsables.
   * El orden por _id mantiene estable la paginación.
   * Con `tolerarErrores = false` (exportación) un fallo en acciones o responsables se propaga
   * en vez de continuar con listas vacías.
   */
  /**
   * Hallazgos de una auditoría externa: vienen del detalle unificado del MID
   * (GET /auditoria-externa/:id → hallazgos de auditoria-externa-hallazgo, ya con el shape
   * no_hallazgo/titulo/descripcion). Se pagina en memoria y se cruzan con las acciones del plan,
   * igual que los internos.
   */
  private consultarHallazgosExternos(
    limit: number,
    offset: number,
    tolerarErrores = true
  ): Observable<{ hallazgos: HallazgoTabla[]; total: number }> {
    return this.planAuditoriaMid
      .get(`auditoria-externa/${this.auditoriaId}`)
      .pipe(
        switchMap((res) => {
          const todos: any[] = (res?.Data?.hallazgos ?? []).filter((h: any) => h.activo !== false);
          const total = todos.length;
          const pagina = limit > 0 ? todos.slice(offset, offset + limit) : todos;
          if (!pagina.length) {
            return of({ hallazgosData: pagina, total, acciones: [] as any[], responsables: [] as any[] });
          }
          const filtroHallazgos = limit > 0
            ? `,hallazgo_id__in:${pagina.map(h => h._id).join('|')}`
            : '';
          return this.planAuditoriaMid
            .get(`accion-mejora?query=plan_mejoramiento_id:${this.planMejoramientoId}${filtroHallazgos},activo:true&limit=0`)
            .pipe(
              catchError((error) => {
                if (!tolerarErrores) return throwError(() => error);
                this.alertService.showErrorAlert('Error al consultar las acciones de mejora.');
                return of({ Data: [] });
              }),
              switchMap((resAcciones) => {
                const acciones: any[] = resAcciones.Data ?? [];
                const accionIds: string[] = acciones.map((a: any) => a._id).filter(Boolean);
                const responsables$ = accionIds.length
                  ? this.planAuditoriaMid
                      .get(`responsable-accion?query=accion_mejora_id__in:${accionIds.join('|')},activo:true&limit=0`)
                      .pipe(map((r: any) => r.Data ?? []), catchError((error) => tolerarErrores ? of([]) : throwError(() => error)))
                  : of([]);
                return responsables$.pipe(map((responsables: any[]) => ({ hallazgosData: pagina, total, acciones, responsables })));
              })
            );
        }),
        map(({ hallazgosData, total, acciones, responsables }) => ({
          total,
          hallazgos: this.mapearHallazgos(hallazgosData, acciones, responsables, offset),
        }))
      );
  }

  private consultarHallazgos(
    informeId: string,
    limit: number,
    offset: number,
    tolerarErrores = true
  ): Observable<{ hallazgos: HallazgoTabla[]; total: number }> {
    // Destino de una remisión (#987): solo los hallazgos a cargo de sus dependencias
    const deps = this.alcance?.dependencia_ids ?? [];
    const filtroDestino = this.esDestino
      ? `,dependencia_responsable_id__in:${deps.length ? deps.join('|') : '0'}`
      : '';
    return this.planAuditoriaService
      // rechazado__not:true: los hallazgos rechazados en el preinforme no llegan al plan (igual que en el MID);
      // a diferencia de rechazado:false, incluye los hallazgos antiguos que no tienen el campo.
      .get(`hallazgo?query=informe_id:${informeId},activo:true,rechazado__not:true${filtroDestino}&limit=${limit}&offset=${offset}&sortby=_id&order=asc`)
      .pipe(
        switchMap((resHallazgos) => {
          const hallazgosData: any[] = resHallazgos.Data ?? [];
          const total: number = resHallazgos.MetaData?.Count ?? hallazgosData.length;
          if (!hallazgosData.length) {
            return of({ hallazgosData, total, acciones: [] as any[], responsables: [] as any[] });
          }

          const filtroHallazgos = limit > 0
            ? `,hallazgo_id__in:${hallazgosData.map(h => h._id).join('|')}`
            : '';
          return this.planAuditoriaMid
            .get(`accion-mejora?query=plan_mejoramiento_id:${this.planMejoramientoId}${filtroHallazgos},activo:true&limit=0`)
            .pipe(
              catchError((error) => {
                if (!tolerarErrores) return throwError(() => error);
                this.alertService.showErrorAlert('Error al consultar las acciones de mejora.');
                return of({ Data: [] });
              }),
              switchMap((resAcciones) => {
                const acciones: any[] = resAcciones.Data ?? [];
                const accionIds: string[] = acciones.map((a: any) => a._id).filter(Boolean);
                const responsables$ = accionIds.length
                  ? this.planAuditoriaMid
                      .get(`responsable-accion?query=accion_mejora_id__in:${accionIds.join('|')},activo:true&limit=0`)
                      .pipe(map((r: any) => r.Data ?? []), catchError((error) => tolerarErrores ? of([]) : throwError(() => error)))
                  : of([]);
                return responsables$.pipe(map((responsables: any[]) => ({ hallazgosData, total, acciones, responsables })));
              })
            );
        }),
        map(({ hallazgosData, total, acciones, responsables }) => ({
          total,
          hallazgos: this.mapearHallazgos(hallazgosData, acciones, responsables, offset),
        }))
      );
  }

  private mapearHallazgos(hallazgosData: any[], accionesData: any[], responsablesData: any[], offset: number): HallazgoTabla[] {
    const responsablesPorAccion = new Map<string, { nombre: string; lider: boolean }[]>();
    responsablesData.forEach((r: any) => {
      const accionId = typeof r.accion_mejora_id === 'object'
        ? r.accion_mejora_id?._id
        : r.accion_mejora_id;
      if (!accionId || !r.dependencia_nombre) return;
      const lista = responsablesPorAccion.get(accionId) ?? [];
      lista.push({ nombre: r.dependencia_nombre, lider: !!r.dependencia_lider });
      responsablesPorAccion.set(accionId, lista);
    });

    const accionesPorHallazgo = new Map<string, any[]>();
    accionesData.forEach((a: any) => {
      const key = typeof a.hallazgo_id === 'object'
        ? a.hallazgo_id?._id
        : a.hallazgo_id;
      if (!key) return;
      const lista = accionesPorHallazgo.get(key) ?? [];
      lista.push(a);
      accionesPorHallazgo.set(key, lista);
    });

    return hallazgosData
      .filter((h: any) => h.activo !== false)
      .map((h: any, i: number) => ({
        hallazgoId:  h._id,
        indice:      h.no_hallazgo ?? String(offset + i + 1),
        titulo:      h.titulo ?? '',
        descripcion: h.descripcion ?? h.titulo ?? '',
        // En Ver Plan los hallazgos inician expandidos para ver el estado de cada acción
        expandido:   this.expansion.get(h._id) ?? this.vistaDictamen,
        acciones:    (accionesPorHallazgo.get(h._id) ?? [])
                       .map((a: any, j: number) => this.mapearAccion(a, j, responsablesPorAccion)),
        dependenciaResponsableIds: Array.isArray(h.dependencia_responsable_id)
          ? h.dependencia_responsable_id.map(Number)
          : [],
      }));
  }

  // ─── Expansión ───────────────────────────────────────────────────────────────

  toggleHallazgo(hallazgoId: string): void {
    const h = this.getHallazgo(hallazgoId);
    if (!h) return;
    h.expandido = !h.expandido;
    this.expansion.set(hallazgoId, h.expandido);
    this.reconstruirFilas();
  }

  // ─── Modal ───────────────────────────────────────────────────────────────────

  /**
   * Inicio (apertura) y fin vigentes del plan; se consultan al abrir el modal porque la Jefatura OCI puede
   * cambiar el inicio y la dependencia el fin (#979).
   */
  private async obtenerFechasPlan(): Promise<{ inicio: string | null; fin: string | null }> {
    try {
      const res: any = await firstValueFrom(this.planAuditoriaService.get(`plan-mejoramiento/${this.planMejoramientoId}`));
      return { inicio: res?.Data?.fecha_apertura ?? null, fin: res?.Data?.fecha_fin ?? null };
    } catch {
      return { inicio: null, fin: null };
    }
  }

  /**
   * #979: antes de cambiar una acción o sus responsables, el MID comprueba que el plan siga en formulación y
   * sin nadie generando o firmando, y quita el check de las dependencias que la lideran.
   * @returns false si no se puede editar (ya se mostró el motivo)
   */
  private async prepararEdicion(cambios: { accion_mejora_id?: string; dependencia_ids?: number[] }): Promise<boolean> {
    try {
      await this.firmaPlan.prepararEdicion(this.planMejoramientoId, cambios);
      return true;
    } catch (error) {
      this.alertService.showErrorAlert(this.firmaPlan.mensajeError(error, 'No se puede editar el plan en este momento.'));
      return false;
    }
  }

  async abrirModalRegistrarAccion(hallazgo: HallazgoTabla | undefined, accion?: AccionPlan): Promise<void> {
    if (!hallazgo) return;
    if (this.soloLectura) return;

    const fechas = await this.obtenerFechasPlan();
    const dialogRef = this.dialog.open(ModalRegistrarAccionComponent, {
      width: '1000px',
      data: {
        hallazgo,
        accion: accion ?? null,
        auditoria: this.auditoria,
        planMejoramientoId: this.planMejoramientoId,
        fechaAprobacionInforme: this.fechaAprobacionInforme,
        fechaInicioPlan: fechas.inicio,
        fechaFinPlan: fechas.fin,
      },
    });

    dialogRef.afterClosed().subscribe((resultado: ResultadoModalAccion | null) => {
      if (!resultado) return;
      void (accion ? this.actualizarAccion(resultado, accion, hallazgo) : this.crearAccion(resultado, hallazgo));
    });
  }

  private remitirHallazgo(hallazgo: HallazgoTabla | undefined): void {
    if (!hallazgo) return;
    const dialogRef = this.dialog.open(ModalRemitirHallazgoComponent, {
      width: '600px',
      data: { hallazgo, auditoria: this.auditoria, planId: this.planMejoramientoId },
    });
    dialogRef.afterClosed().subscribe((resultado: ResultadoModalRemitirHallazgo | null) => {
      if (!resultado) return;
      this.recargarTrasCambio();
    });
  }

  /** La dependencia destino acepta o rechaza la remisión; al rechazar el hallazgo sale de su vista (#987) */
  private revisarRemision(hallazgo: HallazgoTabla | undefined): void {
    if (!hallazgo) return;
    const dialogRef = this.dialog.open(ModalResponderRemisionComponent, {
      width: '640px',
      data: {
        hallazgo,
        auditoria: this.auditoria,
        planId: this.planMejoramientoId,
        destinoNombre: this.remitidos.find(r => r.hallazgo_id === hallazgo.hallazgoId)?.dependencia_responsable_nombre ?? '',
      } as DatosModalResponderRemision,
    });
    dialogRef.afterClosed().subscribe((resultado?: ResultadoModalResponderRemision) => {
      if (!resultado) return;
      this.recargarTrasCambio();
    });
  }

  private verHistoricoRemisiones(hallazgo: HallazgoTabla | undefined): void {
    if (!hallazgo) return;

    this.dialog.open(ModalHistorialRechazosComponent, {
      width: '900px',
      data: {
        auditoriaId: hallazgo.hallazgoId,
        estadoEndpoint: 'hallazgo-remision',
        auditoriaIdReferencia: 'hallazgo_id',
        // Remisiones: quién remitió, de qué dependencia a cuál, de la más reciente a la más antigua (F-12 de #898)
        etiquetaUsuario: 'Remitido por',
        ordenarPor: 'fecha_creacion',
        titulo: 'Histórico de remisiones',
        descripcion: `Histórico de remisiones para el hallazgo ${hallazgo.indice}`,
      } as HistorialRechazosData,
    });
  }

  // ─── Persistencia ────────────────────────────────────────────────────────────

  private async crearAccion(resultado: ResultadoModalAccion, hallazgo: HallazgoTabla): Promise<void> {
    if (!(await this.prepararEdicion({ dependencia_ids: resultado.lideres }))) return;

    const body = {
      plan_mejoramiento_id: this.planMejoramientoId,
      hallazgo_id:          hallazgo.hallazgoId,
      causa:                resultado.accion.causa,
      descripcion:          resultado.accion.accionPlanteada,
      tipo_id:              resultado.accion.tipoAccionId,
      nombre_indicador:     resultado.accion.nombreIndicador,
      formula_indicador:    resultado.accion.formulaIndicador,
      meta:                 resultado.accion.meta,
      fecha_inicio:         resultado.accion.fechaInicio,
      fecha_fin:            resultado.accion.fechaFin,
      estado_id:            ESTADO_ACCION.PENDIENTE_REVISION,
      // Cargue de evidencias habilitado desde la creación (#959); el auditor puede bloquearlo después
      en_revision:          true,
      creado_por_id:        this.usuarioId,
      creado_por_rol:       this.role,
      activo:               true,
    };

    // Por el MID: valida la fecha límite de ejecución (máximo 12 meses desde el inicio del plan) y fija el inicio
    this.planAuditoriaMid.post('accion-mejora', body).subscribe({
      next: (res: any) => {
        const accionId = res.Data._id;
        this.guardarResponsables(accionId, resultado.responsablesNuevos, (fallidos, creados) => {
          const accionCode = String(hallazgo.acciones.length + 1);
          this.registrarEstadoAccion(
            accionId,
            ESTADO_ACCION.PENDIENTE_REVISION,
            null,
            () => {
              // El aviso sale solo si la acción quedó completa (con su estado registrado)
              this.notificarDependenciasDeApoyo(hallazgo, accionCode, resultado, creados, accionId);
              this.expansion.set(hallazgo.hallazgoId, true);
              this.recargarTrasCambio();
              if (fallidos > 0) {
                this.alertService.showAlert(
                  'Acción guardada con observaciones',
                  `La acción se guardó, pero no se pudieron registrar ${fallidos} responsable(s). Verifique los responsables de la acción.`
                );
              } else {
                this.alertService.showSuccessAlert('Acción guardada correctamente.', 'Guardado');
              }
            },
            () => {
              this.expansion.set(hallazgo.hallazgoId, true);
              this.recargarTrasCambio();
            }
          );
        });
      },
      error: (error) => this.alertService.showErrorAlert(this.mensajeValidacion(error, 'Error al guardar la acción de mejora.')),
    });
  }

  /**
   * NOT-003: avisa a las dependencias de apoyo recién vinculadas a una acción (solo a las que sí se guardaron).
   * Es por acción y puede salir muchas veces: la apaga el interruptor rápido `NOTIFICACIONES_POR_ACCION_HABILITADAS`.
   */
  private notificarDependenciasDeApoyo(hallazgo: HallazgoTabla, accionCode: string, resultado: ResultadoModalAccion, creados: number[], accionId: string): void {
    const apoyos = resultado.responsablesNuevos.filter(r => !r.dependencia_lider && creados.includes(r.dependencia_id));
    if (!apoyos.length) return;
    void this.notificacionesPlan.notificar({
      evento: 'dependencia_apoyo',
      planId: this.planMejoramientoId,
      auditoriaId: this.auditoriaId,
      rol: this.role,
      dependenciaIds: apoyos.map(r => r.dependencia_id),
      accionId,
      accionCode,
      findingNumber: hallazgo.indice,
      supportDependencyName: apoyos.map(r => r.nombre).filter(Boolean).join(', '),
    });
  }

  /** Un 400 del MID trae el motivo (p. ej. la fecha límite fuera de rango): se le muestra a la persona. */
  private mensajeValidacion(error: any, porDefecto: string): string {
    const detalle = error?.error?.message;
    if (error?.status === 400 && detalle) return Array.isArray(detalle) ? detalle.join(' ') : String(detalle);
    return porDefecto;
  }

  private async actualizarAccion(resultado: ResultadoModalAccion, accionAnterior: AccionPlan, hallazgo: HallazgoTabla): Promise<void> {
    // Pierden el check quienes lideraban la acción y quienes la liderarán
    if (!(await this.prepararEdicion({ accion_mejora_id: accionAnterior.accionId, dependencia_ids: resultado.lideres }))) return;

    const body = {
      causa:             resultado.accion.causa,
      descripcion:       resultado.accion.accionPlanteada,
      tipo_id:           resultado.accion.tipoAccionId,
      nombre_indicador:  resultado.accion.nombreIndicador,
      formula_indicador: resultado.accion.formulaIndicador,
      meta:              resultado.accion.meta,
      fecha_inicio:      resultado.accion.fechaInicio,
      fecha_fin:         resultado.accion.fechaFin,
      modificado_por_id:  this.usuarioId,
      modificado_por_rol: this.role,
    };

    // Si la acción venía RECHAZADA, al corregirla vuelve a PENDIENTE_REVISION
    const veniaRechazada = accionAnterior.estadoId === ESTADO_ACCION.RECHAZADA;

    this.planAuditoriaMid
      .put(`accion-mejora/${accionAnterior.accionId}`, body as any)
      .subscribe({
        next: () => {
          this.sincronizarResponsables(
            accionAnterior.accionId!,
            resultado.responsablesNuevos,
            resultado.responsablesAEliminar,
            resultado.responsablesActualizar,
            (creados) => {
              const finalizar = () => {
                this.notificarDependenciasDeApoyo(hallazgo, accionAnterior.numero, resultado, creados, accionAnterior.accionId!);
                this.recargarTrasCambio();
                this.alertService.showSuccessAlert('Acción guardada correctamente.', 'Guardado');
              };
              if (veniaRechazada) {
                this.registrarEstadoAccion(
                  accionAnterior.accionId!,
                  ESTADO_ACCION.PENDIENTE_REVISION,
                  null,
                  finalizar,
                  () => this.recargarTrasCambio()
                );
              } else {
                finalizar();
              }
            }
          );
        },
        error: (error) => this.alertService.showErrorAlert(this.mensajeValidacion(error, 'Error al actualizar la acción de mejora.')),
      });
  }

  // ─── Revisión del auditor (dictamen por acción) ───────────────────────────────

  /** Etiqueta del dictamen según el estado de la acción */
  etiquetaDictamen(estadoId: number): string {
    if (estadoId === ESTADO_ACCION.APROBADA) return 'Conforme';
    if (estadoId === ESTADO_ACCION.RECHAZADA) return 'No conforme';
    return 'Pendiente';
  }

  /** Resumen del dictamen de las acciones de un hallazgo (fila de grupo) */
  resumenHallazgo(hallazgoId: string): { texto: string; clase: string } {
    const acciones = this.getHallazgo(hallazgoId)?.acciones ?? [];
    if (!acciones.length) return { texto: 'Sin acciones', clase: 'estado-sin-acciones' };

    const total = acciones.length;
    const aprobadas = acciones.filter(a => a.estadoId === ESTADO_ACCION.APROBADA).length;
    const rechazadas = acciones.filter(a => a.estadoId === ESTADO_ACCION.RECHAZADA).length;

    if (rechazadas > 0) return { texto: `No conforme (${rechazadas}/${total})`, clase: 'estado-rechazada' };
    if (aprobadas === total) return { texto: `Conforme (${aprobadas}/${total})`, clase: 'estado-aprobada' };
    return { texto: `Pendiente dictamen (${total - aprobadas}/${total})`, clase: 'estado-pendiente' };
  }

  /** Las acciones con dictamen final solo se pueden consultar hasta que el auditado corrija el rechazo. */
  dictaminarAccion(fila: FilaTabla): void {
    const accion = fila.accion;
    if (!accion?.accionId) return;

    const puedeDictaminar = this.modoRevision
      && accion.estadoId === ESTADO_ACCION.PENDIENTE_REVISION;
    const data: DatosModalObservacionAccion = {
      hallazgo: {
        indice:      fila.hallazgoIndice,
        titulo:      fila.hallazgoTitulo,
        descripcion: fila.hallazgoDescripcion,
        causa:       accion.causa,
      },
      accion,
      soloLectura: !puedeDictaminar,
    };

    const dialogRef = this.dialog.open(ModalObservacionAccionComponent, {
      width: '1000px',
      data,
      autoFocus: false,
    });

    dialogRef.afterClosed().subscribe((resultado: ResultadoDictamenAccion | null) => {
      if (!resultado || !puedeDictaminar) return;
      const aprobada = resultado.estadoId === ESTADO_ACCION.APROBADA;
      this.registrarEstadoAccion(
        accion.accionId!,
        resultado.estadoId,
        resultado.observacion,
        () => {
          const finalizar = () => {
            this.alertService.showSuccessAlert(
              `La acción ${accion.numero} del hallazgo ${fila.hallazgoIndice} fue dictaminada como ${aprobada ? 'conforme' : 'no conforme'}.`,
              'Dictamen registrado'
            );
            this.recargarTrasCambio();
          };
          if (this.esExterna && resultado.estadoId === ESTADO_ACCION.RECHAZADA) {
            void this.devolverPlanExterno(accion.accionId!, resultado.observacion).then(finalizar).catch(() => {
              this.alertService.showErrorAlert(
                'La acción fue rechazada, pero no se pudo actualizar el estado del plan. Contacte al administrador para regularizarlo.'
              );
              this.recargarTrasCambio();
            });
            return;
          }
          if (this.esExterna && resultado.estadoId === ESTADO_ACCION.APROBADA) {
            void this.aprobarPlanExternoSiTodasLasAccionesEstanAprobadas(resultado.observacion)
              .then(finalizar)
              .catch(() => {
                this.alertService.showErrorAlert(
                  'La acción fue aprobada, pero no se pudo verificar o actualizar el estado del plan. Contacte al administrador para regularizarlo.'
                );
                this.recargarTrasCambio();
              });
            return;
          }
          finalizar();
        }
      );
    });
  }

  /**
   * Una acción externa no conforme devuelve el plan (#955). Por el MID: cambia el estado solo si sigue en
   * revisión y quita el check de las dependencias del hallazgo, que deben corregir y confirmar de nuevo.
   */
  private async devolverPlanExterno(accionId: string, observacion: string): Promise<void> {
    const { estado_id } = await firstValueFrom(
      this.firmaPlan.devolverPorAccion(this.planMejoramientoId, accionId, this.usuarioId, this.role, observacion),
    );
    this.estadoPlanCambiado.emit(estado_id);
  }

  private async aprobarPlanExternoSiTodasLasAccionesEstanAprobadas(observacion: string): Promise<void> {
    if (!this.esExterna) return;
    if (!this.planMejoramientoId) {
      throw new Error('No se encontró el plan de mejoramiento externo.');
    }

    const respuesta: any = await firstValueFrom(
      this.planAuditoriaService.get(
        `accion-mejora?query=plan_mejoramiento_id:${this.planMejoramientoId},activo:true&limit=0&fields=estado_id`
      )
    );
    if (!Array.isArray(respuesta?.Data)) {
      throw new Error('No se pudieron consultar los estados de las acciones del plan.');
    }

    const todasAprobadas = respuesta.Data.length > 0
      && respuesta.Data.every((accion: any) =>
        Number(accion.estado_id ?? ESTADO_ACCION.PENDIENTE_REVISION) === ESTADO_ACCION.APROBADA
      );
    if (!todasAprobadas) return;

    await this.registrarEstadoPlanExterno(
      environment.AUDITORIA_ESTADO.PLAN_MEJORAMIENTO.APROBADO_PLAN_MEJORAMIENTO,
      observacion,
    );
  }

  private async registrarEstadoPlanExterno(
    estadoId: number,
    observacion: string,
    estadoActual?: number,
  ): Promise<void> {
    if (!this.esExterna) return;
    if (!this.planMejoramientoId) {
      throw new Error('No se encontró el plan de mejoramiento externo.');
    }

    let estadoPlanActual = estadoActual;
    if (estadoPlanActual === undefined) {
      const planResponse: any = await firstValueFrom(
        this.planAuditoriaService.get(`plan-mejoramiento/${this.planMejoramientoId}`)
      );
      if (planResponse?.Data?.estado_id == null) {
        throw new Error('No se pudo consultar el estado actual del plan de mejoramiento.');
      }
      estadoPlanActual = Number(planResponse.Data.estado_id);
      if (!Number.isFinite(estadoPlanActual)) {
        throw new Error('El plan de mejoramiento devolvió un estado inválido.');
      }
    }

    if (estadoPlanActual !== estadoId) {
      await firstValueFrom(this.planAuditoriaService.post('plan-mejoramiento-estado', {
        plan_mejoramiento_id: this.planMejoramientoId,
        usuario_id: this.usuarioId,
        usuario_rol: this.role,
        observacion,
        estado_id: estadoId,
        fase_id: environment.AUDITORIA_FASE.PLAN_MEJORAMIENTO,
        fecha_ejecucion_estado: new Date().toISOString(),
        activo: true,
      }));
    }

    this.estadoPlanCambiado.emit(estadoId);
  }

  verHistorialAccion(accion: AccionPlan | undefined): void {
    if (!accion?.accionId) return;
    this.dialog.open(ModalHistorialObservacionesAccionComponent, {
      width: '900px',
      data: { accionMejoraId: accion.accionId, accionPlanteada: accion.accionPlanteada },
    });
  }

  private registrarEstadoAccion(
    accionId: string,
    estadoId: number,
    observacion: string | null,
    callback: () => void,
    alFallar?: () => void
  ): void {
    const body = {
      accion_mejora_id:       accionId,
      usuario_id:             this.usuarioId,
      usuario_rol:            this.role,
      observacion,
      estado_id:              estadoId,
      fecha_ejecucion_estado: new Date().toISOString(),
      activo:                 true,
    };

    this.planAuditoriaService.post('accion-mejora-estado', body).subscribe({
      next: () => callback(),
      error: () => {
        this.alertService.showErrorAlert('Error al registrar el estado de la acción.');
        alFallar?.();
      },
    });
  }

  eliminarAccion(hallazgo: HallazgoTabla | undefined, accion: AccionPlan | undefined): void {
    if (!hallazgo || !accion?.accionId) return;

    this.alertService.showConfirmAlert('¿Eliminar esta acción de mejora?').then(async conf => {
      if (!conf.value) return;
      if (!(await this.prepararEdicion({ accion_mejora_id: accion.accionId }))) return;

      this.planAuditoriaService.delete('accion-mejora', { id: accion.accionId }).subscribe({
        next: () => this.recargarTrasCambio(),
        error: () => this.alertService.showErrorAlert('Error al eliminar la acción.'),
      });
    });
  }

  // ─── Responsables ────────────────────────────────────────────────────────────

  private guardarResponsables(
    accionId: string,
    responsables: { dependencia_id: number; dependencia_lider: boolean }[],
    callback: (fallidos: number, creados: number[]) => void
  ): void {
    if (!responsables.length) { callback(0, []); return; }

    // catchError individual: un fallo no cancela el resto del forkJoin
    const requests = responsables.map(r =>
      this.planAuditoriaService.post('responsable-accion', {
        accion_mejora_id:  accionId,
        dependencia_id:    r.dependencia_id,
        dependencia_lider: r.dependencia_lider,
        activo:            true,
      }).pipe(catchError(err => { console.error('Error responsable:', err); return of(null); }))
    );

    forkJoin(requests).subscribe({
      next: (respuestas) => callback(
        respuestas.filter(r => r === null).length,
        responsables.filter((_, i) => respuestas[i] !== null).map(r => r.dependencia_id)
      ),
      error: () => callback(responsables.length, []),
    });
  }

  // Texto de cada descripción para el Excel. Si el gestor documental falla, la exportación continúa con el marcador
  private async descripcionesParaExportar(hallazgos: HallazgoTabla[]): Promise<Map<string, string>> {
    const entradas = await Promise.all(hallazgos.map(async (hallazgo): Promise<[string, string]> => {
      if (!esEnlaceNuxeo(hallazgo.descripcion)) {
        return [hallazgo.hallazgoId, descripcionATexto(hallazgo.descripcion)];
      }
      try {
        const html = await descripcionAHtml(hallazgo.descripcion, (uuid) => this.nuxeoService.obtenerPorUUID(uuid));
        return [hallazgo.hallazgoId, descripcionATexto(html)];
      } catch (error) {
        console.error(`No se pudo obtener la descripción del hallazgo ${hallazgo.indice}:`, error);
        return [hallazgo.hallazgoId, TEXTO_CONTENIDO_CON_IMAGENES];
      }
    }));
    return new Map(entradas);
  }

  async exportarTabla(): Promise<void> {
    if (!this.informeId || !this.totalHallazgos) {
      this.alertService.showAlert('Sin registros', 'No hay hallazgos para exportar.');
      return;
    }

    // Con paginación la tabla solo tiene la página actual: se consulta el plan completo
    let todos: HallazgoTabla[];
    try {
      // Sin tolerar errores: si falla una consulta no se descarga una matriz incompleta
      todos = (await firstValueFrom(this.consultarHallazgos(this.informeId, 0, 0, false))).hallazgos;
    } catch (error) {
      console.error('Error consultando hallazgos para exportar:', error);
      this.alertService.showErrorAlert('Error al exportar la tabla.');
      return;
    }

    const headers = [
        "No. Hallazgo",
        "Descripción del Hallazgo",
        "Causa del Hallazgo",
        "No. Acción",
        "Tipo de Acción",
        "Acción Planteada",
        "Nombre del Indicador",
        "Fórmula del Indicador",
        "Meta",
        "Responsable de la Acción",
        "Fecha Inicio",
        "Fecha Fin"
      ];

    const descripciones = await this.descripcionesParaExportar(todos);

    // Una fila por acción; los hallazgos sin acciones también se exportan con las columnas de acción vacías
    const rows = todos.flatMap(hallazgo => {
            // La causa es de cada acción (#947): en un hallazgo sin acciones queda vacía
      const datosHallazgo = [hallazgo.indice, descripciones.get(hallazgo.hallazgoId)];
      if (!hallazgo.acciones.length) {
        return [[...datosHallazgo, '', '', '', '', '', '', '', '', '', '']];
      }
      return hallazgo.acciones.map(accion => [
        ...datosHallazgo,
        accion.causa,
        accion.numero,
        accion.tipoAccion,
        accion.accionPlanteada,
        accion.nombreIndicador,
        accion.formulaIndicador,
        accion.meta,
        accion.responsable,
        accion.fechaInicio,
        accion.fechaFin,
      ]);
    });

    const payload = {
        worksheets: [{
          name: "Acciones de mejora",
          rows: [headers, ...rows]
        }]
      };

    const consecutivoOCI = this.auditoria.consecutivo_OCI ?? 'sin_consecutivo';
    const tipoEvaluacion = this.auditoria.tipo_evaluacion_nombre?.toLowerCase().replace(/\s+/g, '_') ?? 'sin_tipo';

    try {
      const excel = await firstValueFrom(
        this.planAuditoriaMid.post('cargue-masivo/exportar-excel', payload).pipe(
          map((res: any) => {
            if (!res?.base64)
              throw new Error("Respuesta inválida del servidor: base64 no encontrado");

            return res.base64;
          })
        )
      );

      await this.descargaService.descargarArchivo(
        excel,
        "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        `acciones_mejora_${tipoEvaluacion}_${consecutivoOCI}`
      );
    } catch (error) {
      console.error('Error exportar tabla:', error);
      this.alertService.showErrorAlert('Error al exportar la tabla.');
    }
  }

  private sincronizarResponsables(
    accionId: string,
    nuevos: { dependencia_id: number; dependencia_lider: boolean }[],
    aEliminar: string[],
    aActualizar: { _id: string; dependencia_lider: boolean }[],
    callback: (creados: number[]) => void
  ): void {
    const creaciones = nuevos.map(r =>
      this.planAuditoriaService.post('responsable-accion', {
        accion_mejora_id:  accionId,
        dependencia_id:    r.dependencia_id,
        dependencia_lider: r.dependencia_lider,
        activo:            true,
      }).pipe(catchError(err => { console.error('Error responsable:', err); return of(null); }))
    );

    const eliminaciones = aEliminar.map(id =>
      this.planAuditoriaService
        .delete('responsable-accion', { id })
        .pipe(catchError(err => { console.error('Error eliminar responsable:', err); return of(null); }))
    );

    // Cambio de rol líder ↔ apoyo de un responsable que ya existía
    const actualizaciones = aActualizar.map(r =>
      this.planAuditoriaService
        .put(`responsable-accion/${r._id}`, { dependencia_lider: r.dependencia_lider } as any)
        .pipe(catchError(err => { console.error('Error actualizar responsable:', err); return of(null); }))
    );

    const todas = [...creaciones, ...eliminaciones, ...actualizaciones];
    if (!todas.length) { callback([]); return; }

    forkJoin(todas).subscribe({
      // Las creaciones van primero en `todas`: sirven para avisar solo de los responsables que sí se guardaron
      next: (resultados) => callback(nuevos.filter((_, i) => resultados[i] !== null).map(r => r.dependencia_id)),
      error: () => callback([]),
    });
  }
}
