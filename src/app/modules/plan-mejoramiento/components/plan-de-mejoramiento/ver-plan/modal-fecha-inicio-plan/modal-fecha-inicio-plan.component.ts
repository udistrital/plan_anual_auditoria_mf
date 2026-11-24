import { Component, Inject } from '@angular/core';
import { FormControl, Validators } from '@angular/forms';
import { MAT_DIALOG_DATA, MatDialogRef } from '@angular/material/dialog';
import { esDiaHabil } from 'src/app/shared/utils/dias-habiles.util';

export interface DatosModalFechaInicioPlan {
  expediente?: string;
  /** Fecha de inicio vigente del plan (ISO) */
  fechaActual: string | null;
}

/**
 * La Jefatura de Control Interno elige la nueva fecha de inicio del plan (#959). Solo se admiten días hábiles;
 * el MID valida además el rol y que las fechas límite de las acciones sigan dentro de los 12 meses.
 */
@Component({
  selector: 'app-modal-fecha-inicio-plan',
  templateUrl: './modal-fecha-inicio-plan.component.html',
  styleUrls: ['./modal-fecha-inicio-plan.component.css'],
  standalone: false,
})
export class ModalFechaInicioPlanComponent {
  readonly fecha = new FormControl<Date | null>(null, Validators.required);

  /** Solo días hábiles (no fines de semana ni festivos de Colombia) */
  readonly soloHabiles = (dia: Date | null): boolean => !!dia && esDiaHabil(dia);

  constructor(
    @Inject(MAT_DIALOG_DATA) public data: DatosModalFechaInicioPlan,
    private readonly dialogRef: MatDialogRef<ModalFechaInicioPlanComponent, Date | null>,
  ) {
    const actual = data.fechaActual ? new Date(data.fechaActual) : null;
    this.fecha.setValue(actual && !isNaN(actual.getTime()) ? actual : null);
  }

  get cambio(): boolean {
    const nueva = this.fecha.value;
    const actual = this.data.fechaActual ? new Date(this.data.fechaActual) : null;
    return !!nueva && (!actual || nueva.toDateString() !== actual.toDateString());
  }

  guardar(): void {
    if (this.fecha.invalid || !this.cambio) return;
    this.dialogRef.close(this.fecha.value);
  }
}
