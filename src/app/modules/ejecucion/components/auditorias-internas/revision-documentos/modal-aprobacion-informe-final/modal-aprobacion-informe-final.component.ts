import { Component, Inject } from "@angular/core";
import { AbstractControl, FormGroup, FormBuilder, ValidationErrors, Validators } from "@angular/forms";
import { MAT_DIALOG_DATA, MatDialogRef } from "@angular/material/dialog";
import {
  fechaCalendarioLocal,
  fechaMinimaEmisionFinal,
} from "../../editar-informe/editar-informe.utilidades";

/**
 * Modal del Jefe OCI para aprobar el informe final.
 * Permite ver y definir la fecha de emisión final antes de aprobar.
 *
 * Al confirmar, el modal se cierra devolviendo la fecha seleccionada (ISO). La aprobación,
 * firma y cambios de estado los ejecuta el padre.
 */
@Component({
  selector: "app-modal-aprobacion-informe-final",
  templateUrl: "./modal-aprobacion-informe-final.component.html",
  standalone: false,
})
export class ModalAprobacionInformeFinalComponent {
  formAprobacion!: FormGroup;

  titulo = "Aprobación del Informe Final";
  descripcion =
    "Al aprobar, el Informe Final será firmado electrónicamente. Verifique la fecha de emisión final para continuar.";
  botonConfirmar = "Aprobar Informe Final";
  fechaMinima: Date | null = null;

  constructor(
    @Inject(MAT_DIALOG_DATA) public infoModal: any,
    public readonly dialogRef: MatDialogRef<ModalAprobacionInformeFinalComponent>,
    private readonly fb: FormBuilder,
  ) {}

  ngOnInit(): void {
    this.fechaMinima = fechaMinimaEmisionFinal(
      this.infoModal?.fechaEmisionPreliminar,
    );
    const fechaInicial = fechaCalendarioLocal(this.infoModal?.fechaEmisionFinal);
    this.formAprobacion = this.fb.group({
      fecha_emision_final: [
        fechaInicial,
        [Validators.required, (control: AbstractControl) => this.validarFecha(control)],
      ],
    });
  }

  confirmar(): void {
    const control = this.formAprobacion.get("fecha_emision_final");
    control?.markAsTouched();
    const fecha = control?.value;
    if (this.formAprobacion.invalid || !(fecha instanceof Date) || !Number.isFinite(fecha.getTime())) {
      return;
    }
    this.dialogRef.close({ fecha_emision_final: fecha.toISOString() });
  }

  cancelar(): void {
    this.dialogRef.close();
  }

  private validarFecha(control: AbstractControl): ValidationErrors | null {
    const fecha = control.value;
    if (fecha == null) return null;
    const fechaCalendario = fechaCalendarioLocal(fecha);
    if (!this.fechaMinima) return { fechaEmisionPreliminarRequerida: true };
    if (!fechaCalendario || fechaCalendario < this.fechaMinima) {
      return { fechaEmisionFinalInvalida: true };
    }
    return null;
  }
}
