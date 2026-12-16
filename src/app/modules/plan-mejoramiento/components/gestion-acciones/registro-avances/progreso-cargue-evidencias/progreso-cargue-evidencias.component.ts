import { Component, Inject } from '@angular/core';
import { MAT_DIALOG_DATA, MatDialogRef } from '@angular/material/dialog';
import { EstadoCargue, ItemCargue, resumenCargue, textoResumenCargue } from '../cargue-evidencias';

export interface DatosProgresoCargue {
  estado: EstadoCargue;
  /** Vuelve a subir los fallidos (el que abrió el modal sabe cómo). */
  reintentar: () => void;
}

/**
 * Modal bloqueante del cargue de evidencias (#980): muestra el estado de cada archivo mientras se suben de a uno. No se
 * puede cerrar mientras hay una carga en curso; al terminar muestra el resumen y permite reintentar los fallidos.
 */
@Component({
  selector: 'app-progreso-cargue-evidencias',
  templateUrl: './progreso-cargue-evidencias.component.html',
  styleUrl: './progreso-cargue-evidencias.component.css',
  standalone: false,
})
export class ProgresoCargueEvidenciasComponent {
  constructor(
    @Inject(MAT_DIALOG_DATA) readonly datos: DatosProgresoCargue,
    private readonly dialogRef: MatDialogRef<ProgresoCargueEvidenciasComponent>,
  ) {}

  get items(): ItemCargue[] {
    return this.datos.estado.items;
  }

  get enCurso(): boolean {
    return this.datos.estado.enCurso;
  }

  get resumen() {
    return resumenCargue(this.datos.estado);
  }

  get textoResumen(): string {
    return textoResumenCargue(this.datos.estado);
  }

  get hayFallidos(): boolean {
    return this.resumen.fallidos > 0;
  }

  /** Porcentaje de archivos ya resueltos (guardados o fallidos), para la barra. */
  get avance(): number {
    const { total, pendientes } = this.resumen;
    const enProceso = this.items.filter((i) => i.estado === 'subiendo').length;
    return total ? Math.round(((total - pendientes - enProceso) / total) * 100) : 0;
  }

  textoEstado(item: ItemCargue): string {
    switch (item.estado) {
      case 'pendiente':
        return 'En espera';
      case 'subiendo':
        return 'Guardando…';
      case 'guardado':
        return item.yaExistia ? 'Ya estaba guardado' : 'Guardado';
      default:
        return item.error ?? 'No se pudo guardar';
    }
  }

  reintentar(): void {
    this.datos.reintentar();
  }

  cerrar(): void {
    if (this.enCurso) return;
    this.dialogRef.close({ guardados: this.resumen.guardados });
  }
}
