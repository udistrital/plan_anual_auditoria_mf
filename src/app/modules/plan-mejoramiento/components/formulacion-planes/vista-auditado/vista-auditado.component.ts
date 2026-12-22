import { Component, OnInit } from "@angular/core";
import { environment } from "src/environments/environment";
import type {
  AuditoriaFormulacionPlan,
  ResumenFormulacionPlanes,
} from "src/app/shared/data/models/plan-mejoramiento/plan-mejoramiento.models";
import { DatosFilaVista } from "../compartido/formulacion.utilidades";
import { VistaFormulacionBase } from "../compartido/vista-formulacion.base";
import {
  GrupoEstadoPlan,
  accionesHabilitadas,
  claseChipPorGrupo,
  columnasFormulacion,
  estadosDeGrupo,
  flujoPlan,
  grupoDeEstado,
  indicadoresFormulacion,
  opcionesEstadoPlan,
  textosAuditado,
} from "./vista-auditado.utilidades";

export type FilaFormulacion = AuditoriaFormulacionPlan & DatosFilaVista;

@Component({
  selector: "app-formulacion-vista-auditado",
  templateUrl: "../compartido/vista-formulacion.html",
  styleUrls: ["../compartido/formulacion-planes.css"],
  standalone: false,
})
export class VistaAuditadoComponent
  extends VistaFormulacionBase<AuditoriaFormulacionPlan, ResumenFormulacionPlanes, Exclude<GrupoEstadoPlan, "TODOS">>
  implements OnInit
{
  readonly textos = textosAuditado;
  readonly flujo = flujoPlan;
  readonly indicadores = indicadoresFormulacion;
  readonly opcionesEstadoPlan = opcionesEstadoPlan;
  readonly columnas = columnasFormulacion;
  readonly columnasIds = columnasFormulacion.map((c) => c.columnDef);
  protected readonly accionesHabilitadas = accionesHabilitadas;

  private cargoId = 0;

  override async ngOnInit(): Promise<void> {
    // El Ejecutor no ve remitidos de otros planes (#987, decisión 11)
    this.mostrarChipRemitidos = this.rol !== environment.ROL.EJECUTOR;
    this.cargoId = this.rol === environment.ROL.JEFE_DEPENDENCIA
      ? environment.CARGO.JEFE_DEPENDENCIA_ID
      : environment.CARGO.ASISTENTE_DEPENDENCIA_ID;
    await super.ngOnInit();
  }

  /**
   * Ruta del MID. El Ejecutor usa su propia ruta
   * `formulacion/ejecutor/:usuarioId`, que resuelve las dependencias desde
   * ejecutor_dependencia; el auditado usa la ruta por persona y cargo.
   */
  protected get rutaBase(): string {
    if (this.rol === environment.ROL.EJECUTOR) {
      return `plan-mejoramiento/formulacion/ejecutor/${this.personaId}`;
    }
    return `plan-mejoramiento/formulacion/auditado/${this.personaId}/${this.cargoId}`;
  }
   
  /** El MID expone el resumen como `ejecutor/resumen/:usuarioId` y `auditado/resumen/:persona_id/:cargo_id`. */

  protected override get rutaResumen(): string {
    return this.rol === environment.ROL.EJECUTOR
      ? `plan-mejoramiento/formulacion/ejecutor/resumen/${this.personaId}`
      : `plan-mejoramiento/formulacion/auditado/resumen/${this.personaId}/${this.cargoId}`;
  }

  protected estadosDeGrupo(grupo: GrupoEstadoPlan): number[] {
    return estadosDeGrupo(grupo);
  }

  protected claseEstado(estadoId: number): string {
    return claseChipPorGrupo[grupoDeEstado(estadoId)];
  }

  protected mapearFila(auditoria: AuditoriaFormulacionPlan): FilaFormulacion {
    return { ...auditoria, ...this.datosVista(auditoria) };
  }

  realizarAccion(fila: FilaFormulacion, accion: string): void {
    const acciones: Record<string, () => void> = {
      "Registrar Plan":           () => this.router.navigate([`/plan-mejoramiento/registrar-plan/${fila.auditoria_id}`]),
      "Ver Plan":                 () => this.router.navigate([`/plan-mejoramiento/ver-plan/${fila.auditoria_id}`]),
      "Ver Documentos Auditoría": () => this.verDocumentosAuditoria(fila),
      "Ver Observaciones":        () => this.verObservaciones(fila),
    };
    acciones[accion]?.();
  }
}
