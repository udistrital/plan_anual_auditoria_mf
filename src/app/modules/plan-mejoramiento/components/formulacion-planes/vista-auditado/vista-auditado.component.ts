import { Component, OnInit } from "@angular/core";
import { environment } from "src/environments/environment";
import type {
  AuditoriaFormulacionPlan,
  ResumenFormulacionPlanes,
} from "src/app/shared/data/models/plan-mejoramiento/plan-mejoramiento.models";
import { DatosFilaVista, PerfilFormulacion } from "../compartido/formulacion.utilidades";
import { VistaFormulacionBase } from "../compartido/vista-formulacion.base";
import { GrupoEstadoPlan, perfilInterna } from "./vista-auditado.utilidades";
import { perfilExterna } from "./perfil-externa.utilidades";

export type FilaFormulacion = AuditoriaFormulacionPlan & DatosFilaVista;

type Grupo = Exclude<GrupoEstadoPlan, "TODOS">;
type Perfil = PerfilFormulacion<AuditoriaFormulacionPlan, ResumenFormulacionPlanes, Grupo>;

/**
 * Vista de la dependencia auditada. El select "Tipo de Evaluación" alterna entre el perfil de
 * Auditoría Interna y el de Auditoría Externa (issue 1): misma plantilla y lógica de la base,
 * cambian textos, indicadores, columnas, estados y acciones según el tipo seleccionado.
 */
@Component({
  selector: "app-formulacion-vista-auditado",
  templateUrl: "../compartido/vista-formulacion.html",
  styleUrls: ["../compartido/formulacion-planes.css"],
  standalone: false,
})
export class VistaAuditadoComponent
  extends VistaFormulacionBase<AuditoriaFormulacionPlan, ResumenFormulacionPlanes, Grupo>
  implements OnInit
{
  /** Perfiles disponibles, indexados por el Id de tipo de evaluación. */
  private readonly perfiles: Perfil[] = [perfilInterna, perfilExterna];

  protected override tiposEvaluacion = this.perfiles.map((p) => ({
    Id: p.tipoEvaluacionId,
    Nombre: p.nombreTipoEvaluacion,
  }));

  /** Id numérico configurado del perfil externo. */
  protected override alResolverTipoExterna(externaId: number): void {
    perfilExterna.tipoEvaluacionId = externaId;
    this.tiposEvaluacion = this.perfiles.map((p) => ({
      Id: p.tipoEvaluacionId,
      Nombre: p.nombreTipoEvaluacion,
    }));
  }

  /** Perfil activo según el tipo de evaluación seleccionado en el filtro. */
  private get perfil(): Perfil {
    const tipo = this.filtrosForm?.value.tipoEvaluacion ?? this.perfiles[0].tipoEvaluacionId;
    return this.perfiles.find((p) => p.tipoEvaluacionId === tipo) ?? this.perfiles[0];
  }

  // La configuración que lee la plantilla se resuelve dinámicamente desde el perfil activo.
  get textos() { return this.perfil.textos; }
  get flujo() { return this.perfil.flujo; }
  get indicadores() { return this.perfil.indicadores; }
  get opcionesEstadoPlan() { return this.perfil.opcionesEstadoPlan; }
  get columnas() { return this.perfil.columnas; }
  get columnasIds(): string[] { return this.perfil.columnas.map((c) => c.columnDef); }
  protected get accionesHabilitadas(): string[] { return this.perfil.accionesHabilitadas; }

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
    return this.perfil.estadosDeGrupo(grupo);
  }

  protected claseEstado(estadoId: number): string {
    return this.perfil.claseEstado(estadoId);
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
