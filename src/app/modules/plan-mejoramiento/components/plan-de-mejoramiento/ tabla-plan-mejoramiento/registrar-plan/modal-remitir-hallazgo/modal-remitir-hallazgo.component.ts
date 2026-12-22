import { Component, Inject, OnInit } from '@angular/core';
import { FormBuilder, FormGroup, Validators } from '@angular/forms';
import { MAT_DIALOG_DATA, MatDialogRef } from '@angular/material/dialog';
import { OikosService } from 'src/app/core/services/oikos.service';
import { AlertService } from 'src/app/shared/services/alert.service';
import { PlanAnualAuditoriaMid } from 'src/app/core/services/plan-anual-auditoria-mid.service';
import { RolService } from 'src/app/core/services/rol.service';
import { UserService } from 'src/app/core/services/user.service';
import { NotificacionesPlanMejoramientoService } from 'src/app/shared/services/notificaciones-plan-mejoramiento.service';
import { HallazgoTabla } from '../tabla-hallazgos/tabla-hallazgos.component';
import { environment } from 'src/environments/environment';

/** Igual al límite del MID (`POST hallazgo-remision`) */
const LONGITUD_MAXIMA_OBSERVACION = 1000;

export interface DatosModalRemitirHallazgo {
  hallazgo: HallazgoTabla;
  auditoria: any;
  /** Plan del hallazgo: la notificación de la remisión lo usa como referencia. */
  planId?: string;
}

export type ResultadoModalRemitirHallazgo = true;

export interface Dependencia {
  id: number;
  nombre: string;
}

@Component({
  selector: 'app-modal-remitir-hallazgo',
  templateUrl: './modal-remitir-hallazgo.component.html',
  styleUrls: ['./modal-remitir-hallazgo.component.css'],
  standalone: false,
})
export class ModalRemitirHallazgoComponent implements OnInit {
  form!: FormGroup;
  dependencias: Dependencia[] = [];
  cargandoDependencias = false;
  /** Evita el doble envío mientras el MID responde (#987) */
  enviando = false;
  readonly longitudMaximaObservacion = LONGITUD_MAXIMA_OBSERVACION;

  /** Dependencias a cargo del hallazgo: las de la remisión vigente o, si no se ha remitido, las de la auditoría */
  get responsablesActuales(): number[] {
    const remitido = this.data.hallazgo.dependenciaResponsableIds ?? [];
    if (remitido.length) return remitido;
    const ids = this.data.auditoria?.dependencia_id;
    return (Array.isArray(ids) ? ids : ids != null ? [ids] : []).map(Number);
  }

  get dependenciaActual(): string {
    const remitido = this.data.hallazgo.dependenciaResponsableIds ?? [];
    if (remitido.length) {
      const nombres = remitido.map(id => this.nombresPorId.get(id)).filter(Boolean);
      return nombres.length ? nombres.join(', ') : 'Dependencia remitida';
    }
    const nombre = this.data.auditoria?.dependencia_nombre;
    return (Array.isArray(nombre) ? nombre.join(', ') : nombre) || 'Sin dependencia';
  }

  /** El MID no remite hallazgos con acciones (409): hay que eliminarlas antes */
  get tieneAcciones(): boolean {
    return (this.data.hallazgo.acciones ?? []).length > 0;
  }

  private nombresPorId = new Map<number, string>();

  constructor(
    @Inject(MAT_DIALOG_DATA) public data: DatosModalRemitirHallazgo,
    private readonly dialogRef: MatDialogRef<ModalRemitirHallazgoComponent>,
    private readonly fb: FormBuilder,
    private readonly alertService: AlertService,
    private readonly oikosService: OikosService,
    private readonly planAuditoriaMid: PlanAnualAuditoriaMid,
    private readonly rolService: RolService,
    private readonly userService: UserService,
    private readonly notificacionesPlan: NotificacionesPlanMejoramientoService,
  ) {}

  ngOnInit(): void {
    this.form = this.fb.group({
      dependenciaDestino: [null, Validators.required],
      observacion: ['', [Validators.required, Validators.maxLength(LONGITUD_MAXIMA_OBSERVACION)]],
    });
    this.cargarDependencias();
  }

  private cargarDependencias(): void {
    this.cargandoDependencias = true;
    this.oikosService.get('dependencia?limit=0&query=Activo:true').subscribe({
      next: (res: any) => {
        const lista: any[] = Array.isArray(res) ? res : (res.Data ?? []);
        const todas: Dependencia[] = lista.map((d: any) => ({
          id: Number(d.Id ?? d.id),
          nombre: d.Nombre ?? d.nombre,
        }));
        this.nombresPorId = new Map(todas.map(d => [d.id, d.nombre]));
        // El destino no puede ser una dependencia que ya es responsable del hallazgo
        const responsables = new Set(this.responsablesActuales);
        this.dependencias = todas.filter(d => !responsables.has(d.id));
        this.cargandoDependencias = false;
      },
      error: () => { this.cargandoDependencias = false; },
    });
  }

  remitir(): void {
    if (this.enviando || this.tieneAcciones) return;
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }

    this.alertService.showConfirmAlert(
      '¿Está seguro(a) de remitir este hallazgo? Esta acción no se puede deshacer.'
    ).then(async conf => {
      if (!conf.value || this.enviando) return;
      this.enviando = true;

      const { dependenciaDestino, observacion } = this.form.value;
      const usuarioId = await this.userService.getPersonaId();
      // Solo remiten el jefe o el asistente de la dependencia (#987); el MID deriva el cargo del rol
      const usuarioRol = this.rolService.getRolPrioritario([
        environment.ROL.JEFE_DEPENDENCIA,
        environment.ROL.ASISTENTE_DEPENDENCIA,
      ]);

      // El MID registra la remisión con la dependencia de origen real y deja al destino como responsable
      const body = {
        hallazgo_id: this.data.hallazgo.hallazgoId,
        dependencia_destino_id: [dependenciaDestino.id],
        observacion: String(observacion ?? '').trim(),
        usuario_id: usuarioId,
        usuario_rol: usuarioRol,
      };

      this.planAuditoriaMid.post('hallazgo-remision', body).subscribe({
        next: () => {
          // NOT-004: aviso a los jefes y asistentes de la dependencia destino (inactivo con NOTIFICACIONES_HABILITADAS en false)
          if (this.data.planId) {
            void this.notificacionesPlan.notificar({
              evento: 'hallazgo_remitido',
              planId: this.data.planId,
              rol: usuarioRol,
              dependenciaIds: [dependenciaDestino.id],
              findingNumber: this.data.hallazgo.indice,
            });
          }
          this.alertService.showSuccessAlert(
            `Hallazgo remitido exitosamente a ${dependenciaDestino.nombre}`
          );
          this.dialogRef.close(true);
        },
        error: (err) => {
          this.enviando = false;
          console.error('Error al remitir hallazgo:', err);
          // 400, 403 y 409 traen el motivo del MID (destino ya responsable, sin permiso, acciones, plan no editable)
          const detalle = err?.error?.message;
          const motivo = [400, 403, 409].includes(err?.status) && detalle
            ? (Array.isArray(detalle) ? detalle.join(' ') : String(detalle))
            : null;
          this.alertService.showErrorAlert(motivo ?? 'Error al remitir el hallazgo. Intente nuevamente.');
        },
      });
    });
  }
}
