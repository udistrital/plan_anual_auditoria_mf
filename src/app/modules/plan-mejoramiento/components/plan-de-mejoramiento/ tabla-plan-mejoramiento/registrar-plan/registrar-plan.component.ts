import { Component, OnInit } from '@angular/core';
import { ActivatedRoute, Router } from '@angular/router';
import { PlanAnualAuditoriaMid } from 'src/app/core/services/plan-anual-auditoria-mid.service';
import { PlanAnualAuditoriaService } from 'src/app/core/services/plan-anual-auditoria.service';
import { AlertService } from 'src/app/shared/services/alert.service';
import { RolService } from 'src/app/core/services/rol.service';
import { UserService } from 'src/app/core/services/user.service';
import { ParametrosUtilsService, Parametro } from 'src/app/shared/services/parametros.service';
import { esDiaHabil, fechasPlanDesdeAprobacion, sumarMeses } from 'src/app/shared/utils/dias-habiles.util';
import { environment } from 'src/environments/environment';
import { Auditoria } from 'src/app/shared/data/models/auditoria';
import { MatDialog } from '@angular/material/dialog';
import { ModalVerDocumentoComponent } from 'src/app/shared/elements/components/dialogs/modal-ver-documento/modal-ver-documento.component';
import { catchError, firstValueFrom, forkJoin, of, Subscription, switchMap } from 'rxjs';
import { FirmaPlanMejoramientoService } from 'src/app/modules/plan-mejoramiento/services/firma-plan-mejoramiento.service';
import { AuditoresPlanMejoramientoService } from 'src/app/shared/services/auditores-plan-mejoramiento.service';
import { DatosAsignarEjecutoresPlan, DependenciaPlan, ModalAsignarEjecutoresPlanComponent } from '../../ver-plan/modal-asignar-ejecutores-plan/modal-asignar-ejecutores-plan.component';
import { parsearFechaCalendario } from "../../../../../../shared/utils/fecha-calendario.util";
import { AlcanceAuditado, RemisionHallazgosService, RemitidoFormulacion } from '../../../../services/remision-hallazgos.service';
import { AccionResumenPlan } from './registrar-plan.utilidades';

@Component({
    selector: 'app-registrar-plan',
    templateUrl: './registrar-plan.component.html',
    styleUrls: ['../../vista-plan.css', './registrar-plan.component.css'],
    standalone: false
})
export class RegistrarPlanComponent implements OnInit {
  auditoriaId!: string;
  auditoria: Auditoria | null = null;
  planMejoramientoId: string | null = null;
  /** true cuando el plan es de una auditoría externa (modelo paralelo: auditoria-externa*). */
  esExterna = false;
  private soloLecturaForzada = false;
  cargando = true;
  soloLectura = false;
  /** Se recrea la tabla cuando el plan cambia de estado, para que tome el modo de solo lectura */
  mostrarTabla = true;
  fuenteSeleccionada: number | null = null;
  fuentes: Parametro[] = [];

  // Encabezado y resumen de la formulación (todo el plan, no solo la página de la tabla)
  estadoPlanId: number | null = null;
  fechaLimite: string | null = null;
  /** Inicio y fin del plan (#979): el fin es el tope de las acciones, hasta 12 meses desde el inicio */
  fechaInicioPlan: Date | null = null;
  fechaFinPlan: Date | null = null;
  guardandoFechaFin = false;
  auditoresPlan = '';
  mostrarInformacion = true;
  totalHallazgos = 0;
  hallazgosFormulados = 0;
  /** Número de los hallazgos que aún no tienen acciones */
  hallazgosPendientes: string[] = [];
  private hallazgosResumen: { _id: string; no_hallazgo?: string }[] = [];
  private accionesResumen: AccionResumenPlan[] = [];
  resumenFormulacionCargado = false;
  /** Consulta del resumen en curso: se cancela si empieza otra, para que una respuesta vieja no pise la nueva */
  private resumenSub?: Subscription;

  // Remisión de hallazgos (#987)
  /** Alcance de la persona (Jefe/Asistente de dependencia); null para los demás roles */
  alcance: AlcanceAuditado | null = null;
  /** La tabla espera al alcance: sin él no se sabe si se muestran todos los hallazgos o solo los remitidos */
  alcanceResuelto = false;
  /** No se pudo consultar el alcance: el plan se muestra en solo lectura */
  private alcanceFallido = false;
  remitidos: RemitidoFormulacion[] = [];
  private remitidosSub?: Subscription;

  /** La persona formula solo hallazgos remitidos a su dependencia: no gestiona el plan */
  get esDestino(): boolean {
    return !!this.alcance && !this.alcance.es_dependencia_auditoria;
  }

  /** Estados en los que el plan aún puede editarse (registrar/editar acciones). */
  private readonly estadosEditables: number[] = [
    environment.AUDITORIA_ESTADO.PLAN_MEJORAMIENTO.SIN_PLAN_MEJORAMIENTO,
    environment.AUDITORIA_ESTADO.PLAN_MEJORAMIENTO.CREANDO_PLAN_MEJORAMIENTO,
    environment.AUDITORIA_ESTADO.PLAN_MEJORAMIENTO.RECHAZADO_PLAN_MEJORAMIENTO,
  ];

  get lideresDelProceso(): string {
    return (this.auditoria?.datos_dependencias ?? [])
      .map((d: any) => d.jefe_nombre).filter(Boolean).join(', ') || '';
  }

  get gestoresDelProceso(): string {
    return (this.auditoria?.datos_dependencias ?? [])
      .map((d: any) => d.dependencia_nombre).filter(Boolean).join(', ') || '';
  }

  /**
   * Dependencias auditadas del plan (pares id + nombre). Un plan puede cubrir
   * varias dependencias: `auditoria.dependencia_id` y `dependencia_nombre` son
   * arreglos paralelos resueltos por el MID.
   */
  get dependenciasDelPlan(): DependenciaPlan[] {
    const auditoria: any = this.auditoria;
    const ids: number[] = Array.isArray(auditoria?.dependencia_id)
      ? auditoria.dependencia_id
      : auditoria?.dependencia_id != null
        ? [auditoria.dependencia_id]
        : [];
    const nombres: string[] = Array.isArray(auditoria?.dependencia_nombre)
      ? auditoria.dependencia_nombre
      : [];
    return ids
      .filter((id) => id != null)
      .map((id, idx) => ({
        dependencia_id: Number(id),
        dependencia_nombre: nombres[idx] ?? `Dependencia ${id}`,
      }));
  }

  get titulo(): string {
    return this.soloLectura ? 'Ver Plan de Mejoramiento' : 'Editar Plan de Mejoramiento';
  }

  get breadcrumb(): string {
    return this.soloLectura
      ? '<p>Planes de Mejoramiento / <b>Ver Plan de Mejoramiento</b></p>'
      : '<p>Planes de Mejoramiento / Registrar Plan / <b>Editar Plan de Mejoramiento</b></p>';
  }

  get estadoPlanNombre(): string {
    const estados = environment.AUDITORIA_ESTADO.PLAN_MEJORAMIENTO;
    const nombres: Record<number, string> = {
      [estados.SIN_PLAN_MEJORAMIENTO]:              'Sin plan de mejoramiento',
      [estados.CREANDO_PLAN_MEJORAMIENTO]:          'En formulación',
      [estados.REVISION_PLAN_MEJORAMIENTO_AUDITOR]: 'En revisión del auditor',
      [estados.APROBADO_PLAN_MEJORAMIENTO]:         'Aprobado',
      [estados.RECHAZADO_PLAN_MEJORAMIENTO]:        'Devuelto con observaciones',
      [estados.FIRMA_DEPENDENCIAS_PLAN_MEJORAMIENTO]: 'En firma de dependencias',
      [estados.FIN_PLAN_MEJORAMIENTO]:              'Finalizado',
    };
    return this.estadoPlanId === null ? '' : (nombres[this.estadoPlanId] ?? '');
  }

  get planDevuelto(): boolean {
    return this.estadoPlanId === environment.AUDITORIA_ESTADO.PLAN_MEJORAMIENTO.RECHAZADO_PLAN_MEJORAMIENTO;
  }

  get planEnFirma(): boolean {
    return this.estadoPlanId === environment.AUDITORIA_ESTADO.PLAN_MEJORAMIENTO.FIRMA_DEPENDENCIAS_PLAN_MEJORAMIENTO;
  }

  get dependenciasAuditadas(): string {
    return (this.auditoria?.dependencia_nombre ?? []).filter(Boolean).join(', ');
  }

  get procesoResponsable(): string {
    const proceso: any = this.auditoria?.proceso_nombre;
    return Array.isArray(proceso) ? proceso.filter(Boolean).join(', ') : (proceso ?? '');
  }

  get porcentajeFormulacion(): number {
    return this.totalHallazgos ? Math.round((this.hallazgosFormulados / this.totalHallazgos) * 100) : 0;
  }

  /** Días hábiles que faltan para la fecha límite de formulación (negativo = vencido) */
  get diasHabilesRestantes(): number | null {
    if (!this.fechaLimite) return null;
    const limite = parsearFechaCalendario(this.fechaLimite);
    if (!limite) return null;
    const hoy = new Date();
    const actual = new Date(hoy.getFullYear(), hoy.getMonth(), hoy.getDate());
    const fin = new Date(limite.getFullYear(), limite.getMonth(), limite.getDate());
    if (actual > fin) return -1;
    let dias = 0;
    while (actual < fin) {
      actual.setDate(actual.getDate() + 1);
      if (esDiaHabil(actual)) dias++;
    }
    return dias;
  }

  /** Remitidos sin «Formulación terminada»: impiden enviar el plan al auditor (#987) */
  get remitidosPendientes(): RemitidoFormulacion[] {
    return this.remitidos.filter(r => !r.formulacion_terminada);
  }

  /** Motivo para el panel de firma: con remitidos pendientes no se confirma ni se envía (#987) */
  get bloqueoRemitidos(): string | null {
    if (!this.remitidosPendientes.length) return null;
    return `Hay hallazgos remitidos sin formulación terminada: ${RemisionHallazgosService.listaPendientes(this.remitidos, 10)}. ` +
      'La(s) dependencia(s) destino deben marcar su formulación como terminada antes de confirmar las acciones.';
  }

  /**
   * El panel la llama antes de confirmar o generar (#987): se consultan de nuevo los remitidos, porque la destino pudo
   * marcar o reabrir su formulación con esta pantalla abierta. Si la consulta falla, lanza el error y el panel no deja seguir.
   */
  verificarRemitidos = async (): Promise<string | null> => {
    if (!this.planMejoramientoId) return this.bloqueoRemitidos;
    this.remitidos = await firstValueFrom(this.remisionHallazgos.remitidos(this.planMejoramientoId, false));
    return this.bloqueoRemitidos;
  };

  get mensajeBarra(): string {
    if (this.remitidosPendientes.length) {
      return `Modo de edición activo. Hay hallazgos remitidos sin formulación terminada: ${RemisionHallazgosService.listaPendientes(this.remitidos)}. Las dependencias podrán confirmar cuando la(s) destino termine(n).`;
    }
    if (this.hallazgosFormulados === 0) {
      return 'Modo de edición activo. Formule al menos una acción de mejora; luego cada dependencia confirma las suyas.';
    }
    if (this.hallazgosPendientes.length) {
      const lista = this.hallazgosPendientes.slice(0, 5).join(', ');
      const resto = this.hallazgosPendientes.length > 5 ? '…' : '';
      return `Modo de edición activo. Recuerde formular acciones para el/los hallazgo(s) ${lista}${resto} antes de confirmar.`;
    }
    if (this.esExterna && this.accionesResumen.some(
      accion => accion.estado_id === environment.ACCION_MEJORA_ESTADOS.RECHAZADA,
    )) {
      return 'Corrija todas las acciones no conformes antes de confirmar.';
    }
    if (this.esExterna) {
      return 'Todos los hallazgos tienen acciones pendientes o conformes: cada dependencia puede confirmar las suyas.';
    }
    return 'Modo de edición activo. Todos los hallazgos tienen acciones formuladas: cada dependencia puede confirmar las suyas.';
  }

  // La barra de avance se marca como completada (verde) cuando el 100% de los hallazgos tienen acciones
  get formulacionCompleta(): boolean {
    return this.totalHallazgos > 0 && this.porcentajeFormulacion === 100;
  }

  usuarioId = 0;
  role: string | null = null;

  constructor(
    private readonly dialog: MatDialog,
    private readonly route: ActivatedRoute,
    private readonly router: Router,
    private readonly alertaService: AlertService,
    private readonly planAuditoriaMid: PlanAnualAuditoriaMid,
    private readonly planAuditoriaService: PlanAnualAuditoriaService,
    private readonly alertService: AlertService,
    private readonly rolService: RolService,
    private readonly userService: UserService,
    private readonly planAnualAuditoriaMid: PlanAnualAuditoriaMid,
    private readonly parametrosUtilsService: ParametrosUtilsService,
    private readonly firmaPlan: FirmaPlanMejoramientoService,
    private readonly auditoresPlanService: AuditoresPlanMejoramientoService,
    private readonly remisionHallazgos: RemisionHallazgosService,
  ) {}

  async ngOnInit(): Promise<void> {
    this.soloLecturaForzada = this.route.snapshot.queryParamMap.get('soloLectura') === 'true';
    this.soloLectura = this.soloLecturaForzada;
    this.auditoriaId = this.route.snapshot.paramMap.get('id')!;
    await this.rolService.cargarRoles();
    this.role = this.rolService.getRolPrioritario([
      environment.ROL.JEFE,
      environment.ROL.AUDITOR_EXPERTO,
      environment.ROL.AUDITOR,
      environment.ROL.AUDITOR_ASISTENTE,
      environment.ROL.JEFE_DEPENDENCIA,
      environment.ROL.ASISTENTE_DEPENDENCIA,
      environment.ROL.EJECUTOR,
    ]);
    this.usuarioId = await this.userService.getPersonaId();
    this.parametrosUtilsService.getFuentesPlanMejoramiento().subscribe({
      next: (data) => { this.fuentes = data; this.aplicarFuentePorDefecto(); },
    });
    this.cargarAuditoria();
  }

  cargarAuditoria(): void {
    // El id de ruta es auditoria_id (interno) o auditoria_externa_id (externo). Se resuelve primero
    // el plan externo: si existe, es una auditoría externa y se carga desde su modelo paralelo.
    this.planAuditoriaService
      .get(`plan-mejoramiento?query=auditoria_externa_id:${this.auditoriaId},activo:true&limit=1`)
      .pipe(catchError(() => of({ Data: [] })))
      .subscribe({
        next: (res) => {
          if (res?.Data?.length > 0) {
            this.esExterna = true;
            this.cargarAuditoriaExterna();
          } else {
            this.cargarAuditoriaInterna();
          }
        },
        error: () => { this.cargando = false; },
      });
  }

  private cargarAuditoriaInterna(): void {
    this.planAuditoriaMid.get(`auditoria/${this.auditoriaId}`).subscribe({
      next: (res) => {
        this.auditoria = res.Data;
        this.resolverPlanMejoramiento();
      },
      error: () => { this.cargando = false; }
    });
  }

  /**
   * Auditoría externa: el detalle unificado del MID (GET /auditoria-externa/:id) trae auditoría,
   * hallazgos, informe final y el plan en una sola respuesta. Se adapta al encabezado que la vista
   * ya espera y se resuelve el plan sin pasar por auditoria/informe internos.
   */
  private cargarAuditoriaExterna(): void {
    this.planAuditoriaMid.get(`auditoria-externa/${this.auditoriaId}`).subscribe({
      next: (res) => {
        const ext = res?.Data;
        if (!ext) { this.cargando = false; return; }
        // Encabezado: mapear los campos externos a los nombres que usa la plantilla.
        this.auditoria = {
          ...ext,
          titulo: ext.nombre_auditoria,
          consecutivo_no_auditoria: ext.codigo_entidad,
          dependencia_nombre: ext.dependencias_nombre,
        } as unknown as Auditoria;

        const plan = ext.plan_mejoramiento;
        if (!plan?._id) { this.cargando = false; return; }
        this.planMejoramientoId = plan._id;
        this.fuenteSeleccionada = plan.fuente ?? null;
        this.estadoPlanId = plan.estado_id ?? null;
        this.fechaLimite = plan.fecha_limite ?? null;
        this.aplicarFechasPlan(plan);
        this.cargarDatosEncabezado();
        this.abrirPlanExterno(plan, ext.fecha_informe_final);
      },
      error: () => { this.cargando = false; },
    });
  }

  /**
   * Primera apertura del plan externo: el registro lo crea en 7081 sin fecha_apertura (las externas
   * no tienen `informe`, de donde el flujo interno toma la fecha base). Aquí se completan las fechas
   * a partir de la fecha del informe final de la auditoría externa y, si es la primera apertura, se
   * registra el estado 7082 — igual que el flujo interno. Sin esto, crear una acción falla con
   * "El plan de mejoramiento aún no tiene fecha de inicio".
   */
  private abrirPlanExterno(plan: any, fechaInformeFinal: string | null): void {
    const primeraApertura =
      plan.estado_id === environment.AUDITORIA_ESTADO.PLAN_MEJORAMIENTO.SIN_PLAN_MEJORAMIENTO;

    if (!plan.fecha_apertura) {
      const base = fechaInformeFinal && !isNaN(new Date(fechaInformeFinal).getTime())
        ? new Date(fechaInformeFinal)
        : new Date();
      const { fechaApertura, fechaLimite } = fechasPlanDesdeAprobacion(base, environment.DIAS_FORMULACION_PLAN);
      this.fechaLimite = fechaLimite.toISOString();
      this.fechaInicioPlan = parsearFechaCalendario(fechaApertura);
      this.planAuditoriaService
        .put(`plan-mejoramiento/${plan._id}`, {
          fecha_apertura: fechaApertura.toISOString(),
          fecha_limite:   fechaLimite.toISOString(),
        })
        .subscribe({
          next: () => primeraApertura ? this.registrarEstadoInicial(plan._id) : this.terminarCarga(plan.estado_id),
          error: () => { this.cargando = false; },
        });
    } else if (primeraApertura) {
      this.registrarEstadoInicial(plan._id);
    } else {
      this.terminarCarga(plan.estado_id);
    }
  }

  private resolverPlanMejoramiento(): void {
    this.planAuditoriaService
      .get(`plan-mejoramiento?query=auditoria_id:${this.auditoriaId},activo:true`)
      .subscribe({
        next: (res) => {
          if (res?.Data?.length > 0) {
            const plan = res.Data[0];
            this.planMejoramientoId = plan._id;
            this.fuenteSeleccionada = plan.fuente ?? null;
            this.estadoPlanId = plan.estado_id ?? null;
            this.fechaLimite = plan.fecha_limite ?? null;
            this.aplicarFechasPlan(plan);
            this.cargarDatosEncabezado();

            // Un plan «Sin plan» que se abre por primera vez pasa a «En formulación» (estado 7082). Las fechas son
            // otra condición: los cascarones nuevos ya las traen desde la aprobación del informe final (#959), así
            // que la falta de `fecha_apertura` ya no sirve como señal de primera apertura.
            const primeraApertura = plan.estado_id === environment.AUDITORIA_ESTADO.PLAN_MEJORAMIENTO.SIN_PLAN_MEJORAMIENTO;
            if (!plan.fecha_apertura) {
              // Cascarón antiguo sin fechas: completarlas y, si es la primera apertura, registrar el estado 7082
              this.calcularFechasIniciales().then(({ fechaApertura, fechaLimite }) => {
                this.fechaLimite = fechaLimite.toISOString();
                this.planAuditoriaService
                  .put(`plan-mejoramiento/${plan._id}`, {
                    fecha_apertura: fechaApertura.toISOString(),
                    fecha_limite:   fechaLimite.toISOString(),
                  })
                  .subscribe({
                    next: () => primeraApertura ? this.registrarEstadoInicial(plan._id) : this.terminarCarga(plan.estado_id),
                    error: () => { this.cargando = false; }
                  });
              });
            } else if (primeraApertura) {
              this.registrarEstadoInicial(plan._id);
            } else {
              this.terminarCarga(plan.estado_id);
            }
          } else {
            this.crearPlanMejoramiento();
          }
        },
        error: () => { this.cargando = false; }
      });
  }

  /** Plan ya resuelto y sin estado inicial pendiente: define si se edita, cierra la carga y aplica la fuente por defecto. */
  private terminarCarga(estadoId: number): void {
    this.soloLectura = this.soloLecturaForzada || !this.estadosEditables.includes(estadoId) || this.alcanceFallido;
    this.cargando = false;
    this.aplicarFuentePorDefecto();
  }

  actualizarEstadoPlanDesdeAccion(estadoId: number): void {
    this.estadoPlanId = estadoId;
    this.soloLectura = this.soloLecturaForzada || !this.estadosEditables.includes(estadoId) || this.alcanceFallido;
  }

  /**
   * Inicio y plazo de formulación de un plan sin fechas (#959): primer día hábil posterior a la aprobación del
   * informe final y `DIAS_FORMULACION_PLAN` días hábiles desde el día siguiente. Si no se puede leer la fecha
   * de aprobación del informe se usa el día de hoy.
   */
  private async calcularFechasIniciales(): Promise<{ fechaApertura: Date; fechaLimite: Date }> {
    let aprobacion = new Date();
    try {
      const res: any = await firstValueFrom(
        this.planAuditoriaService.get(`informe?query=auditoria_id:${this.auditoriaId},activo:true&fields=fecha_aprobacion_informe`)
      );
      const fecha = res?.Data?.[0]?.fecha_aprobacion_informe;
      if (fecha && !isNaN(new Date(fecha).getTime())) aprobacion = new Date(fecha);
    } catch {
      // sin fecha de aprobación se parte de hoy
    }
    return fechasPlanDesdeAprobacion(aprobacion, environment.DIAS_FORMULACION_PLAN);
  }

  private async crearPlanMejoramiento(): Promise<void> {
    const { fechaApertura, fechaLimite } = await this.calcularFechasIniciales();
    const body = {
      auditoria_id:       this.auditoriaId,
      vigencia_id:        this.auditoria?.vigencia_id,
      tipo_evaluacion_id: this.auditoria?.tipo_evaluacion_id,
      fecha_apertura:     fechaApertura.toISOString(),
      fecha_limite:       fechaLimite.toISOString(),
      estado_id:          environment.AUDITORIA_ESTADO.PLAN_MEJORAMIENTO.CREANDO_PLAN_MEJORAMIENTO,
      activo:             true,
    };

    this.planAuditoriaService.post('plan-mejoramiento', body).subscribe({
      next: async (res: any) => {
        this.planMejoramientoId = res.Data._id;
        this.fechaLimite = body.fecha_limite;
        // #978: el plan arranca con los auditores de la auditoría; antes del encabezado para que ya los muestre
        await this.heredarAuditoresAlPlan(res.Data._id);
        this.cargarDatosEncabezado();
        this.registrarEstadoInicial(res.Data._id);
      },
      error: () => {
        this.alertService.showErrorAlert('Error al crear el plan de mejoramiento.');
        this.cargando = false;
      }
    });
  }

  /** Si falla no bloquea la formulación: el auditor los asigna luego desde «Asignar Auditor(es)», que los precarga. */
  private async heredarAuditoresAlPlan(planId: string): Promise<void> {
    try {
      await this.auditoresPlanService.heredarAuditoresAuditoria(planId, this.auditoriaId, this.usuarioId);
    } catch (error) {
      console.warn('[Plan de mejoramiento] No se pudieron heredar los auditores de la auditoría al plan:', error);
    }
  }

  private registrarEstadoInicial(planId: string): void {
    const body = {
      plan_mejoramiento_id:   planId,
      usuario_id:             this.usuarioId,
      usuario_rol:            this.role,
      observacion:            'Plan de mejoramiento iniciado',
      estado_id:              environment.AUDITORIA_ESTADO.PLAN_MEJORAMIENTO.CREANDO_PLAN_MEJORAMIENTO,
      fase_id:                environment.AUDITORIA_FASE.PLAN_MEJORAMIENTO,
      fecha_ejecucion_estado: new Date().toISOString(),
      activo:                 true,
    };

    this.planAuditoriaService.post('plan-mejoramiento-estado', body).subscribe({
      next: () => {
        this.estadoPlanId = environment.AUDITORIA_ESTADO.PLAN_MEJORAMIENTO.CREANDO_PLAN_MEJORAMIENTO;
        this.cargando = false;
        this.aplicarFuentePorDefecto();
      },
      error: () => { this.cargando = false; }
    });
  }

  private cargarDatosEncabezado(): void {
    this.cargarAlcance();
    this.cargarAuditoresPlan();
    this.cargarResumenFormulacion();
    this.cargarRemitidos();
  }

  /** La tabla cambió (acción creada, editada o eliminada, hallazgo remitido): refresca resumen y remitidos */
  alCambiarTabla(): void {
    this.cargarResumenFormulacion();
    this.cargarRemitidos();
  }

  /**
   * Alcance de la persona en el plan (#987): si sus dependencias no son las de la auditoría, entra como
   * destino de una remisión. Sin alcance no se sabe qué puede editar: el plan queda en solo lectura.
   */
  private cargarAlcance(): void {
    if (!this.planMejoramientoId) return;
    this.remisionHallazgos.alcance(this.planMejoramientoId).subscribe({
      next: (alcance) => {
        this.alcance = alcance;
        this.alcanceResuelto = true;
        this.aplicarFuentePorDefecto();
      },
      error: () => {
        this.alcanceFallido = true;
        this.soloLectura = true;
        this.alcanceResuelto = true;
        this.alertService.showErrorAlert('No se pudo determinar su dependencia en este plan; se muestra en solo lectura.');
      },
    });
  }

  /** Estado de los hallazgos remitidos del plan (chips y, en la T9, la regla de «Enviar a auditor») */
  cargarRemitidos(): void {
    if (!this.planMejoramientoId) return;
    this.remitidosSub?.unsubscribe();
    this.remitidosSub = this.remisionHallazgos.remitidos(this.planMejoramientoId)
      .subscribe((remitidos) => { this.remitidos = remitidos; });
  }

  private cargarAuditoresPlan(): void {
    if (!this.planMejoramientoId) return;
    this.planAuditoriaMid
      .get(`plan-mejoramiento-auditor?query=plan_mejoramiento_id:${this.planMejoramientoId},activo:true`)
      .subscribe({
        next: (res) => {
          this.auditoresPlan = (res?.Data ?? [])
            .map((a: any) => a.auditor_nombre)
            .filter(Boolean)
            .join(', ');
        },
        error: () => { this.auditoresPlan = ''; }
      });
  }

  /**
   * Resumen de la formulación de todo el plan (la tabla está paginada):
   * consultas livianas de hallazgos y acciones con solo los campos necesarios.
   */
  cargarResumenFormulacion(): void {
    if (!this.planMejoramientoId) return;
    this.resumenSub?.unsubscribe();
    this.resumenFormulacionCargado = false;
    // Externo: los hallazgos vienen del detalle unificado (auditoria-externa-hallazgo); no hay informe.
    const hallazgos$ = this.esExterna
      ? this.planAuditoriaMid
          .get(`auditoria-externa/${this.auditoriaId}`)
          .pipe(switchMap((res) => of({ Data: res?.Data?.hallazgos ?? [] })))
      : this.planAuditoriaService
          .get(`informe?query=auditoria_id:${this.auditoriaId},activo:true&fields=_id`)
          .pipe(
            switchMap((resInforme) => {
              const informeId = resInforme?.Data?.[0]?._id;
              if (!informeId) return of({ Data: [] as any[] });
              // Sin los rechazados en el preinforme: la misma lista que muestra la tabla de hallazgos
              return this.planAuditoriaService.get(
                `hallazgo?query=informe_id:${informeId},activo:true,rechazado__not:true&limit=0&fields=_id,no_hallazgo&sortby=_id&order=asc`,
              );
            }),
          );
    this.resumenSub = hallazgos$
      .pipe(
        switchMap((resHallazgos) =>
          forkJoin({
            hallazgos: of(resHallazgos?.Data ?? []),
            acciones: this.planAuditoriaService.get(
              `accion-mejora?query=plan_mejoramiento_id:${this.planMejoramientoId},activo:true&limit=0&fields=hallazgo_id,estado_id`,
            ),
          }),
        ),
      )
      .subscribe({
        next: ({ hallazgos, acciones }) => {
          const accionesPlan = acciones?.Data ?? [];
          this.hallazgosResumen = hallazgos;
          this.accionesResumen = accionesPlan;
          const conAcciones = new Set(accionesPlan.map((a: any) =>
            typeof a.hallazgo_id === 'object' ? a.hallazgo_id?._id : a.hallazgo_id));
          // Mismo número que muestra la tabla (no_hallazgo o la posición en el orden por _id)
          const numerados: { id: string; numero: string }[] = hallazgos.map((h: any, i: number) => ({ id: h._id, numero: h.no_hallazgo ?? String(i + 1) }));
          this.totalHallazgos = numerados.length;
          this.hallazgosFormulados = numerados.filter(h => conAcciones.has(h.id)).length;
          this.hallazgosPendientes = numerados.filter(h => !conAcciones.has(h.id)).map(h => h.numero);
          this.resumenFormulacionCargado = true;
        },
        error: () => {
          this.resumenFormulacionCargado = false;
          this.alertService.showErrorAlert(
            'No fue posible validar los hallazgos y acciones del plan. Intente nuevamente antes de enviarlo.',
          );
        },
      });
  }

  /**
   * Un plan sin fuente guardada parte con «Auditoría Interna» (#959). Nunca sobrescribe
   * una fuente ya registrada ni se aplica en solo lectura. Se invoca cuando llegan las
   * fuentes y cuando el plan queda cargado (el orden de ambas respuestas no está garantizado).
   */
  private aplicarFuentePorDefecto(): void {
    // El destino de una remisión no gestiona la fuente del plan (#987): se espera a conocer el alcance
    if (this.soloLectura || !this.planMejoramientoId || !this.alcanceResuelto || this.esDestino) return;
    if (this.fuenteSeleccionada !== null || !this.fuentes.length) return;
    const normalizar = (texto: string) =>
      (texto ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim().toLowerCase();
    const porDefecto = this.fuentes.find(f => normalizar(f.Nombre) === 'auditoria interna');
    if (!porDefecto) return;
    this.fuenteSeleccionada = porDefecto.Id;
    // Si no se pudo guardar, la pantalla no debe mostrar como elegida una fuente que no quedó registrada
    this.guardarFuente(() => { this.fuenteSeleccionada = null; });
  }

  guardarFuente(alFallar?: () => void, alGuardar?: () => void): void {
    if (this.soloLectura || this.esDestino) return;
    if (!this.planMejoramientoId || this.fuenteSeleccionada === null) return;
    this.planAuditoriaService
      .put(`plan-mejoramiento/${this.planMejoramientoId}`, { fuente: this.fuenteSeleccionada })
      .subscribe({
        next: () => alGuardar?.(),
        error: () => {
          alFallar?.();
          this.alertService.showErrorAlert('No se pudo guardar la fuente del plan de mejoramiento.');
        },
      });
  }

  guardar(): void {
    if (this.soloLectura) return;
    const confirmar = () => this.alertService.showSuccessAlert('El plan de mejoramiento ha sido guardado.', 'Guardado');
    // «Guardado» solo después de que la fuente quedó registrada; si falla, solo se ve el error
    if (!this.planMejoramientoId || this.fuenteSeleccionada === null) {
      confirmar();
      return;
    }
    this.guardarFuente(undefined, confirmar);
  }

  // ─── Fechas del plan y firma (#979) ──────────────────────────────────────────

  /** Último día permitido para la fecha fin del plan: 12 meses desde el inicio */
  get limiteFechaFin(): Date | null {
    return this.fechaInicioPlan ? sumarMeses(this.fechaInicioPlan, environment.MESES_MAXIMOS_EJECUCION) : null;
  }

  /** El panel de confirmación y firma aparece desde la formulación */
  get mostrarPanelFirma(): boolean {
    const estados = environment.AUDITORIA_ESTADO.PLAN_MEJORAMIENTO;
    // Internas: confirmación y firma. Externas: confirmación y envío directo con la última (#955)
    return !!this.planMejoramientoId && this.estadoPlanId !== null && this.estadoPlanId !== estados.SIN_PLAN_MEJORAMIENTO;
  }

  private aplicarFechasPlan(plan: any): void {
    this.fechaInicioPlan = parsearFechaCalendario(plan?.fecha_apertura);
    this.fechaFinPlan = parsearFechaCalendario(plan?.fecha_fin);
  }

  /** Guarda la fecha fin por el MID, que valida el rango y que ninguna acción termine después */
  guardarFechaFin(nueva: Date | null): void {
    if (this.soloLectura || !this.planMejoramientoId || !nueva) return;
    const anterior = this.fechaFinPlan;
    this.fechaFinPlan = nueva;
    this.guardandoFechaFin = true;
    this.firmaPlan.actualizarFechaFin(this.planMejoramientoId, nueva.toISOString(), this.usuarioId, this.role).subscribe({
      next: () => {
        this.guardandoFechaFin = false;
      },
      error: (error) => {
        this.guardandoFechaFin = false;
        this.fechaFinPlan = anterior;
        this.alertService.showErrorAlert(this.firmaPlan.mensajeError(error, 'No se pudo guardar la fecha fin del plan.'));
      },
    });
  }

  /** El panel avisa que el plan cambió de estado: se relee y la tabla se recrea en el modo que corresponda */
  alCambiarEstado(): void {
    if (!this.planMejoramientoId) return;
    this.planAuditoriaService.get(`plan-mejoramiento/${this.planMejoramientoId}`).subscribe({
      next: (res: any) => {
        const plan = res?.Data;
        if (!plan) return;
        this.estadoPlanId = plan.estado_id ?? null;
        this.aplicarFechasPlan(plan);
        this.soloLectura = this.soloLecturaForzada || !this.estadosEditables.includes(plan.estado_id);
        this.mostrarTabla = false;
        setTimeout(() => {
          this.mostrarTabla = true;
          this.cargarResumenFormulacion();
        });
      },
    });
  }

  regresar(): void {
    this.router.navigate(['/plan-mejoramiento/formulacion-planes']);
  }

  /**
   * Abre el modal de ejecutores del plan. El auditado (jefe/asistente de
   * dependencia) puede asignar/desasignar; el Ejecutor solo consulta los
   * ejecutores disponibles y asignados (sin gestionar).
   */
  gestionarEjecutores(): void {
    if (!this.planMejoramientoId) return;

    const dependencias = this.dependenciasDelPlan;
    if (dependencias.length === 0) {
      this.alertService.showAlert(
        'Sin dependencias',
        'No se encontraron dependencias auditadas asociadas a este plan.'
      );
      return;
    }

    const data: DatosAsignarEjecutoresPlan = {
      plan_mejoramiento_id: this.planMejoramientoId,
      dependencias,
      // El Ejecutor no gestiona otros ejecutores: abre el modal en solo lectura.
      soloLectura: this.role === environment.ROL.EJECUTOR,
    };

    this.dialog.open(ModalAsignarEjecutoresPlanComponent, {
      width: '1050px',
      maxWidth: '95vw',
      data,
      autoFocus: false,
    });
  }

  verPlanMejoramiento(): void {
    this.planAnualAuditoriaMid.get(`plantilla/plan-mejoramiento/${this.auditoriaId}`).subscribe({
      next: (res: any) => {
        const documentoBase64 = res?.Data;

        if (!documentoBase64) {
          this.alertaService.showErrorAlert("No fue posible generar el plan de mejoramiento.");
          return;
        }

        this.verDocumento(documentoBase64);
      }
    })
  }

  /** Vista previa del formato con los datos del momento. No se guarda: el documento que se firma lo genera el MID (#979). */
  verDocumento(documentoBase64: string): void {
    this.dialog.open(ModalVerDocumentoComponent, {
      width: "1000px",
      data: documentoBase64,
      autoFocus: false
    });
  }
}
