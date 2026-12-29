import { Component, OnInit, ViewChild } from '@angular/core';
import { Location } from '@angular/common';
import { ActivatedRoute, Router } from '@angular/router';
import { MatDialog } from '@angular/material/dialog';
import { Subscription, catchError, of } from 'rxjs';
import { PlanAnualAuditoriaMid } from 'src/app/core/services/plan-anual-auditoria-mid.service';
import { PlanAnualAuditoriaService } from 'src/app/core/services/plan-anual-auditoria.service';
import { AlertService } from 'src/app/shared/services/alert.service';
import { NotificacionesPlanMejoramientoService } from 'src/app/shared/services/notificaciones-plan-mejoramiento.service';
import { RolService } from 'src/app/core/services/rol.service';
import { UserService } from 'src/app/core/services/user.service';
import { environment } from 'src/environments/environment';
import { ModalVerDocumentoComponent } from 'src/app/shared/elements/components/dialogs/modal-ver-documento/modal-ver-documento.component';
import { DatosModalRechazoPlan, ModalRechazoPlanComponent } from './modal-rechazo-plan/modal-rechazo-plan.component';
import { DatosModalAprobacionPlan, ModalAprobacionPlanComponent } from './modal-aprobacion-plan/modal-aprobacion-plan.component';
import { DatosAsignarEjecutoresPlan, DependenciaPlan, ModalAsignarEjecutoresPlanComponent } from './modal-asignar-ejecutores-plan/modal-asignar-ejecutores-plan.component';
import { DatosModalFechaInicioPlan, ModalFechaInicioPlanComponent } from './modal-fecha-inicio-plan/modal-fecha-inicio-plan.component';
import { DocumentosAuditoriaPlanService } from '../../../services/documentos-auditoria-plan.service';
import { AlcanceAuditado, RemisionHallazgosService, RemitidoFormulacion } from '../../../services/remision-hallazgos.service';
import { firstValueFrom } from 'rxjs';
import { FirmaPlanMejoramientoService } from '../../../services/firma-plan-mejoramiento.service';
import { PanelFirmaPlanComponent } from '../panel-firma-plan/panel-firma-plan.component';

const ESTADO_PLAN = environment.AUDITORIA_ESTADO.PLAN_MEJORAMIENTO;

// Nombre del estado del plan para el chip del encabezado
const NOMBRES_ESTADO_PLAN: Record<number, string> = {
  [ESTADO_PLAN.SIN_PLAN_MEJORAMIENTO]:              'Sin plan de mejoramiento',
  [ESTADO_PLAN.CREANDO_PLAN_MEJORAMIENTO]:          'En formulación',
  [ESTADO_PLAN.REVISION_PLAN_MEJORAMIENTO_AUDITOR]: 'En revisión del auditor',
  [ESTADO_PLAN.APROBADO_PLAN_MEJORAMIENTO]:         'Aprobado',
  [ESTADO_PLAN.RECHAZADO_PLAN_MEJORAMIENTO]:        'Devuelto con observaciones',
  [ESTADO_PLAN.FIRMA_DEPENDENCIAS_PLAN_MEJORAMIENTO]: 'En firma de dependencias',
  [ESTADO_PLAN.FIN_PLAN_MEJORAMIENTO]:              'Finalizado',
};

@Component({
  selector: 'app-ver-plan',
  templateUrl: './ver-plan.component.html',
  styleUrls: ['../vista-plan.css', './ver-plan.component.css'],
  standalone: false,
})
export class VerPlanComponent implements OnInit {
  @ViewChild(PanelFirmaPlanComponent) private readonly panelFirma?: PanelFirmaPlanComponent;
  readonly estadoSinPlan = ESTADO_PLAN.SIN_PLAN_MEJORAMIENTO;
  readonly estadoEnFirma = ESTADO_PLAN.FIRMA_DEPENDENCIAS_PLAN_MEJORAMIENTO;
  auditoriaId!: string;
  /** true cuando el plan es de una auditoría externa (modelo paralelo). */
  esExterna = false;
  planMejoramientoId!: string;
  auditoria: any = null;
  cargando = true;
  estadoPlanId: number | null = null;

  planEstadoId: number | null = null;
  /** Estado y hallazgo de cada acción de mejora del plan (para validar la decisión y el avance) */
  accionesPlan: { estadoId: number; hallazgoId: string }[] = [];
  /** Consulta de estados en curso: se cancela si empieza otra, para que una respuesta vieja no pise la nueva */
  private estadosSub?: Subscription;
  /** Auditor(es) asignados al plan */
  auditoresPlan = '';

  // Remisión de hallazgos (#987)
  /** Alcance del auditado (Jefe/Asistente de dependencia); null para los demás roles */
  alcance: AlcanceAuditado | null = null;
  /** La tabla espera al alcance: el destino solo ve los hallazgos remitidos a su dependencia */
  alcanceResuelto = false;
  remitidos: RemitidoFormulacion[] = [];
  private remitidosSub?: Subscription;

  /** El auditado ve el plan solo por hallazgos remitidos a su dependencia */
  get esDestino(): boolean {
    return !!this.alcance && !this.alcance.es_dependencia_auditoria;
  }
  mostrarInformacion = true;

  get estadosAcciones(): number[] {
    return this.accionesPlan.map(a => a.estadoId);
  }

  private role: string | null = null;
  private usuarioId = 0;

  readonly ESTADO_ACCION = environment.ACCION_MEJORA_ESTADOS;

  // El auditor puede dictaminar acciones pendientes en la revisión actual.
  get modoRevision(): boolean {
    return this.mostrarAccionesRevision();
  }

  // Plan aprobable solo si hay acciones y todas están APROBADA
  get todasAprobadas(): boolean {
    return this.estadosAcciones.length > 0
      && this.estadosAcciones.every(e => e === this.ESTADO_ACCION.APROBADA);
  }

  // Todas las acciones fueron revisadas (ninguna en PENDIENTE_REVISION)
  get todasRevisadas(): boolean {
    return this.estadosAcciones.length > 0
      && this.estadosAcciones.every(e => e !== this.ESTADO_ACCION.PENDIENTE_REVISION);
  }

  // Plan rechazable solo tras revisar todas y con al menos una RECHAZADA
  get algunaRechazada(): boolean {
    return this.todasRevisadas
      && this.estadosAcciones.some(e => e === this.ESTADO_ACCION.RECHAZADA);
  }

  // Salvaguarda: el auditor puede devolver el plan cuando hay al menos una acción rechazada
  // o cuando el plan no tiene ninguna acción formulada (plan vacío que de otro modo quedaría
  // atascado en REVISION_PLAN_MEJORAMIENTO_AUDITOR sin poder aprobarse ni devolverse).
  get puedeDevolver(): boolean {
    return this.algunaRechazada || this.estadosAcciones.length === 0;
  }

  // La barra de avance se marca como completada (verde) cuando el 100% está dictaminado
  get dictamenCompleto(): boolean {
    return this.totalAcciones > 0 && this.porcentajeDictamen === 100;
  }

  readonly fuentes: Record<number, string> = {
    1: 'Auditoría Interna',
    2: 'Auditoría Externa',
    3: 'Producto/Servicio No Conforme',
    4: 'Quejas, reclamos o sugerencias',
    5: 'Revisión por la Dirección',
    6: 'Evaluación del desempeño',
    7: 'Mejoramiento Continuo',
  };

  fuenteNombre = '';
  /** Inicio (apertura) del plan, ISO */
  fechaInicioPlan: string | null = null;
  /** Fin del plan (#979) */
  fechaFinPlan: string | null = null;

  // ─── Encabezado y avance del dictamen ────────────────────────────────────────

  get titulo(): string {
    return this.modoRevision ? 'Revisión y Evaluación del Plan de Mejoramiento' : 'Ver Plan de Mejoramiento';
  }

  get breadcrumb(): string {
    return `<p>Planes de Mejoramiento / <b>${this.titulo}</b></p>`;
  }

  get estadoPlanNombre(): string {
    return this.planEstadoId === null ? '' : (NOMBRES_ESTADO_PLAN[this.planEstadoId] ?? '');
  }

  get expediente(): string {
    return this.auditoria?.consecutivo_OCI || String(this.auditoria?.consecutivo_no_auditoria ?? '');
  }

  get dependenciasAuditadas(): string {
    return (this.auditoria?.dependencia_nombre ?? []).filter(Boolean).join(', ');
  }

  get procesoResponsable(): string {
    const proceso = this.auditoria?.proceso_nombre;
    return Array.isArray(proceso) ? proceso.filter(Boolean).join(', ') : (proceso ?? '');
  }

  get totalAcciones(): number {
    return this.accionesPlan.length;
  }

  get accionesAprobadas(): number {
    return this.estadosAcciones.filter(e => e === this.ESTADO_ACCION.APROBADA).length;
  }

  get accionesRechazadas(): number {
    return this.estadosAcciones.filter(e => e === this.ESTADO_ACCION.RECHAZADA).length;
  }

  get accionesPendientes(): number {
    return this.totalAcciones - this.accionesAprobadas - this.accionesRechazadas;
  }

  get porcentajeDictamen(): number {
    if (!this.totalAcciones) return 0;
    return Math.round(((this.totalAcciones - this.accionesPendientes) / this.totalAcciones) * 100);
  }

  get totalHallazgosConAcciones(): number {
    return new Set(this.accionesPlan.map(a => a.hallazgoId)).size;
  }

  get lideresDelProceso(): string {
    return (this.auditoria?.datos_dependencias ?? [])
      .map((d: any) => d.jefe_nombre).filter(Boolean).join(', ') || '';
  }

  get gestoresDelProceso(): string {
    return (this.auditoria?.datos_dependencias ?? [])
      .map((d: any) => d.dependencia_nombre).filter(Boolean).join(', ') || '';
  }

  /**
   * Dependencias auditadas del plan (pares id + nombre). Un plan puede cubrir
   * varias dependencias: `auditoria.dependencia_id` y `dependencia_nombre` son
   * arreglos paralelos resueltos por el MID.
   */
  get dependenciasDelPlan(): DependenciaPlan[] {
    const ids: number[] = Array.isArray(this.auditoria?.dependencia_id)
      ? this.auditoria.dependencia_id
      : this.auditoria?.dependencia_id != null
        ? [this.auditoria.dependencia_id]
        : [];
    const nombres: string[] = Array.isArray(this.auditoria?.dependencia_nombre)
      ? this.auditoria.dependencia_nombre
      : [];
    return ids
      .filter((id) => id != null)
      .map((id, idx) => ({
        dependencia_id: Number(id),
        dependencia_nombre: nombres[idx] ?? `Dependencia ${id}`,
      }));
  }

  /**
   * Solo el Auditor experto puede consultar los ejecutores del plan desde esta
   * vista (solo lectura); la asignación se realiza en la vista del auditado.
   */
  get puedeVerEjecutores(): boolean {
    return this.rolService.tieneRol(environment.ROL.AUDITOR_EXPERTO);
  }

  /** Abre el modal de ejecutores del plan en solo lectura (vista del auditor). */
  verEjecutores(): void {
    if (!this.planMejoramientoId) return;

    const dependencias = this.dependenciasDelPlan;
    if (dependencias.length === 0) {
      this.alertService.showAlert(
        'Sin dependencias',
        'No se encontraron dependencias auditadas asociadas a este plan.'
      );
      return;
    }

    const data: DatosAsignarEjecutoresPlan = {
      plan_mejoramiento_id: this.planMejoramientoId,
      dependencias,
      soloLectura: true,
    };

    this.dialog.open(ModalAsignarEjecutoresPlanComponent, {
      width: '1050px',
      maxWidth: '95vw',
      data,
      autoFocus: false,
    });
  }

  /**
   * Solo la Jefatura de Control Interno modifica la fecha de inicio (#959), y solo mientras el plan está en
   * formulación o devuelto: desde la firma de las dependencias (#979) el PDF firmado quedaría con otra fecha.
   * Ocultar el botón no es el control: el MID vuelve a validar el rol, el estado y el rango.
   */
  get puedeModificarFechaInicio(): boolean {
    const estados = environment.AUDITORIA_ESTADO.PLAN_MEJORAMIENTO;
    const modificables = [
      estados.SIN_PLAN_MEJORAMIENTO,
      estados.CREANDO_PLAN_MEJORAMIENTO,
      estados.RECHAZADO_PLAN_MEJORAMIENTO,
    ];
    return (
      !!this.planMejoramientoId &&
      this.estadoPlanId !== null &&
      modificables.includes(this.estadoPlanId) &&
      this.rolService.tieneRol(environment.ROL.JEFE)
    );
  }

  /** Abre el modal y, al confirmar, guarda la nueva fecha de inicio por el MID. */
  cambiarFechaInicio(): void {
    if (!this.puedeModificarFechaInicio) return;

    const data: DatosModalFechaInicioPlan = {
      expediente: this.auditoria?.consecutivo_OCI,
      fechaActual: this.fechaInicioPlan,
    };
    this.dialog
      .open(ModalFechaInicioPlanComponent, { width: '560px', maxWidth: '95vw', data, autoFocus: false })
      .afterClosed()
      .subscribe((nueva: Date | null) => {
        if (!nueva) return;
        this.planAuditoriaMid
          .put(`plan-mejoramiento/${this.planMejoramientoId}`, {
            fecha_apertura: nueva.toISOString(),
            usuario_id: this.usuarioId,
            usuario_rol: this.role,
          })
          .subscribe({
            next: () => {
              // NOT-018: aviso del cambio de inicio a la dependencia, sus ejecutores y los auditores (inactivo con NOTIFICACIONES_HABILITADAS en false)
              void this.notificacionesPlan.notificar({
                evento: 'inicio_plan_modificado',
                planId: this.planMejoramientoId,
                auditoriaId: this.auditoriaId,
                rol: this.role,
                fechaAnterior: this.fechaInicioPlan ?? undefined,
                fechaNueva: nueva,
              });
              this.fechaInicioPlan = nueva.toISOString();
              this.alertService.showSuccessAlert('La fecha de inicio del plan se actualizó.', 'Guardado');
            },
            error: (error) => {
              // Un 400 trae el motivo (día no hábil o fechas límite que quedarían fuera del rango de 12 meses)
              const detalle = error?.error?.message;
              const motivo = error?.status === 400 && detalle ? (Array.isArray(detalle) ? detalle.join(' ') : String(detalle)) : null;
              this.alertService.showErrorAlert(motivo ?? 'No se pudo actualizar la fecha de inicio del plan.');
            },
          });
      });
  }

  mostrarAccionesRevision(): boolean {
    const estadosPlan = environment.AUDITORIA_ESTADO.PLAN_MEJORAMIENTO;
    const enRevision = this.estadoPlanId === estadosPlan.REVISION_PLAN_MEJORAMIENTO_AUDITOR;
    const rechazoExternoConPendientes = this.esExterna
      && this.estadoPlanId === estadosPlan.RECHAZADO_PLAN_MEJORAMIENTO
      && this.accionesPlan.some(a => a.estadoId === this.ESTADO_ACCION.RECHAZADA)
      && this.accionesPlan.some(a => a.estadoId === this.ESTADO_ACCION.PENDIENTE_REVISION);

    // Un rechazo externo marca el plan como rechazado, pero no debe bloquear el dictamen
    // de las demás acciones pendientes de la revisión actual.
    if (!enRevision && !rechazoExternoConPendientes) {
      return false;
    }
    return this.rolService.permisoCreacion([
      environment.ROL.JEFE,
      environment.ROL.AUDITOR_EXPERTO,
      environment.ROL.AUDITOR,
    ]);
  }

  /**
   * Consolidación del plan completo (botones globales "Aprobar plan" / "Devolver con observaciones").
   * En auditorías externas el dictamen es incremental por acción, no se consolida el plan entero,
   * así que estos botones no aplican; el dictamen de cada acción se registra individualmente.
   */
  mostrarConsolidacionPlan(): boolean {
    return !this.esExterna && this.mostrarAccionesRevision();
  }

  constructor(
    private readonly route: ActivatedRoute,
    private readonly router: Router,
    private readonly location: Location,
    private readonly dialog: MatDialog,
    private readonly planAuditoriaMid: PlanAnualAuditoriaMid,
    private readonly planAuditoriaService: PlanAnualAuditoriaService,
    private readonly alertService: AlertService,
    private readonly rolService: RolService,
    private readonly userService: UserService,
    private readonly documentosAuditoriaPlan: DocumentosAuditoriaPlanService,
    private readonly notificacionesPlan: NotificacionesPlanMejoramientoService,
    private readonly remisionHallazgos: RemisionHallazgosService,
    private readonly firmaPlan: FirmaPlanMejoramientoService,
  ) {}

  async ngOnInit(): Promise<void> {
    this.auditoriaId = this.route.snapshot.paramMap.get('id')!;
    // Asegura que los roles del usuario estén cargados antes de evaluar permisos
    // (de lo contrario los getters de permiso devuelven false y se oculta el botón).
    await this.rolService.cargarRoles();
    this.role = this.rolService.getRolPrioritario([
      environment.ROL.JEFE,
      environment.ROL.AUDITOR_EXPERTO,
      environment.ROL.AUDITOR,
      environment.ROL.AUDITOR_ASISTENTE,
    ]);
    this.usuarioId = await this.userService.getPersonaId();
    this.cargarDatos();
  }

  private cargarDatos(): void {
    // El id de ruta puede ser auditoria_id (interno) o auditoria_externa_id (externo): se resuelve
    // primero el plan externo; si existe, la vista se carga desde el modelo paralelo externo.
    this.planAuditoriaService
      .get(`plan-mejoramiento?query=auditoria_externa_id:${this.auditoriaId},activo:true&limit=1`)
      .pipe(catchError(() => of({ Data: [] })))
      .subscribe({
        next: (res) => {
          if (res?.Data?.length > 0) {
            this.esExterna = true;
            this.cargarDatosExterna();
          } else {
            this.cargarDatosInterna();
          }
        },
        error: () => { this.cargando = false; },
      });
  }

  private cargarDatosInterna(): void {
    this.planAuditoriaMid.get(`auditoria/${this.auditoriaId}`).subscribe({
      next: (res) => {
        this.auditoria = res.Data;
        this.cargarPlan();
      },
      error: () => { this.cargando = false; }
    });
  }

  /** Auditoría externa: detalle unificado del MID (auditoría + hallazgos + plan). */
  private cargarDatosExterna(): void {
    this.planAuditoriaMid.get(`auditoria-externa/${this.auditoriaId}`).subscribe({
      next: (res) => {
        const ext = res?.Data;
        if (!ext) { this.cargando = false; return; }
        this.auditoria = {
          ...ext,
          titulo: ext.nombre_auditoria,
          consecutivo_no_auditoria: ext.codigo_entidad,
          dependencia_nombre: ext.dependencias_nombre,
        };
        const plan = ext.plan_mejoramiento;
        if (plan?._id) {
          this.planMejoramientoId = plan._id;
          this.planEstadoId = plan.estado_id ?? null;
          this.estadoPlanId = plan.estado_id ?? null;
          this.fuenteNombre = this.fuentes[plan.fuente] ?? '';
          this.fechaInicioPlan = plan.fecha_apertura ?? null;
          this.fechaFinPlan = plan.fecha_fin ?? null;
          this.cargarEstadosAcciones();
          this.cargarAuditoresPlan();
        }
        this.cargando = false;
      },
      error: () => { this.cargando = false; },
    });
  }

  private cargarPlan(): void {
    this.planAuditoriaService
      .get(`plan-mejoramiento?query=auditoria_id:${this.auditoriaId},activo:true`)
      .subscribe({
        next: (res) => {
          const plan = res?.Data?.[0];
          if (plan) {
            this.planMejoramientoId = plan._id;
            this.planEstadoId = plan.estado_id ?? null;
            this.estadoPlanId = plan.estado_id ?? null;
            this.fuenteNombre = this.fuentes[plan.fuente] ?? '';
            this.fechaInicioPlan = plan.fecha_apertura ?? null;
            this.fechaFinPlan = plan.fecha_fin ?? null;
            this.cargarEstadosAcciones();
            this.cargarAuditoresPlan();
            this.cargarAlcance();
            this.cargarRemitidos();
          }
          this.cargando = false;
        },
        error: () => { this.cargando = false; }
      });
  }

  // Carga los estado_id de las acciones del plan para validar la decisión del plan
  cargarEstadosAcciones(): void {
    if (!this.planMejoramientoId) return;
    this.estadosSub?.unsubscribe();
    this.estadosSub = this.planAuditoriaService
      // Consulta liviana de todo el plan (la tabla está paginada): solo estado y hallazgo
      .get(`accion-mejora?query=plan_mejoramiento_id:${this.planMejoramientoId},activo:true&limit=0&fields=estado_id,hallazgo_id`)
      .subscribe({
        next: (res) => {
          this.accionesPlan = (res?.Data ?? []).map((a: any) => ({
            estadoId:   a.estado_id ?? this.ESTADO_ACCION.PENDIENTE_REVISION,
            hallazgoId: typeof a.hallazgo_id === 'object' ? a.hallazgo_id?._id : a.hallazgo_id,
          }));
        },
        error: () => { this.accionesPlan = []; }
      });
  }

  /** La tabla cambió (dictamen de una acción): refresca estados y remitidos */
  alCambiarTabla(): void {
    this.cargarEstadosAcciones();
    this.cargarRemitidos();
  }

  /**
   * Alcance del auditado en el plan (#987). Si falla, la tabla no se muestra: sin él no se sabe
   * si la persona puede ver todos los hallazgos o solo los remitidos a su dependencia.
   */
  private cargarAlcance(): void {
    // OCI (jefe y auditores) ve el plan completo aunque también tenga un rol de dependencia
    if (this.role) {
      this.alcanceResuelto = true;
      return;
    }
    this.remisionHallazgos.alcance(this.planMejoramientoId).subscribe({
      next: (alcance) => {
        this.alcance = alcance;
        this.alcanceResuelto = true;
      },
      error: () => {
        this.alertService.showErrorAlert('No se pudo determinar su dependencia en este plan.');
      },
    });
  }

  private cargarRemitidos(): void {
    this.remitidosSub?.unsubscribe();
    this.remitidosSub = this.remisionHallazgos.remitidos(this.planMejoramientoId)
      .subscribe((remitidos) => { this.remitidos = remitidos; });
  }

  actualizarEstadoPlan(estadoId: number): void {
    this.estadoPlanId = estadoId;
    this.planEstadoId = estadoId;
    // Una acción externa no conforme quita checks: el panel debe mostrarlo (#955)
    this.panelFirma?.cargar();
  }

  private cargarAuditoresPlan(): void {
    this.planAuditoriaMid
      .get(`plan-mejoramiento-auditor?query=plan_mejoramiento_id:${this.planMejoramientoId},activo:true`)
      .subscribe({
        next: (res) => {
          this.auditoresPlan = (res?.Data ?? [])
            .map((a: any) => a.auditor_nombre)
            .filter(Boolean)
            .join(', ');
        },
        error: () => { this.auditoresPlan = ''; }
      });
  }

  get cargandoExpediente(): boolean {
    return this.documentosAuditoriaPlan.cargando;
  }

  verExpediente(): void {
    if (!this.auditoria) return;
    this.documentosAuditoriaPlan.verDocumentosAuditoria(this.auditoria);
  }

  /**
   * Formato del plan de mejoramiento (PDF) en solo lectura. Si hay un documento vigente (en firma o ya firmado
   * por las dependencias, #979) se muestra ese; si no, se genera con los datos del momento.
   */
  async verFormato(): Promise<void> {
    const documento = this.planMejoramientoId
      ? await firstValueFrom(this.firmaPlan.resumen(this.planMejoramientoId))
          .then((resumen) => resumen?.documento)
          .catch(() => null)
      : null;
    if (documento) {
      const base64 = await this.firmaPlan.obtenerDocumento(documento.nuxeo_enlace);
      if (base64) {
        this.dialog.open(ModalVerDocumentoComponent, { width: '1000px', data: base64, autoFocus: false });
        return;
      }
    }
    this.planAuditoriaMid.get(`plantilla/plan-mejoramiento/${this.auditoriaId}`).subscribe({
      next: (res: any) => {
        const documentoBase64 = res?.Data;
        if (!documentoBase64) {
          this.alertService.showErrorAlert('No fue posible generar el formato del plan de mejoramiento.');
          return;
        }
        this.dialog.open(ModalVerDocumentoComponent, {
          width: '1000px',
          data: documentoBase64,
          autoFocus: false,
        });
      },
      error: () => {
        this.alertService.showErrorAlert('No fue posible generar el formato del plan de mejoramiento.');
      }
    });
  }

  aprobar(): void {
    if (!this.todasAprobadas) {
      this.alertService.showAlert(
        'No se puede aprobar el plan',
        'Para aprobar el plan, todas las acciones de mejora deben estar aprobadas.'
      );
      return;
    }

    const data: DatosModalAprobacionPlan = {
      expediente:     this.expediente,
      totalAcciones:  this.totalAcciones,
      totalHallazgos: this.totalHallazgosConAcciones,
    };

    this.dialog.open(ModalAprobacionPlanComponent, { width: '700px', data }).afterClosed().subscribe((confirmado: boolean) => {
      if (!confirmado) return;

      const body = {
        usuario_id:             this.usuarioId,
        usuario_rol:            this.role,
        observacion:            'Plan de mejoramiento aprobado',
        fase_id:                environment.AUDITORIA_FASE.PLAN_MEJORAMIENTO,
        fecha_ejecucion_estado: new Date().toISOString(),
        activo:                 true,
      };

      // El MID genera el no_accion de cada acción y luego registra el estado APROBADO
      this.planAuditoriaMid.post(`plan-mejoramiento/aprobaciones/${this.planMejoramientoId}`, body).subscribe({
        next: () => {
          // NOT-008: aviso a la dependencia y a sus ejecutores (inactivo con NOTIFICACIONES_HABILITADAS en false)
          void this.notificacionesPlan.notificar({
            evento: 'aprobacion_plan',
            planId: this.planMejoramientoId,
            auditoriaId: this.auditoriaId,
            rol: this.role,
          });
          this.alertService.showSuccessAlert('El plan de mejoramiento ha sido aprobado.', 'Aprobado')
            .then(() => this.regresar());
        },
        error: () => {
          this.alertService.showErrorAlert('Error al aprobar el plan de mejoramiento.');
        }
      });
    });
  }

  rechazar(): void {
    // Un plan sin acciones de mejora que revisar puede devolverse sin exigir revisión previa:
    // de lo contrario quedaría atascado en REVISION_PLAN_MEJORAMIENTO_AUDITOR sin poder
    // aprobarse (no hay acciones aprobadas) ni devolverse.
    const planVacio = this.estadosAcciones.length === 0;

    if (!planVacio) {
      if (!this.todasRevisadas) {
        this.alertService.showAlert(
          'No se puede rechazar el plan',
          'Debe revisar todas las acciones de mejora antes de rechazar el plan.'
        );
        return;
      }
      if (!this.algunaRechazada) {
        this.alertService.showAlert(
          'No se puede rechazar el plan',
          'Para rechazar el plan, al menos una acción de mejora debe estar rechazada.'
        );
        return;
      }
    }

    const data: DatosModalRechazoPlan = {
      planMejoramientoId: this.planMejoramientoId,
      auditoriaId:        this.auditoriaId,
      usuarioId:          this.usuarioId,
      role:               this.role,
      expediente:         this.expediente,
      dependencias:       this.dependenciasAuditadas,
      accionesRechazadas: this.accionesRechazadas,
    };

    const dialogRef = this.dialog.open(ModalRechazoPlanComponent, { width: '700px', data });

    dialogRef.afterClosed().subscribe((rechazado: boolean) => {
      if (rechazado) {
        this.regresar();
      }
    });
  }

  /** Vuelve a la vista desde la que se abrió el plan; si se entró directo por URL, a la bandeja de planes. */
  regresar(): void {
    if (history.state?.navigationId > 1) {
      this.location.back();
    } else {
      this.router.navigate(['/plan-mejoramiento/formulacion-planes']);
    }
  }
}
