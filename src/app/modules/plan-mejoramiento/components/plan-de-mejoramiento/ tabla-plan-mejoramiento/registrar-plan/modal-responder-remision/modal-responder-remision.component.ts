import { Component, Inject, OnInit } from '@angular/core';
import { FormBuilder, FormGroup, Validators } from '@angular/forms';
import { MAT_DIALOG_DATA, MatDialog, MatDialogRef } from '@angular/material/dialog';
import { AlertService } from 'src/app/shared/services/alert.service';
import { NotificacionesPlanMejoramientoService } from 'src/app/shared/services/notificaciones-plan-mejoramiento.service';
import { HistorialRechazosData, ModalHistorialRechazosComponent } from 'src/app/shared/elements/components/dialogs/modal-historial-rechazos/modal-historial-rechazos.component';
import { EstadoRemision, RemisionHallazgosService } from '../../../../../services/remision-hallazgos.service';
import { HallazgoTabla } from '../tabla-hallazgos/tabla-hallazgos.component';

/** Igual al límite del MID (`PUT hallazgo-remision/respuesta`) */
const LONGITUD_MAXIMA_OBSERVACION = 1000;

export interface DatosModalResponderRemision {
  hallazgo: HallazgoTabla;
  auditoria: any;
  planId: string;
  /** Nombre de la dependencia destino (la de la persona): «Dependencia que rechaza» en NOT-005 */
  destinoNombre: string;
}

/** Estado con el que quedó la remisión; null o undefined si se cerró sin responder */
export type ResultadoModalResponderRemision = EstadoRemision;

/**
 * La dependencia destino revisa la remisión del hallazgo y la acepta o la rechaza (#987, decisiones 22–25).
 * Aceptar le permite formular; rechazar exige motivo, devuelve el hallazgo a quien lo remitió y le avisa (NOT-005).
 */
@Component({
  selector: 'app-modal-responder-remision',
  templateUrl: './modal-responder-remision.component.html',
  styleUrls: ['../modal-remitir-hallazgo/modal-remitir-hallazgo.component.css', './modal-responder-remision.component.css'],
  standalone: false,
})
export class ModalResponderRemisionComponent implements OnInit {
  form!: FormGroup;
  remision: any = null;
  cargando = true;
  errorCarga = false;
  /** Respuesta en curso: evita el doble envío mientras el MID responde */
  enviando = false;
  readonly longitudMaximaObservacion = LONGITUD_MAXIMA_OBSERVACION;

  constructor(
    @Inject(MAT_DIALOG_DATA) public data: DatosModalResponderRemision,
    private readonly dialogRef: MatDialogRef<ModalResponderRemisionComponent, ResultadoModalResponderRemision>,
    private readonly dialog: MatDialog,
    private readonly fb: FormBuilder,
    private readonly alertService: AlertService,
    private readonly remisionHallazgos: RemisionHallazgosService,
    private readonly notificacionesPlan: NotificacionesPlanMejoramientoService,
  ) {}

  ngOnInit(): void {
    this.form = this.fb.group({
      observacion: ['', [Validators.maxLength(LONGITUD_MAXIMA_OBSERVACION)]],
    });
    this.cargarRemision();
  }

  /** Rechazar exige un motivo con texto (el MID responde 400 si llega vacío) */
  get puedeRechazar(): boolean {
    return !this.enviando && !this.cargando && String(this.form?.value?.observacion ?? '').trim().length > 0 && this.form.valid;
  }

  get puedeAceptar(): boolean {
    return !this.enviando && !this.cargando && this.form?.valid;
  }

  cargarRemision(): void {
    this.cargando = true;
    this.errorCarga = false;
    this.remisionHallazgos.remisionVigente(this.data.hallazgo.hallazgoId).subscribe({
      next: (remision) => {
        this.remision = remision;
        this.cargando = false;
      },
      error: (error) => {
        console.error('[Remisión de hallazgos] No se pudo consultar la remisión:', error);
        this.errorCarga = true;
        this.cargando = false;
      },
    });
  }

  verHistorico(): void {
    this.dialog.open(ModalHistorialRechazosComponent, {
      width: '900px',
      data: {
        auditoriaId: this.data.hallazgo.hallazgoId,
        estadoEndpoint: 'hallazgo-remision',
        auditoriaIdReferencia: 'hallazgo_id',
        etiquetaUsuario: 'Remitido por',
        ordenarPor: 'fecha_creacion',
        titulo: 'Histórico de remisiones',
        descripcion: `Histórico de remisiones para el hallazgo ${this.data.hallazgo.indice}`,
      } as HistorialRechazosData,
    });
  }

  responder(aceptada: boolean): void {
    if (aceptada ? !this.puedeAceptar : !this.puedeRechazar) {
      this.form.markAllAsTouched();
      return;
    }
    const pregunta = aceptada
      ? `¿Aceptar la remisión del hallazgo ${this.data.hallazgo.indice}? Su dependencia quedará a cargo de formular sus acciones.`
      : `¿Rechazar la remisión del hallazgo ${this.data.hallazgo.indice}? El hallazgo volverá a la dependencia que lo remitió.`;

    this.alertService.showConfirmAlert(pregunta).then(conf => {
      if (!conf.value || this.enviando) return;
      this.enviando = true;
      const observacion = String(this.form.value.observacion ?? '');

      this.remisionHallazgos.responder(this.data.hallazgo.hallazgoId, aceptada, observacion).subscribe({
        next: (respuesta) => {
          if (!aceptada && respuesta?.notificar) {
            // NOT-005: aviso a la dependencia que remitió, con el motivo (inactivo con NOTIFICACIONES_HABILITADAS en false)
            void this.notificacionesPlan.notificar({
              evento: 'remision_rechazada',
              planId: this.data.planId,
              rol: this.remisionHallazgos.rolAuditado(),
              dependenciaIds: [Number(respuesta.dependencia_origen_id)],
              findingNumber: this.data.hallazgo.indice,
              destinationDependencyName: this.data.destinoNombre,
              observaciones: observacion.trim(),
            });
          }
          // La alerta se abre con el diálogo ya cerrado: abierta a la vez, al cerrarse el diálogo el <main> del root queda
          // con aria-hidden y la pantalla deja de ser accesible (lectores de pantalla y pruebas por rol)
          this.dialogRef.afterClosed().subscribe(() => this.alertService.showSuccessAlert(
            aceptada
              ? `Aceptó la remisión del hallazgo ${this.data.hallazgo.indice}: ya puede formular sus acciones.`
              : `Rechazó la remisión del hallazgo ${this.data.hallazgo.indice}: volvió a la dependencia que lo remitió.`,
            aceptada ? 'Remisión aceptada' : 'Remisión rechazada',
          ));
          this.dialogRef.close(aceptada ? 'aceptada' : 'rechazada');
        },
        error: (error) => {
          this.enviando = false;
          console.error('[Remisión de hallazgos] No se pudo responder la remisión:', error);
          // 400, 403 y 409 traen el motivo del MID (sin motivo, sin permiso, ya respondida, plan no editable)
          const detalle = error?.error?.message;
          const motivo = [400, 403, 409].includes(error?.status) && detalle
            ? (Array.isArray(detalle) ? detalle.join(' ') : String(detalle))
            : null;
          this.alertService.showErrorAlert(motivo ?? 'No se pudo registrar la respuesta a la remisión. Intente nuevamente.');
        },
      });
    });
  }
}
