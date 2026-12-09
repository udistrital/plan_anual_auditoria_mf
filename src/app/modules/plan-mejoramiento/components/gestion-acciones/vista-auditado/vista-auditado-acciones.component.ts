import { Component, OnInit } from "@angular/core";
import { environment } from "src/environments/environment";
import type { AccionGestion } from "src/app/shared/data/models/plan-mejoramiento/plan-mejoramiento.models";
import { VistaGestionBase } from "../compartido/vista-gestion.base";
import { BotonFila, botonAuditado, textosAuditadoGestion } from "../compartido/gestion-acciones.utilidades";

@Component({
  selector: "app-gestion-vista-auditado",
  templateUrl: "../compartido/vista-gestion.html",
  styleUrls: ["../../formulacion-planes/compartido/formulacion-planes.css", "../compartido/gestion-acciones.css"],
  standalone: false,
})
export class VistaAuditadoAccionesComponent extends VistaGestionBase implements OnInit {
  readonly textos = textosAuditadoGestion;
  private cargoId = 0;

  override async ngOnInit(): Promise<void> {
    this.cargoId = this.rol === environment.ROL.JEFE_DEPENDENCIA
      ? environment.CARGO.JEFE_DEPENDENCIA_ID
      : environment.CARGO.ASISTENTE_DEPENDENCIA_ID;
    await super.ngOnInit();
  }

  /**
   * Ruta del MID. El Ejecutor usa `gestion-accion/ejecutor/:usuarioId`, que
   * resuelve las acciones de los planes que tiene asignados (ejecutor_plan);
   * el auditado usa la ruta por persona y cargo (sus dependencias).
   */
  protected get rutaBase(): string {
    if (this.rol === environment.ROL.EJECUTOR) {
      return `gestion-accion/ejecutor/${this.personaId}`;
    }
    return `gestion-accion/auditado/${this.personaId}/${this.cargoId}`;
  }

  /**
   * El MID expone el resumen como `ejecutor/resumen/:usuarioId` y
   * `auditado/resumen/:persona_id/:cargo_id` (la acción va antes de los ids).
   */
  protected override get rutaResumen(): string {
    return this.rol === environment.ROL.EJECUTOR
      ? `gestion-accion/ejecutor/resumen/${this.personaId}`
      : `gestion-accion/auditado/resumen/${this.personaId}/${this.cargoId}`;
  }

  botonDe(fila: AccionGestion): BotonFila {
    return botonAuditado(fila);
  }
}
