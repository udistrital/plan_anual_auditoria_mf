import { Component, Inject } from '@angular/core';
import { FormControl, Validators } from '@angular/forms';
import { MAT_DIALOG_DATA, MatDialogRef } from '@angular/material/dialog';
import { AlertService } from 'src/app/shared/services/alert.service';
import { esDiaHabil } from 'src/app/shared/utils/dias-habiles.util';

export interface DatosModalFechaInicioPlan {
  expediente?: string;
  /** Fecha de inicio vigente del plan (ISO) */
  fechaActual: string | null;
}

/**
 * La Jefatura de Control Interno elige la nueva fecha de inicio del plan (#959). Mismo diseño que el modal de
 * ampliar el plazo de revisión del auditado (tarjeta con la fecha actual y selector de fecha). Solo se admiten
 * días hábiles; el MID valida además el rol y que las fechas límite de las acciones sigan dentro de los 12 meses.
 */
@Component({
  selector: 'app-modal-fecha-inicio-plan',
  templateUrl: './modal-fecha-inicio-plan.component.html',
  styleUrls: ['./modal-fecha-inicio-plan.component.css'],
  standalone: false,
})
export class ModalFechaInicioPlanComponent {
  readonly fecha = new FormControl<Date | null>(null, Validators.required);
  readonly fechaActualTexto: string;

  /** Solo días hábiles (no fines de semana ni festivos de Colombia) */
  readonly soloHabiles = (dia: Date | null): boolean => !!dia && esDiaHabil(dia);

  private readonly actual: Date | null;

  constructor(
    @Inject(MAT_DIALOG_DATA) public data: DatosModalFechaInicioPlan,
    private readonly dialogRef: MatDialogRef<ModalFechaInicioPlanComponent, Date | null>,
    private readonly alertService: AlertService,
  ) {
    const fecha = data.fechaActual ? new Date(data.fechaActual) : null;
    this.actual = fecha && !isNaN(fecha.getTime()) ? fecha : null;
    this.fechaActualTexto = this.actual
      ? this.actual.toLocaleDateString('es-CO', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })
      : 'Sin fecha de inicio';
  }

  get cambio(): boolean {
    const nueva = this.fecha.value;
    return !!nueva && (!this.actual || nueva.toDateString() !== this.actual.toDateString());
  }

  confirmar(): void {
    if (this.fecha.invalid) {
      this.alertService.showErrorAlert('Debe seleccionar una nueva fecha de inicio.');
      return;
    }
    if (!this.cambio) return;

    this.alertService
      .showConfirmAlert('¿Está seguro(a) de modificar la fecha de inicio del plan de mejoramiento?')
      .then((confirmado) => {
        if (confirmado.value) this.dialogRef.close(this.fecha.value);
      });
  }
}
