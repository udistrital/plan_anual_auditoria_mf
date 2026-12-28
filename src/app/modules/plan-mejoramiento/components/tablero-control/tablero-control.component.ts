import { Component, OnDestroy, OnInit, inject } from "@angular/core";
import { FormBuilder, FormControl, FormGroup } from "@angular/forms";
import { MatDialog } from "@angular/material/dialog";
import { PageEvent } from "@angular/material/paginator";
import { ActivatedRoute, Router } from "@angular/router";
import { Observable, Subject, firstValueFrom, of } from "rxjs";
import { catchError, map, startWith, switchMap, takeUntil } from "rxjs/operators";
import { RolService } from "src/app/core/services/rol.service";
import { UserService } from "src/app/core/services/user.service";
import type { GrupoAccion } from "src/app/shared/data/models/plan-mejoramiento/plan-mejoramiento.models";
import type {
  AccionTablero,
  EstadoEjecucion,
  FilaAvance,
  GrupoPlan,
  ListaTablero,
  RangoCalificacion,
  ResumenTablero,
  SeguimientoTablero,
  Semaforo,
} from "src/app/shared/data/models/plan-mejoramiento/tablero-plan.models";
import { Vigencia } from "src/app/shared/data/models/vigencia.model";
import { AlertService } from "src/app/shared/services/alert.service";
import { ParametrosUtilsService } from "src/app/shared/services/parametros.service";
import { ExportacionTableroService } from "../../services/exportacion-tablero.service";
import {
  AlcanceRuta,
  ParamsTablero,
  TableroPlanMejoramientoService,
} from "../../services/tablero-plan-mejoramiento.service";
import { DatosPanelTablero, PanelTableroComponent } from "./panel-tablero/panel-tablero.component";
import {
  ChipFiltro,
  FiltrosTablero,
  AccesoTablero,
  SIN_FECHA,
  VistaTablero,
  accesoEvidencias,
  accesoGestion,
  accesoPlan,
  agruparOtras,
  alcanceDe,
  chipsFiltros,
  etiquetaEstado,
  etiquetaGrupoAccion,
  etiquetaGrupoPlan,
  etiquetaOrigen,
  etiquetaRango,
  etiquetaSemaforo,
  filtrosAParams,
  filtrosVacios,
  nombreAccion,
  paramsAFiltros,
  textoMes,
  textoPorcentaje,
  textoVencimiento,
  vistaTableroPorRol,
} from "./tablero-control.utilidades";

/** Estado de un bloque del tablero: cada uno carga y falla por separado. */
export interface Bloque<T> {
  cargando: boolean;
  error: boolean;
  datos: T | null;
}

const bloqueCargando = <T>(): Bloque<T> => ({ cargando: true, error: false, datos: null });
const FILAS_AVANCE = 5;
const CLASE_IMPRESION = "imprimiendo-tablero";

/**
 * Tablero de Control del Plan de Mejoramiento (#985). Los filtros viven en la URL: aplicarlos
 * navega, y cada cambio de la URL recalcula todos los bloques con los mismos parámetros.
 */
@Component({
  selector: "app-tablero-control",
  templateUrl: "./tablero-control.component.html",
  styleUrls: ["../formulacion-planes/compartido/formulacion-planes.css", "./tablero-control.component.css"],
  standalone: false,
})
export class TableroControlComponent implements OnInit, OnDestroy {
  private readonly fb = inject(FormBuilder);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly dialog = inject(MatDialog);
  private readonly rolService = inject(RolService);
  private readonly userService = inject(UserService);
  private readonly parametros = inject(ParametrosUtilsService);
  private readonly tablero = inject(TableroPlanMejoramientoService);
  private readonly exportacion = inject(ExportacionTableroService);
  private readonly alerta = inject(AlertService);

  readonly accesoEvidencias = accesoEvidencias;
  readonly accesoGestion = accesoGestion;
  readonly accesoPlan = accesoPlan;
  readonly etiquetaOrigen = etiquetaOrigen;
  readonly etiquetaGrupoPlan = etiquetaGrupoPlan;
  readonly etiquetaEstado = etiquetaEstado;
  readonly etiquetaSemaforo = etiquetaSemaforo;
  readonly etiquetaGrupoAccion = etiquetaGrupoAccion;
  readonly etiquetaRango = etiquetaRango;
  readonly textoPorcentaje = textoPorcentaje;
  readonly textoMes = textoMes;
  readonly textoVencimiento = textoVencimiento;
  readonly nombreAccion = nombreAccion;
  readonly gruposPlan = Object.keys(etiquetaGrupoPlan) as GrupoPlan[];
  readonly estadosAccion = Object.keys(etiquetaEstado) as EstadoEjecucion[];
  readonly columnas = ["accion", "fuente", "dependencia", "fecha", "vencimiento", "seguimiento", "opciones"];

  vista: VistaTablero | null = null;
  vigencias: Vigencia[] = [];
  /** Error al cargar la sesión o las vigencias: no hay tablero que mostrar. */
  errorInicial = "";

  form: FormGroup = this.fb.group(filtrosVacios());
  filtros: FiltrosTablero = filtrosVacios();
  chips: ChipFiltro[] = [];
  mostrarFiltros = false;
  mostrarDesglose = true;
  verTodoElAvance = false;

  resumen: Bloque<ResumenTablero> = bloqueCargando();
  seguimiento: Bloque<SeguimientoTablero> = bloqueCargando();
  atencion: Bloque<ListaTablero<AccionTablero>> = bloqueCargando();
  avance: { visibles: FilaAvance[]; otras: FilaAvance | null } = { visibles: [], otras: null };

  paginaAtencion = { limit: 5, offset: 0 };

  private alcance!: AlcanceRuta;
  private params: ParamsTablero = {};
  private readonly recargarResumen$ = new Subject<void>();
  private readonly recargarSeguimiento$ = new Subject<void>();
  private readonly recargarAtencion$ = new Subject<void>();
  private readonly destruido$ = new Subject<void>();

  async ngOnInit(): Promise<void> {
    try {
      // La ruta no tiene AuthGuard y AppComponent no espera la carga de roles
      await this.rolService.cargarRoles();
      const rol = this.rolService.getRolPrioritario(Object.keys(vistaTableroPorRol));
      if (!rol) {
        this.errorInicial = "Su rol no tiene acceso a este tablero.";
        return;
      }
      const vista = vistaTableroPorRol[rol];
      const personaId = vista.alcance === "general" ? 0 : await this.userService.getPersonaId();
      this.alcance = alcanceDe(rol, personaId);
      this.vigencias = await firstValueFrom(this.parametros.getVigencias());
      this.vista = vista;
    } catch {
      this.errorInicial = "No se pudo cargar el tablero. Recargue la página o intente más tarde.";
      return;
    }
    if (!this.vigencias.length) {
      this.errorInicial = "No hay vigencias registradas.";
      return;
    }
    this.escucharConsultas();
    this.route.queryParamMap
      .pipe(takeUntil(this.destruido$))
      .subscribe((params) => this.recibirFiltros(paramsAFiltros((clave) => params.get(clave))));
  }

  ngOnDestroy(): void {
    this.destruido$.next();
    this.destruido$.complete();
  }

  control(nombre: keyof FiltrosTablero): FormControl {
    return this.form.get(nombre) as FormControl;
  }

  get nombreVigencia(): string {
    return this.vigencias.find((v) => v.Id === this.filtros.vigencia)?.Nombre ?? "";
  }

  /** Hay planes pero ninguno aprobado (o, para el ejecutor, ninguna acción). */
  get sinAcciones(): boolean {
    return this.resumen.datos?.acciones.total === 0;
  }

  get sinDatos(): boolean {
    return this.sinAcciones && this.resumen.datos?.planes.total === 0;
  }

  // ── Consultas ─────────────────────────────────────────────

  /** switchMap descarta la respuesta anterior si los filtros cambian antes de que llegue. */
  private escucharConsultas(): void {
    this.conectar(this.recargarResumen$, () => this.tablero.getResumen(this.alcance, this.params), (bloque) => {
      this.resumen = bloque;
      this.chips = chipsFiltros(this.filtros, bloque.datos?.opciones ?? null);
    });
    this.conectar(this.recargarSeguimiento$, () => this.tablero.getSeguimiento(this.alcance, this.params), (bloque) => {
      this.seguimiento = bloque;
      this.calcularAvance();
    });
    this.conectar(
      this.recargarAtencion$,
      () => this.tablero.getAcciones(
        this.alcance, this.paramsAtencion, this.paginaAtencion.limit, this.paginaAtencion.offset,
      ),
      (bloque) => (this.atencion = bloque),
    );
  }

  private conectar<T>(
    disparador: Subject<void>, consulta: () => Observable<T>, recibir: (bloque: Bloque<T>) => void,
  ): void {
    disparador
      .pipe(
        switchMap(() =>
          consulta().pipe(
            map((datos): Bloque<T> => ({ cargando: false, error: false, datos })),
            catchError(() => of<Bloque<T>>({ cargando: false, error: true, datos: null })),
            startWith(bloqueCargando<T>()),
          ),
        ),
        takeUntil(this.destruido$),
      )
      .subscribe(recibir);
  }

  cargarResumen(): void {
    this.recargarResumen$.next();
  }

  cargarSeguimiento(): void {
    this.recargarSeguimiento$.next();
  }

  cargarAtencion(): void {
    this.recargarAtencion$.next();
  }

  private get paramsAtencion(): ParamsTablero {
    return { ...this.params, semaforo: "VENCIDA,POR_VENCER" };
  }

  // ── Filtros ───────────────────────────────────────────────

  private recibirFiltros(leidos: FiltrosTablero): void {
    const vigente = this.vigencias.some((v) => v.Id === leidos.vigencia);
    if (!vigente) {
      this.navegar({ ...leidos, vigencia: this.vigenciaPorDefecto() }, true);
      return;
    }
    // Un enlace compartido entre roles puede traer filtros que esta vista tiene fijos
    this.filtros = {
      ...leidos,
      ...(!this.vista?.filtroDependencia && { dependencias: [], incluirApoyo: false }),
      ...(!this.vista?.filtroAuditor && { auditor: null }),
      ...(!this.vista?.verPlanes && { estadosPlan: [] }),
    };
    this.form.setValue(this.filtros);
    this.params = filtrosAParams(this.filtros);
    this.paginaAtencion = { ...this.paginaAtencion, offset: 0 };
    this.verTodoElAvance = false;
    this.cargarResumen();
    this.cargarSeguimiento();
    this.cargarAtencion();
  }

  /** La del año en curso; si no existe, la más reciente (vienen en orden descendente). */
  private vigenciaPorDefecto(): number {
    const anio = String(new Date().getFullYear());
    return (this.vigencias.find((v) => String(v.Nombre).trim() === anio) ?? this.vigencias[0]).Id;
  }

  private navegar(filtros: FiltrosTablero, reemplazar = false): void {
    this.router.navigate([], {
      relativeTo: this.route,
      queryParams: filtrosAParams(filtros),
      replaceUrl: reemplazar,
    });
  }

  aplicarFiltros(): void {
    const filtros: FiltrosTablero = this.form.getRawValue();
    if (filtros.desde && filtros.hasta && filtros.hasta < filtros.desde) {
      this.alerta.showAlert("Rango inválido", "La fecha final debe ser igual o posterior a la fecha inicial.");
      return;
    }
    if (!filtros.dependencias.length) filtros.incluirApoyo = false;
    this.navegar(filtros);
  }

  quitarFiltro(chip: ChipFiltro): void {
    this.navegar({ ...this.filtros, ...chip.quitar });
  }

  limpiarFiltros(): void {
    const filtros = filtrosVacios(this.vigenciaPorDefecto());
    // Sin cambios en la URL no hay navegación: el formulario se limpia aquí
    this.form.setValue(filtros);
    this.navegar(filtros);
  }

  // ── Datos para la plantilla ───────────────────────────────

  ancho(parte: number, total: number): number {
    return total ? (parte / total) * 100 : 0;
  }

  /** La barra más larga de una serie ocupa todo el ancho. */
  maximo(serie: { total: number }[]): number {
    return Math.max(1, ...serie.map((x) => x.total));
  }

  alternarAvance(): void {
    this.verTodoElAvance = !this.verTodoElAvance;
    this.calcularAvance();
  }

  private calcularAvance(): void {
    const filas = this.seguimiento.datos?.avance ?? [];
    this.avance = agruparOtras(filas, this.verTodoElAvance ? filas.length : FILAS_AVANCE);
  }

  get porVencer(): number {
    return this.totalSemaforo("POR_VENCER");
  }

  totalSemaforo(semaforo: Semaforo): number {
    return this.resumen.datos?.acciones.semaforo.find((s) => s.semaforo === semaforo)?.total ?? 0;
  }

  detalleSemaforo(semaforo: Semaforo): string {
    const dias = this.resumen.datos?.acciones.max_dias_atraso;
    return semaforo === "VENCIDA" && dias ? `Hasta ${dias} ${dias === 1 ? "día" : "días"} de atraso` : etiquetaSemaforo[semaforo].detalle;
  }

  get sinCumplir(): number {
    const total = this.resumen.datos?.acciones;
    return total ? total.total - total.eficaces : 0;
  }

  get calificadas(): number {
    return this.seguimiento.datos?.calificaciones.reduce((n, c) => n + c.total, 0) ?? 0;
  }

  get eficaces(): number {
    return this.seguimiento.datos?.calificaciones.find((c) => c.rango === "EFICAZ")?.total ?? 0;
  }

  get sinFecha(): number {
    return this.seguimiento.datos?.por_mes.find((m) => m.mes === SIN_FECHA)?.total ?? 0;
  }

  // ── Panel lateral ─────────────────────────────────────────

  abrirEstadoPlan(grupo: GrupoPlan): void {
    this.abrirPanel({ lista: "planes", titulo: `Planes: ${etiquetaGrupoPlan[grupo].toLowerCase()}`, segmento: { "estado-plan": grupo } });
  }

  abrirFueraDePlazo(): void {
    this.abrirPanel({ lista: "planes", titulo: "Planes fuera de plazo", segmento: { "fuera-de-plazo": "true" } });
  }

  abrirEstadoAccion(estado: EstadoEjecucion): void {
    this.abrirAcciones(`Acciones ${etiquetaEstado[estado].texto.toLowerCase()}`, { "estado-accion": estado });
  }

  abrirSemaforo(semaforo: Semaforo): void {
    this.abrirAcciones(`Acciones: ${etiquetaSemaforo[semaforo].texto.toLowerCase()}`, { semaforo });
  }

  abrirAvance(fila: FilaAvance): void {
    this.abrirAcciones(
      fila.nombre,
      this.seguimiento.datos?.avance_por === "PLAN" ? { "plan-id": String(fila.id) } : { "dependencia-lider-id": String(fila.id) },
    );
  }

  abrirMes(mes: string): void {
    this.abrirAcciones(mes === SIN_FECHA ? "Acciones sin fecha fin" : `Acciones que vencen en ${textoMes(mes)}`, { mes });
  }

  abrirGrupo(grupo: GrupoAccion): void {
    this.abrirAcciones(`Acciones: ${etiquetaGrupoAccion[grupo].texto.toLowerCase()}`, { grupo });
  }

  abrirRango(rango: RangoCalificacion): void {
    this.abrirAcciones(`Calificación: ${etiquetaRango[rango].texto.toLowerCase()}`, { "rango-calificacion": rango });
  }

  abrirDetalle(planId: string): void {
    this.abrirPanel({ planId, titulo: "Detalle del plan" });
  }

  private abrirAcciones(titulo: string, segmento: ParamsTablero): void {
    this.abrirPanel({ lista: "acciones", titulo, segmento });
  }

  private abrirPanel(datos: Pick<DatosPanelTablero, "titulo" | "lista" | "planId"> & { segmento?: ParamsTablero }): void {
    const { segmento, ...resto } = datos;
    this.dialog.open<PanelTableroComponent, DatosPanelTablero>(PanelTableroComponent, {
      position: { right: "0", top: "0" },
      height: "100vh",
      width: "520px",
      maxWidth: "100vw",
      maxHeight: "100vh",
      panelClass: "panel-lateral",
      autoFocus: "dialog",
      data: {
        ...resto,
        vista: this.vista!,
        alcance: this.alcance,
        params: { ...this.params, ...segmento },
        nombreVigencia: this.nombreVigencia,
      },
    });
  }

  ir({ ruta, extras }: AccesoTablero): void {
    this.router.navigate(ruta, extras);
  }

  // ── Tabla, exportación e impresión ────────────────────────

  paginarAtencion(evento: PageEvent): void {
    this.paginaAtencion = { limit: evento.pageSize, offset: evento.pageIndex * evento.pageSize };
    this.cargarAtencion();
  }

  exportarAtencion(): void {
    this.exportacion.exportar(
      this.alcance, "acciones", this.paramsAtencion, `Acciones_requieren_atencion_${this.nombreVigencia}`,
    );
  }

  /** El diálogo de impresión del navegador guarda la vista como PDF; el resto de la página se oculta. */
  imprimir(): void {
    const { classList } = document.body;
    classList.add(CLASE_IMPRESION);
    window.addEventListener("afterprint", () => classList.remove(CLASE_IMPRESION), { once: true });
    window.print();
  }
}
