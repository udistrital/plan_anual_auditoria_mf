import { Component, OnDestroy, OnInit, ViewChild } from "@angular/core";
import { FormBuilder, FormGroup } from "@angular/forms";
import { MatDialog } from "@angular/material/dialog";
import { MatPaginator } from "@angular/material/paginator";
import { MatTableDataSource } from "@angular/material/table";
import { ActivatedRoute, Router } from "@angular/router";
import { Subject } from "rxjs";
import { debounceTime, distinctUntilChanged, takeUntil } from "rxjs/operators";
import { environment } from "src/environments/environment";
import { PlanAnualAuditoriaMid } from "src/app/core/services/plan-anual-auditoria-mid.service";
import { RolService } from "src/app/core/services/rol.service";
import { UserService } from "src/app/core/services/user.service";
import { AlertService } from "src/app/shared/services/alert.service";
import { ParametrosUtilsService } from "src/app/shared/services/parametros.service";
import { Vigencia } from "src/app/shared/data/models/vigencia.model";
import type { AuditoriaFormulacionAuditor } from "src/app/shared/data/models/plan-mejoramiento/plan-mejoramiento.models";
import { vistaPorRol } from "../formulacion-planes/formulacion-planes.component";
import {
  ModalAsignacionAuditoresComponent,
  datosModalAsignacion,
} from "../formulacion-planes/vista-auditor/modal-asignacion-auditores/modal-asignacion-auditores.component";
import {
  FilaAsignacion,
  FiltroAuditoresPlan,
  OpcionFiltroPlan,
  crearFila,
  filtrarFilas,
  opcionesFiltro,
  rolesAsignacion,
} from "./asignar-planes.utilidades";

/**
 * «Asignar Planes» (#978): auditorías finalizadas con los auditores de la auditoría y del plan, y el
 * acceso directo a «Asignar Auditor(es)». Reconstruye la vista eliminada en la #942 con el estilo actual.
 * Se carga una vez por vigencia; la búsqueda, el filtro «Auditores del plan» y la paginación son locales.
 */
@Component({
  selector: "app-asignar-planes",
  templateUrl: "./asignar-planes.component.html",
  styleUrls: ["../formulacion-planes/compartido/formulacion-planes.css", "./asignar-planes.component.css"],
  standalone: false,
})
export class AsignarPlanesComponent implements OnInit, OnDestroy {
  readonly columnasIds = ["numero", "auditoria", "auditores_auditoria", "auditores_plan", "estado", "accion"];
  readonly pageSizeOptions = [5, 10, 25, 50];
  readonly tiposEvaluacion = [
    { Id: environment.TIPO_EVALUACION.AUDITORIA_INTERNA_ID, Nombre: "Auditoría Interna" },
  ];

  /** false mientras se resuelve el rol o si se está redirigiendo a Formulación de Planes. */
  habilitado = false;
  cargando = false;
  rol = "";
  vigencias: Vigencia[] = [];
  filtrosForm!: FormGroup;
  filtroPlan: FiltroAuditoresPlan = "todos";
  opciones: OpcionFiltroPlan[] = opcionesFiltro([], "");
  dataSource = new MatTableDataSource<FilaAsignacion>([]);

  private filas: FilaAsignacion[] = [];
  private personaId = 0;
  private readonly _onDestroy = new Subject<void>();

  /** El paginador vive dentro de la plantilla de la tarjeta: se enlaza cuando aparece. */
  @ViewChild(MatPaginator) set paginador(paginador: MatPaginator | undefined) {
    if (paginador) this.dataSource.paginator = paginador;
  }

  constructor(
    private readonly fb: FormBuilder,
    private readonly router: Router,
    private readonly route: ActivatedRoute,
    private readonly dialog: MatDialog,
    private readonly rolService: RolService,
    private readonly userService: UserService,
    private readonly planAuditoriaMid: PlanAnualAuditoriaMid,
    private readonly parametrosUtilsService: ParametrosUtilsService,
    private readonly alertaService: AlertService,
  ) {}

  async ngOnInit(): Promise<void> {
    // La ruta no tiene AuthGuard y AppComponent no espera la carga de roles
    await this.rolService.cargarRoles();
    const rol = this.rolService.getRolPrioritario(Object.keys(vistaPorRol));
    if (!rol || !rolesAsignacion.includes(rol)) {
      // Quien no asigna auditores sigue llegando a Formulación de Planes, como antes de #978
      await this.router.navigate(["../formulacion-planes"], { relativeTo: this.route, replaceUrl: true });
      return;
    }
    this.rol = rol;
    this.habilitado = true;

    this.filtrosForm = this.fb.group({
      vigencia: [null],
      tipoEvaluacion: [environment.TIPO_EVALUACION.AUDITORIA_INTERNA_ID],
      busqueda: [""],
    });
    this.filtrosForm.get("busqueda")!.valueChanges
      .pipe(debounceTime(300), distinctUntilChanged(), takeUntil(this._onDestroy))
      .subscribe(() => this.aplicarFiltros());

    this.personaId = await this.userService.getPersonaId().catch(() => 0);
    this.cargarVigencias();
  }

  ngOnDestroy(): void {
    this._onDestroy.next();
    this._onDestroy.complete();
  }

  private cargarVigencias(): void {
    this.parametrosUtilsService.getVigencias().subscribe({
      next: (data) => {
        this.vigencias = data;
        // getVigencias viene ordenado desc: la primera es la más reciente
        if (data.length) {
          this.filtrosForm.patchValue({ vigencia: data[0].Id });
          this.cargar();
        }
      },
    });
  }

  /** Todas las auditorías finalizadas de la vigencia (limit=0) en una sola consulta. */
  cargar(): void {
    const { vigencia, tipoEvaluacion } = this.filtrosForm.value;
    if (!vigencia || !tipoEvaluacion) return;
    const params = new URLSearchParams({
      vigencia_id: String(vigencia),
      tipo_evaluacion_id: String(tipoEvaluacion),
      limit: "0",
      offset: "0",
      alcance: "todas",
    });
    this.cargando = true;
    this.planAuditoriaMid.get(`plan-mejoramiento/formulacion/auditor/${this.personaId}?${params}`).subscribe({
      next: (res) => {
        this.filas = ((res?.Data ?? []) as AuditoriaFormulacionAuditor[]).map((a) => crearFila(a, this.rol));
        this.cargando = false;
        this.aplicarFiltros();
      },
      error: () => {
        this.filas = [];
        this.cargando = false;
        this.aplicarFiltros();
        this.alertaService.showErrorAlert("Ocurrió un error al consultar las auditorías. Por favor, intente nuevamente.");
      },
    });
  }

  aplicarFiltros(): void {
    const busqueda: string = this.filtrosForm?.value.busqueda ?? "";
    this.opciones = opcionesFiltro(this.filas, busqueda);
    this.dataSource.data = filtrarFilas(this.filas, busqueda, this.filtroPlan);
    this.dataSource.paginator?.firstPage();
  }

  seleccionarFiltro(filtro: FiltroAuditoresPlan): void {
    this.filtroPlan = filtro;
    this.aplicarFiltros();
  }

  limpiarFiltros(): void {
    this.filtroPlan = "todos";
    this.filtrosForm.patchValue({ busqueda: "" }, { emitEvent: false });
    this.aplicarFiltros();
  }

  asignar(fila: FilaAsignacion): void {
    const dialogRef = this.dialog.open(ModalAsignacionAuditoresComponent, {
      width: "1100px",
      data: datosModalAsignacion(fila, this.personaId, this.rol),
    });
    dialogRef.afterClosed().subscribe((guardado: boolean) => {
      if (guardado) this.cargar();
    });
  }
}
