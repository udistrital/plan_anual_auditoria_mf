import { Component, OnDestroy, OnInit, inject } from "@angular/core";
import { MAT_DIALOG_DATA, MatDialogRef } from "@angular/material/dialog";
import { Router } from "@angular/router";
import { Observable, Subject } from "rxjs";
import { takeUntil } from "rxjs/operators";
import type {
  AccionTablero,
  DetallePlanTablero,
  ListaTablero,
  PlanTablero,
} from "src/app/shared/data/models/plan-mejoramiento/tablero-plan.models";
import { environment } from "src/environments/environment";
import { ExportacionTableroService } from "../../../services/exportacion-tablero.service";
import {
  AlcanceRuta,
  ParamsTablero,
  TableroPlanMejoramientoService,
} from "../../../services/tablero-plan-mejoramiento.service";
import {
  AccesoTablero,
  VistaTablero,
  accesoEvidencias,
  accesoFormulacion,
  accesoGestion,
  accesoPlan,
  etiquetaGrupoAccion,
  estadoDePlan,
  etiquetaOrigen,
  nombreAccion,
  nombrePlan,
  textoPorcentaje,
  textoVencimiento,
} from "../tablero-control.utilidades";

export interface DatosPanelTablero {
  titulo: string;
  /** Lista que se abre; sin ella se abre directamente el detalle de `planId`. */
  lista?: "acciones" | "planes";
  planId?: string;
  vista: VistaTablero;
  alcance: AlcanceRuta;
  /** Filtros del tablero más el segmento elegido. */
  params: ParamsTablero;
  nombreVigencia: string;
}

const TAMANO_PAGINA = 10;
const { RECHAZADO_PLAN_MEJORAMIENTO } = environment.AUDITORIA_ESTADO.PLAN_MEJORAMIENTO;

/** Pasos del recorrido del plan y hasta cuál ha llegado según su estado. */
const PASOS = ["Formulación", "Revisión del auditor", "Aprobado", "Ejecución", "Cierre"];
const PASO_POR_GRUPO: Record<PlanTablero["grupo"], number> = {
  SIN_FORMULAR: 0,
  EN_FORMULACION: 0,
  CON_OBSERVACIONES: 0,
  EN_REVISION: 1,
  APROBADO: 3,
  FINALIZADO: 4,
};

/** Panel lateral del tablero: lista de un segmento y detalle de un plan. */
@Component({
  selector: "app-panel-tablero",
  templateUrl: "./panel-tablero.component.html",
  styleUrls: ["../../gestion-acciones/registro-avances/panel-lateral.css", "./panel-tablero.component.css"],
  standalone: false,
})
export class PanelTableroComponent implements OnInit, OnDestroy {
  readonly datos = inject<DatosPanelTablero>(MAT_DIALOG_DATA);
  private readonly dialogRef = inject<MatDialogRef<PanelTableroComponent>>(MatDialogRef);
  private readonly router = inject(Router);
  private readonly tablero = inject(TableroPlanMejoramientoService);
  private readonly exportacion = inject(ExportacionTableroService);

  readonly accesoEvidencias = accesoEvidencias;
  readonly accesoFormulacion = accesoFormulacion;
  readonly accesoGestion = accesoGestion;
  readonly accesoPlan = accesoPlan;
  readonly etiquetaOrigen = etiquetaOrigen;
  readonly estadoDePlan = estadoDePlan;
  readonly etiquetaGrupoAccion = etiquetaGrupoAccion;
  readonly nombreAccion = nombreAccion;
  readonly nombrePlan = nombrePlan;
  readonly textoPorcentaje = textoPorcentaje;
  readonly textoVencimiento = textoVencimiento;
  readonly pasos = PASOS;

  acciones: AccionTablero[] = [];
  planes: PlanTablero[] = [];
  total = 0;
  detalle: DetallePlanTablero | null = null;
  /** Plan que se está viendo; null mientras se ve la lista. */
  planId: string | null = null;
  cargando = false;
  error = false;

  private readonly cancelar$ = new Subject<void>();

  ngOnInit(): void {
    if (this.datos.planId) this.verDetalle(this.datos.planId);
    else this.cargarMas();
  }

  ngOnDestroy(): void {
    this.cancelar$.next();
    this.cancelar$.complete();
  }

  get mostrados(): number {
    return this.acciones.length + this.planes.length;
  }

  get pasoActual(): number {
    return this.detalle ? PASO_POR_GRUPO[this.detalle.grupo] : 0;
  }

  get auditorLider(): string {
    return this.detalle?.auditores.find((a) => a.lider)?.nombre ?? "Sin asignar";
  }

  /** Las devoluciones del auditor se resaltan en la trazabilidad. */
  esDevolucion(estadoId: number | null): boolean {
    return estadoId === RECHAZADO_PLAN_MEJORAMIENTO;
  }

  // ── Consultas ─────────────────────────────────────────────

  cargarMas(): void {
    const { alcance, params } = this.datos;
    if (this.datos.lista === "planes") {
      this.pedir(this.tablero.getPlanes(alcance, params, TAMANO_PAGINA, this.planes.length), (r: ListaTablero<PlanTablero>) => {
        this.planes = [...this.planes, ...r.items];
        this.total = r.total;
      });
      return;
    }
    this.pedir(this.tablero.getAcciones(alcance, params, TAMANO_PAGINA, this.acciones.length), (r: ListaTablero<AccionTablero>) => {
      this.acciones = [...this.acciones, ...r.items];
      this.total = r.total;
    });
  }

  verDetalle(planId: string): void {
    this.planId = planId;
    this.detalle = null;
    this.pedir(this.tablero.getDetallePlan(this.datos.alcance, planId), (detalle) => (this.detalle = detalle));
  }

  volverALista(): void {
    this.cancelar$.next();
    this.planId = null;
    this.cargando = false;
    this.error = false;
    if (!this.mostrados) this.cargarMas();
  }

  reintentar(): void {
    if (this.planId) this.verDetalle(this.planId);
    else this.cargarMas();
  }

  private pedir<T>(consulta: Observable<T>, recibir: (datos: T) => void): void {
    this.cancelar$.next();
    this.cargando = true;
    this.error = false;
    consulta.pipe(takeUntil(this.cancelar$)).subscribe({
      next: (datos) => {
        recibir(datos);
        this.cargando = false;
      },
      error: () => {
        this.cargando = false;
        this.error = true;
      },
    });
  }

  exportar(): void {
    const { alcance, lista, params, titulo, nombreVigencia } = this.datos;
    const nombre = titulo.normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9]+/gi, "_").slice(0, 60);
    this.exportacion.exportar(alcance, lista!, params, `${nombre}_${nombreVigencia}`);
  }

  ir({ ruta, extras }: AccesoTablero): void {
    this.dialogRef.close();
    this.router.navigate(ruta, extras);
  }
}
