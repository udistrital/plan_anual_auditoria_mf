import { Component, EventEmitter, Input, OnChanges, OnDestroy, Output, SimpleChanges } from "@angular/core";
import { MatDialog } from "@angular/material/dialog";
import { firstValueFrom, Subscription, timer } from "rxjs";
import Swal from "sweetalert2";
import { environment } from "src/environments/environment";
import { AlertService } from "src/app/shared/services/alert.service";
import { NotificacionesPlanMejoramientoService } from "src/app/shared/services/notificaciones-plan-mejoramiento.service";
import { ModalVerDocumentoComponent } from "src/app/shared/elements/components/dialogs/modal-ver-documento/modal-ver-documento.component";
import {
  DependenciaFirmaPlan,
  FirmaPlanMejoramientoService,
  ResumenFirmaPlan,
} from "../../../services/firma-plan-mejoramiento.service";

const ESTADO = environment.AUDITORIA_ESTADO.PLAN_MEJORAMIENTO;
const ESTADOS_FORMULACION = [ESTADO.CREANDO_PLAN_MEJORAMIENTO, ESTADO.RECHAZADO_PLAN_MEJORAMIENTO];
const ROLES_CONFIRMAN = [environment.ROL.JEFE_DEPENDENCIA, environment.ROL.ASISTENTE_DEPENDENCIA, environment.ROL.EJECUTOR];
/** Cada cuánto se actualiza el panel mientras hay firmas o un turno en curso */
const INTERVALO_ACTUALIZACION_MS = 20_000;
const LONGITUD_MAXIMA_OBSERVACION = 1000;

/**
 * Confirmación por dependencia y firma electrónica del Plan de Mejoramiento (#979).
 *
 * Muestra qué dependencias confirman y firman, quién lo hizo y quién tiene el turno. Cada dependencia que
 * lidera acciones marca su check; con el último se genera el PDF y firman sus jefes, uno a la vez. Con la
 * última firma el plan pasa al auditor. Los botones son una ayuda: el MID valida rol, dependencia y estado.
 */
@Component({
  selector: "app-panel-firma-plan",
  templateUrl: "./panel-firma-plan.component.html",
  styleUrls: ["../vista-plan.css", "./panel-firma-plan.component.css"],
  standalone: false,
})
export class PanelFirmaPlanComponent implements OnChanges, OnDestroy {
  @Input({ required: true }) planMejoramientoId!: string;
  @Input() auditoriaId: string | null = null;
  @Input() rol: string | null = null;
  @Input() usuarioId = 0;
  /** Solo consulta (vista del auditor o de quien no formula) */
  @Input() soloConsulta = false;
  /** Motivo que impide confirmar o enviar mientras haya hallazgos remitidos sin formulación terminada (#987) */
  @Input() bloqueoRemitidos: string | null = null;
  /** Reconsulta los remitidos y devuelve el motivo de bloqueo vigente; si falla, no se confirma ni se envía (#987) */
  @Input() verificarRemitidos: (() => Promise<string | null>) | null = null;
  /** El plan cambió de estado: el contenedor debe recargarse */
  @Output() estadoCambiado = new EventEmitter<number>();

  resumen: ResumenFirmaPlan | null = null;
  cargando = false;
  procesando = false;
  /** Dependencias del usuario según su rol */
  private misDependencias = new Set<number>();
  private actualizacion?: Subscription;
  private consulta?: Subscription;

  constructor(
    private readonly firmaPlan: FirmaPlanMejoramientoService,
    private readonly alertService: AlertService,
    private readonly dialog: MatDialog,
    private readonly notificacionesPlan: NotificacionesPlanMejoramientoService,
  ) {}

  async ngOnChanges(cambios: SimpleChanges): Promise<void> {
    if (cambios["usuarioId"] || cambios["rol"]) {
      this.misDependencias = new Set(
        this.usuarioId ? await this.firmaPlan.dependenciasDelUsuario(this.usuarioId, this.rol) : [],
      );
    }
    if (cambios["planMejoramientoId"] || cambios["usuarioId"] || cambios["rol"]) this.cargar();
  }

  ngOnDestroy(): void {
    this.actualizacion?.unsubscribe();
    this.consulta?.unsubscribe();
  }

  // ─── Estado ──────────────────────────────────────────────────────────────────

  get enFormulacion(): boolean {
    return !!this.resumen && ESTADOS_FORMULACION.includes(this.resumen.estado_id);
  }

  /** Auditoría externa: confirmación sin documento; con la última, el plan pasa al auditor (#955) */
  get esExterna(): boolean {
    return this.resumen?.tipo === "externa";
  }

  get enFirma(): boolean {
    return this.resumen?.estado_id === ESTADO.FIRMA_DEPENDENCIAS_PLAN_MEJORAMIENTO;
  }

  /** Dependencias que confirman y firman: las que lideran acciones o firman el documento vigente */
  get participantes(): DependenciaFirmaPlan[] {
    return (this.resumen?.dependencias ?? []).filter((d) => d.requerida || d.firmante);
  }

  /** Auditadas que no confirman ni firman porque no lideran acciones */
  get sinParticipacion(): DependenciaFirmaPlan[] {
    return (this.resumen?.dependencias ?? []).filter((d) => !d.requerida && !d.firmante);
  }

  get confirmadas(): number {
    return this.participantes.filter((d) => d.confirmacion).length;
  }

  get firmadas(): number {
    return this.participantes.filter((d) => d.firma).length;
  }

  /** En formulación cuenta confirmaciones; desde la firma, firmas */
  get textoProgreso(): string {
    const total = this.participantes.length;
    return this.enFormulacion ? `${this.confirmadas} de ${total} confirmadas` : `${this.firmadas} de ${total} firmas`;
  }

  get progresoCompleto(): boolean {
    const total = this.participantes.length;
    return total > 0 && (this.enFormulacion ? this.confirmadas : this.firmadas) === total;
  }

  get textoTurno(): string | null {
    const turno = this.resumen?.turno;
    if (!turno) return null;
    const hasta = new Date(turno.fecha_expiracion).toLocaleTimeString("es-CO", { hour: "2-digit", minute: "2-digit" });
    if (turno.operacion === "ENVIAR") return `Se está enviando el plan al auditor (a más tardar ${hasta}).`;
    return turno.operacion === "GENERAR"
      ? `Se está generando el documento del plan (a más tardar ${hasta}).`
      : `Está firmando ${turno.dependencia_nombre}. El turno se libera al terminar, a más tardar ${hasta}.`;
  }

  esMia(dependencia: DependenciaFirmaPlan): boolean {
    return this.misDependencias.has(dependencia.dependencia_id);
  }

  puedeConfirmar(dependencia: DependenciaFirmaPlan): boolean {
    return (
      !this.soloConsulta &&
      this.enFormulacion &&
      dependencia.requerida &&
      this.esMia(dependencia) &&
      ROLES_CONFIRMAN.includes(this.rol ?? "") &&
      !this.resumen?.turno
    );
  }

  puedeFirmar(dependencia: DependenciaFirmaPlan): boolean {
    return (
      !this.soloConsulta &&
      this.enFirma &&
      dependencia.firmante &&
      !dependencia.firma &&
      this.esMia(dependencia) &&
      this.rol === environment.ROL.JEFE_DEPENDENCIA
    );
  }

  /** Dependencia firmante del jefe, para reabrir */
  get dependenciaParaReabrir(): DependenciaFirmaPlan | undefined {
    if (this.soloConsulta || !this.enFirma || this.rol !== environment.ROL.JEFE_DEPENDENCIA) return undefined;
    return this.participantes.find((d) => d.firmante && this.esMia(d));
  }

  /** Todas confirmaron pero el documento no se generó (falló o falta algo): se puede reintentar */
  get puedeGenerar(): boolean {
    return (
      !this.soloConsulta &&
      this.enFormulacion &&
      this.participantes.length > 0 &&
      this.confirmadas === this.participantes.length &&
      !this.resumen?.turno &&
      ROLES_CONFIRMAN.includes(this.rol ?? "")
    );
  }

  // ─── Acciones ────────────────────────────────────────────────────────────────

  cargar(): void {
    if (!this.planMejoramientoId) return;
    this.cargando = !this.resumen;
    this.consulta?.unsubscribe();
    this.consulta = this.firmaPlan.resumen(this.planMejoramientoId).subscribe({
      next: (resumen) => {
        const estadoAnterior = this.resumen?.estado_id;
        this.resumen = resumen;
        this.cargando = false;
        this.programarActualizacion();
        // Otra dependencia firmó de última o reabrió: el contenedor se actualiza
        if (estadoAnterior !== undefined && estadoAnterior !== resumen.estado_id) {
          this.estadoCambiado.emit(resumen.estado_id);
        }
      },
      error: () => {
        this.cargando = false;
      },
    });
  }

  async confirmar(dependencia: DependenciaFirmaPlan): Promise<void> {
    if (await this.avisarBloqueoRemitidos()) return;
    const conf = await this.alertService.showConfirmAlert(
      `¿Confirma las acciones de ${dependencia.nombre}? Si después se edita alguna de sus acciones, deberá confirmar de nuevo.`,
    );
    if (!conf.value) return;

    await this.ejecutar(async () => {
      const res = await firstValueFrom(
        this.firmaPlan.confirmar(this.planMejoramientoId, dependencia.dependencia_id, this.usuarioId, this.rol),
      );
      if (res?.enviado_auditor) {
        this.notificarEnvio();
        await this.alertService.showSuccessAlert(
          "Todas las dependencias confirmaron. El plan fue enviado al auditor para revisión.",
          "Plan enviado",
        );
      } else if (res?.documento_generado) {
        await this.alertService.showSuccessAlert(
          "Todas las dependencias confirmaron. Se generó el documento y puede iniciar la firma de los jefes.",
          "Documento generado",
        );
      } else if (res?.motivo) {
        const accion = this.esExterna ? "enviar el plan al auditor" : "generar el documento";
        this.alertService.showAlert("Confirmación registrada", `Aún no se puede ${accion}: ${res.motivo}`);
      } else {
        this.alertService.showSuccessAlert(`Se registró la confirmación de ${dependencia.nombre}.`, "Confirmado");
      }
    }, "No se pudo registrar la confirmación.");
  }

  /** #987: con remitidos pendientes no se confirma ni se envía; se reconsultan antes y, si la consulta falla, tampoco */
  private async avisarBloqueoRemitidos(): Promise<boolean> {
    let motivo = this.bloqueoRemitidos;
    if (this.verificarRemitidos) {
      try {
        motivo = await this.verificarRemitidos();
      } catch {
        this.alertService.showErrorAlert("No se pudo verificar el estado de los hallazgos remitidos. Intente nuevamente.");
        return true;
      }
    }
    if (!motivo) return false;
    this.alertService.showAlert("Hallazgos remitidos sin formulación terminada", motivo);
    return true;
  }

  async retirarConfirmacion(dependencia: DependenciaFirmaPlan): Promise<void> {
    const conf = await this.alertService.showConfirmAlert(`¿Quitar la confirmación de ${dependencia.nombre}?`);
    if (!conf.value) return;
    await this.ejecutar(
      () =>
        firstValueFrom(
          this.firmaPlan.retirarConfirmacion(this.planMejoramientoId, dependencia.dependencia_id, this.usuarioId, this.rol),
        ),
      "No se pudo quitar la confirmación.",
    );
  }

  /** Reintento cuando todas confirmaron: genera el documento (internas) o envía al auditor (externas) */
  async generarDocumento(): Promise<void> {
    if (await this.avisarBloqueoRemitidos()) return;
    if (this.esExterna) {
      await this.ejecutar(async () => {
        await firstValueFrom(this.firmaPlan.enviarAlAuditor(this.planMejoramientoId, this.usuarioId, this.rol));
        this.notificarEnvio();
        await this.alertService.showSuccessAlert("El plan fue enviado al auditor para revisión.", "Plan enviado");
      }, "No se pudo enviar el plan al auditor.");
      return;
    }
    await this.ejecutar(async () => {
      await firstValueFrom(this.firmaPlan.generarDocumento(this.planMejoramientoId, this.usuarioId, this.rol));
      await this.alertService.showSuccessAlert("Se generó el documento para la firma de los jefes.", "Documento generado");
    }, "No se pudo generar el documento del plan.");
  }

  async firmar(dependencia: DependenciaFirmaPlan): Promise<void> {
    const conf = await this.alertService.showConfirmAlert(
      `Se aplicará su firma electrónica al plan de mejoramiento como jefe de ${dependencia.nombre}. ¿Desea continuar?`,
    );
    if (!conf.value) return;

    await this.ejecutar(async () => {
      const resultado = await this.firmaPlan.firmar(
        this.planMejoramientoId,
        dependencia.dependencia_id,
        dependencia.nombre,
        this.usuarioId,
        this.resumen?.documento?.fecha_generacion ?? null,
      );
      if (resultado.enviado_auditor) {
        this.notificarEnvio();
        await this.alertService.showSuccessAlert(
          "Todas las dependencias firmaron. El plan fue enviado al auditor para revisión.",
          "Plan firmado",
        );
      } else {
        this.alertService.showSuccessAlert(
          `Su firma quedó registrada. Faltan ${resultado.firmas_pendientes} firma(s).`,
          "Firma registrada",
        );
      }
    }, "No se pudo firmar el plan.");
  }

  /** NOT-006: aviso a los auditores del plan (inactivo con NOTIFICACIONES_HABILITADAS en false) */
  private notificarEnvio(): void {
    if (!this.auditoriaId) return;
    void this.notificacionesPlan.notificar({
      evento: "envio_plan_revision",
      planId: this.planMejoramientoId,
      auditoriaId: this.auditoriaId,
      rol: this.rol,
    });
  }

  async reabrir(): Promise<void> {
    const dependencia = this.dependenciaParaReabrir;
    if (!dependencia) return;
    const { value: observacion } = await Swal.fire({
      heightAuto: false,
      title: "Reabrir el plan",
      text: `Indique qué debe ajustar ${dependencia.nombre}. Las demás dependencias conservan su confirmación, pero todas deberán firmar el documento nuevo.`,
      input: "textarea",
      inputAttributes: { maxlength: String(LONGITUD_MAXIMA_OBSERVACION) },
      inputPlaceholder: "Observación",
      showCancelButton: true,
      cancelButtonText: "Cancelar",
      confirmButtonText: "Reabrir",
      customClass: { confirmButton: "alertaConfirmarBoton", cancelButton: "alertaCancelarBoton" },
      inputValidator: (valor) => (valor?.trim() ? null : "La observación es obligatoria"),
    });
    if (!observacion) return;

    await this.ejecutar(async () => {
      await firstValueFrom(
        this.firmaPlan.reabrir(this.planMejoramientoId, dependencia.dependencia_id, this.usuarioId, observacion.trim()),
      );
      await this.alertService.showSuccessAlert(
        "El plan quedó en formulación. Ajuste sus acciones y vuelva a confirmar.",
        "Plan reabierto",
      );
    }, "No se pudo reabrir el plan.");
  }

  async verDocumento(): Promise<void> {
    const documento = this.resumen?.documento;
    if (!documento) return;
    const base64 = await this.firmaPlan.obtenerDocumento(documento.nuxeo_enlace);
    if (!base64) {
      this.alertService.showErrorAlert("No se pudo obtener el documento del plan.");
      return;
    }
    this.dialog.open(ModalVerDocumentoComponent, { width: "1000px", data: base64, autoFocus: false });
  }

  /**
   * Ejecuta una acción mostrando el motivo si falla, y recarga el panel al terminar. Si la acción cambió el
   * estado del plan, la recarga lo detecta y avisa al contenedor (estadoCambiado).
   */
  private async ejecutar(accion: () => Promise<unknown>, mensajeError: string): Promise<void> {
    if (this.procesando) return;
    this.procesando = true;
    try {
      await accion();
    } catch (error) {
      this.alertService.showErrorAlert(this.firmaPlan.mensajeError(error, mensajeError));
    } finally {
      this.procesando = false;
      this.cargar();
    }
  }

  /** Mientras hay firmas o un turno en curso, el panel se actualiza solo */
  private programarActualizacion(): void {
    this.actualizacion?.unsubscribe();
    if (!this.enFirma && !this.resumen?.turno) return;
    this.actualizacion = timer(INTERVALO_ACTUALIZACION_MS).subscribe(() => this.cargar());
  }
}
