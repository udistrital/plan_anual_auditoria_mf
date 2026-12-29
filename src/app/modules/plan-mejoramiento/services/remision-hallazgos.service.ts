import { Injectable } from '@angular/core';
import { catchError, forkJoin, from, map, Observable, of, switchMap } from 'rxjs';
import { PlanAnualAuditoriaMid } from 'src/app/core/services/plan-anual-auditoria-mid.service';
import { OikosService } from 'src/app/core/services/oikos.service';
import { RolService } from 'src/app/core/services/rol.service';
import { UserService } from 'src/app/core/services/user.service';
import { environment } from 'src/environments/environment';

/** Dependencias de la persona frente a las de la auditoría del plan (#987). */
export interface AlcanceAuditado {
  dependencia_ids: number[];
  dependencias_auditoria: number[];
  /** false = la persona solo ve el plan por hallazgos remitidos a su dependencia (modo remitido) */
  es_dependencia_auditoria: boolean;
}

/** Respuesta de la dependencia destino a la remisión (#987, decisiones 22–23). */
export type EstadoRemision = 'pendiente' | 'aceptada' | 'rechazada';

/** Resultado de `PUT hallazgo-remision/respuesta/:hallazgo_id`. */
export interface RespuestaRemision {
  hallazgo_id: string;
  remision_id: string;
  estado: EstadoRemision;
  dependencia_responsable_id: number[];
  dependencia_origen_id: number;
  /** true solo al rechazar: el MF avisa a la dependencia que remitió (NOT-005) */
  notificar: boolean;
}

/** Estado de un hallazgo remitido del plan, de `GET hallazgo-remision/formulacion` (#987). */
export interface RemitidoFormulacion {
  hallazgo_id: string;
  no_hallazgo?: string;
  dependencia_responsable_id: number[];
  dependencia_origen_id: number | null;
  /** Estado de la remisión vigente; `pendiente` mientras el destino no la acepta (no cuenta como terminada) */
  estado_remision?: EstadoRemision | null;
  acciones: number;
  formulacion_terminada: boolean;
  fecha_formulacion_terminada: string | null;
  formulacion_terminada_por: number | null;
  /** Nombres de las dependencias responsables (Oikos), para el chip «Remitido a …» */
  dependencia_responsable_nombre: string;
}

/**
 * Consultas de la remisión de hallazgos que comparten Registrar plan y Ver plan (#987):
 * el alcance de la persona en el plan y el estado de los hallazgos remitidos.
 */
@Injectable({ providedIn: 'root' })
export class RemisionHallazgosService {
  /** Roles que remiten y formulan hallazgos remitidos; el Ejecutor no consulta el alcance (decisión 11). */
  private readonly rolesAuditado = [environment.ROL.JEFE_DEPENDENCIA, environment.ROL.ASISTENTE_DEPENDENCIA];

  constructor(
    private readonly planAuditoriaMid: PlanAnualAuditoriaMid,
    private readonly oikosService: OikosService,
    private readonly rolService: RolService,
    private readonly userService: UserService,
  ) {}

  /** Rol de auditado de la persona (Jefe o Asistente de dependencia), o null si no tiene ninguno. */
  rolAuditado(): string | null {
    return this.rolService.getRolPrioritario(this.rolesAuditado) ?? null;
  }

  /**
   * Alcance de la persona en el plan. Responde null si la persona no es Jefe ni Asistente de dependencia.
   * Un error se propaga: sin alcance no se sabe si la persona es dueña del plan o solo destino.
   */
  alcance(planId: string): Observable<AlcanceAuditado | null> {
    const rol = this.rolAuditado();
    if (!rol) return of(null);
    const cargoId = rol === environment.ROL.JEFE_DEPENDENCIA
      ? environment.CARGO.JEFE_DEPENDENCIA_ID
      : environment.CARGO.ASISTENTE_DEPENDENCIA_ID;
    return from(this.userService.getPersonaId()).pipe(
      switchMap((personaId) =>
        this.planAuditoriaMid.get(`plan-mejoramiento/alcance/auditado/${planId}/${personaId}/${cargoId}`)),
      map((res: any) => {
        const data = res?.Data ?? {};
        return {
          dependencia_ids:          (data.dependencia_ids ?? []).map(Number),
          dependencias_auditoria:   (data.dependencias_auditoria ?? []).map(Number),
          es_dependencia_auditoria: !!data.es_dependencia_auditoria,
        };
      }),
    );
  }

  /**
   * Hallazgos remitidos del plan con su estado. Con `tolerarErrores` (por defecto) un error responde []
   * y la tabla sigue funcionando; sin él se propaga (validación de «Enviar a auditor»).
   */
  remitidos(planId: string, tolerarErrores = true): Observable<RemitidoFormulacion[]> {
    return this.planAuditoriaMid.get(`hallazgo-remision/formulacion?plan_mejoramiento_id=${planId}`).pipe(
      map((res: any) => (Array.isArray(res?.Data) ? res.Data : []) as RemitidoFormulacion[]),
      switchMap((remitidos) => this.conNombres(remitidos)),
      catchError((error) => {
        if (!tolerarErrores) throw error;
        console.error('[Remisión de hallazgos] No se pudo consultar el estado de los remitidos:', error);
        return of([] as RemitidoFormulacion[]);
      }),
    );
  }

  /** Remisión vigente (la más reciente) del hallazgo, con los nombres que resuelve el MID; null si no hay */
  remisionVigente(hallazgoId: string): Observable<any | null> {
    return this.planAuditoriaMid
      .get(`hallazgo-remision?query=hallazgo_id:${hallazgoId},activo:true&limit=1&sortby=fecha_creacion&order=desc`)
      .pipe(map((res: any) => (Array.isArray(res?.Data) ? (res.Data[0] ?? null) : null)));
  }

  /**
   * La dependencia destino acepta o rechaza la remisión (#987). El MID valida rol, dependencia, plan editable,
   * que siga pendiente y, al rechazar, el motivo; rechazar devuelve el hallazgo a quien lo remitió.
   */
  responder(hallazgoId: string, aceptada: boolean, observacion: string): Observable<RespuestaRemision> {
    return from(this.userService.getPersonaId()).pipe(
      switchMap((usuarioId) =>
        this.planAuditoriaMid.put(`hallazgo-remision/respuesta/${hallazgoId}`, {
          aceptada,
          observacion: observacion.trim() || undefined,
          usuario_id: usuarioId,
          usuario_rol: this.rolAuditado(),
        } as any)),
      map((res: any) => res?.Data as RespuestaRemision),
    );
  }

  /** La remisión vigente espera la respuesta de la dependencia destino */
  static pendienteDeAceptacion(remitido: RemitidoFormulacion | undefined): boolean {
    return remitido?.estado_remision === 'pendiente';
  }

  /** «2.1 (Oficina X), 3.4 (Oficina Y, sin aceptar)…» de los remitidos aún sin formulación terminada */
  static listaPendientes(remitidos: RemitidoFormulacion[], maximo = 5): string {
    const pendientes = remitidos.filter((r) => !r.formulacion_terminada);
    const lista = pendientes.slice(0, maximo)
      .map((r) => {
        const dependencia = r.dependencia_responsable_nombre || 'otra dependencia';
        const estado = RemisionHallazgosService.pendienteDeAceptacion(r) ? ', sin aceptar' : '';
        return `${r.no_hallazgo ?? ''} (${dependencia}${estado})`.trim();
      })
      .join(', ');
    return pendientes.length > maximo ? `${lista}…` : lista;
  }

  /**
   * Completa el nombre de las dependencias responsables. Oikos no admite `Id__in` con varios ids (responde 404), así que
   * se consulta una por id, en paralelo; si una falla, solo esa queda como «Dependencia N».
   */
  private conNombres(remitidos: RemitidoFormulacion[]): Observable<RemitidoFormulacion[]> {
    const ids = [...new Set(remitidos.flatMap((r) => (r.dependencia_responsable_id ?? []).map(Number)))];
    if (!ids.length) return of(remitidos);
    const consultas = ids.map((id) =>
      this.oikosService.get(`dependencia?query=Id:${id}&limit=1`).pipe(
        map((res: any) => {
          const [d] = Array.isArray(res) ? res : (res?.Data ?? []);
          return [id, d?.Nombre ?? d?.nombre] as [number, string | undefined];
        }),
        catchError(() => of([id, undefined] as [number, string | undefined])),
      ),
    );
    return forkJoin(consultas).pipe(
      map((pares) => new Map<number, string>(pares.filter((p): p is [number, string] => !!p[1]))),
      map((nombres) => remitidos.map((r) => ({
        ...r,
        dependencia_responsable_nombre: (r.dependencia_responsable_id ?? [])
          .map((id) => nombres.get(Number(id)) ?? `Dependencia ${id}`)
          .join(', '),
      }))),
    );
  }
}
