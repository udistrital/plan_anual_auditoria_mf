import { Injectable } from '@angular/core';
import { firstValueFrom, lastValueFrom, Observable, timeout } from 'rxjs';
import { environment } from '../../../environments/environment';
import { PlanAnualAuditoriaService } from '../../core/services/plan-anual-auditoria.service';
import { PlanAnualAuditoriaMid } from '../../core/services/plan-anual-auditoria-mid.service';
import { NotificacionRegistroCrudService } from '../../core/services/notificacion-registro-crud.service';
import { DestinatariosEmail, NotificacionesService } from './notificaciones.service';
import { TercerosService } from './terceros.service';
import {
  codigoAuditoria,
  ContextoPlantillaPlan,
  correosDeDependencias,
  etiquetaRolRemitente,
  EventoNotificacionPlan,
  formatearFechaBogota,
  mismoDiaBogota,
  mismosCorreos,
  nombresDeDependencias,
  NOTIFICACIONES_PLAN,
  REFERENCIA_TIPO_PLAN_MEJORAMIENTO,
  unirCorreos,
} from '../utils/notificaciones-plan-mejoramiento.utilidades';

/** Tiempo máximo para identificar a quien envía; después se usa su rol como nombre. */
const TIEMPO_MAXIMO_REMITENTE_MS = 8000;

/** Tiempo máximo de cada consulta: una que se cuelga no deja el aviso (ni su reserva en memoria) esperando para siempre. */
const TIEMPO_MAXIMO_CONSULTA_MS = 15000;

export interface EntradaNotificacionPlan {
  evento: EventoNotificacionPlan;
  /** Plan de mejoramiento al que corresponde el evento (referencia de la bitácora). */
  planId: string;
  /** Si no se conoce, se toma del plan. */
  auditoriaId?: string;
  /** Rol de quien ejecuta la acción (`environment.ROL.*`); sirve de nombre si Terceros no lo identifica. */
  rol?: string | null;

  // ── Destinatarios acotados (reemplazan a los de la audiencia del evento) ──
  /** Solo estas dependencias (p. ej. la de apoyo vinculada o la destino de una remisión). */
  dependenciaIds?: number[];
  /** Solo estos auditores (ids de tercero). */
  auditorIds?: number[];
  /** `auditor_asignado`: no avisar a quienes ya están asignados a la auditoría. */
  excluirAuditoresDeLaAuditoria?: boolean;
  /** Solo estos ejecutores (ids de tercero). */
  ejecutorUsuarioIds?: number[];
  /** Eventos por acción: acción de la que se toman las dependencias responsables. */
  accionId?: string;

  // ── Datos del mensaje ──
  /** `rechazo_plan`: observaciones del auditor. */
  observaciones?: string;
  /** `aprobacion_informe_final`: fecha límite de formulación del plan. */
  fechaLimite?: Date;
  /** Eventos por acción: número de la acción y del hallazgo. */
  accionCode?: string;
  findingNumber?: string;
  /** `dependencia_apoyo`: nombre de la dependencia vinculada. */
  supportDependencyName?: string;
  /** `remitido_terminado`: dependencia destino que terminó la formulación del hallazgo remitido. */
  destinationDependencyName?: string;
  /** `calificacion_registrada`: calificación de la acción (0 a 100). */
  calificacion?: number;
  /** `inicio_plan_modificado`: inicio del plan antes y después. */
  fechaAnterior?: Date | string;
  fechaNueva?: Date | string;
}

/**
 * Notificaciones del flujo del Plan de Mejoramiento (#959). Se llama **después** de que el cambio de estado
 * fue exitoso y nunca interrumpe el flujo: cualquier error se registra con `console.warn`.
 *
 * Cada evento usa su plantilla propia de SES (`SISIFO_PM_*`), definida con sus variables en `NOTIFICACIONES_PLAN`.
 * Manda el interruptor general `NOTIFICACIONES_HABILITADAS` (de `NotificacionesService`: apagado no envía nada y deja
 * el payload en consola). Solo las que se disparan por acción tienen además `NOTIFICACIONES_POR_ACCION_HABILITADAS`
 * para apagarlas rápido, porque pueden generar muchos correos.
 */
@Injectable({ providedIn: 'root' })
export class NotificacionesPlanMejoramientoService {
  /**
   * Notificaciones por acción ya reservadas en esta sesión (plan, tipo, acción, día y destinatarios). La bitácora solo se escribe
   * cuando el envío termina, así que sin esto dos avisos seguidos pasarían la consulta de la bitácora antes de que el primero se registre.
   */
  private readonly enviadasEnSesion = new Set<string>();

  /** Consulta imprescindible: si falla o tarda demasiado el aviso no sale (y `notificar` lo registra en consola). */
  private esperar<T>(consulta: Observable<T>): Promise<T> {
    return firstValueFrom(consulta.pipe(timeout(TIEMPO_MAXIMO_CONSULTA_MS)));
  }

  /** Consulta accesoria: si falla o tarda demasiado se sigue sin ese dato. */
  private opcional<T>(consulta: Observable<T>): Promise<T | null> {
    return this.esperar(consulta).catch(() => null);
  }

  constructor(
    private readonly planAuditoriaMid: PlanAnualAuditoriaMid,
    private readonly planAuditoria: PlanAnualAuditoriaService,
    private readonly tercerosService: TercerosService,
    private readonly notificacionesService: NotificacionesService,
    private readonly registroService: NotificacionRegistroCrudService,
  ) {}

  async notificar(entrada: EntradaNotificacionPlan): Promise<void> {
    try {
      await this.enviar(entrada);
    } catch (error) {
      console.warn(`[Notificaciones plan de mejoramiento] No se pudo notificar «${entrada.evento}»:`, error);
    }
  }

  private async enviar(entrada: EntradaNotificacionPlan): Promise<void> {
    const { evento, planId } = entrada;
    const definicion = NOTIFICACIONES_PLAN[evento];
    if (definicion.porAccion && !environment.NOTIFICACIONES_POR_ACCION_HABILITADAS) {
      console.debug(`[Notificaciones plan de mejoramiento] «${evento}» es por acción y está desactivada (NOTIFICACIONES_POR_ACCION_HABILITADAS): no se envía.`);
      return;
    }
    const audiencia = definicion.audiencia;

    const auditoriaId = entrada.auditoriaId ?? (await this.auditoriaDelPlan(planId));
    if (!auditoriaId) {
      console.warn(`[Notificaciones plan de mejoramiento] «${evento}»: no se encontró la auditoría del plan ${planId}: no se envía.`);
      return;
    }
    const [auditoriaRes, remitente]: [any, any] = await Promise.all([
      this.esperar(this.planAuditoriaMid.get(`auditoria/${auditoriaId}`)),
      // El nombre de quien envía es accesorio: si Terceros tarda, se usa el rol y el correo sale igual
      firstValueFrom(this.tercerosService.getAuthenticatedUserTerceroIdentification().pipe(timeout(TIEMPO_MAXIMO_REMITENTE_MS))).catch(() => null),
    ]);
    const auditoria = auditoriaRes?.Data;
    const datosDependencias: any[] = auditoria?.datos_dependencias ?? [];

    // Dependencias a las que va el evento: las acotadas, las de la acción o todas las auditadas
    const idsDependencias = await this.dependenciasDestino(entrada, audiencia.dependencias, datosDependencias);

    // Si falla la consulta de un grupo (p. ej. los auditores) los demás destinatarios igual reciben el aviso
    const sinFallar = (grupo: string) => (error: unknown): string[] => {
      console.warn(`[Notificaciones plan de mejoramiento] «${evento}»: no se pudieron obtener los correos de ${grupo}:`, error);
      return [];
    };
    const [correosDependencia, correosEjecutores, correosAuditores] = await Promise.all([
      audiencia.dependencias ? this.correosDeDependenciasPorId(idsDependencias, datosDependencias, !entrada.dependenciaIds && audiencia.dependencias === true).catch(sinFallar('las dependencias')) : [],
      audiencia.ejecutores ? this.correosEjecutores(entrada, idsDependencias, datosDependencias).catch(sinFallar('los ejecutores')) : [],
      audiencia.auditores || entrada.auditorIds ? this.correosAuditores(entrada, audiencia.auditores || 'plan', auditoriaId).catch(sinFallar('los auditores')) : [],
    ]);

    const fijos = environment.NOTIFICACION_PLAN_MEJORAMIENTO_DESTINATARIOS;
    const destinatarios: DestinatariosEmail = {
      ToAddresses: unirCorreos(correosDependencia, correosEjecutores, correosAuditores, fijos.ToAddresses),
      CcAddresses: unirCorreos(fijos.CcAddresses),
      BccAddresses: unirCorreos(fijos.BccAddresses),
    };
    if (destinatarios.ToAddresses.length === 0) {
      console.warn(`[Notificaciones plan de mejoramiento] «${evento}» sin destinatarios: no se envía.`);
      return;
    }

    let reserva: string | null = null;
    if (definicion.porAccion) {
      const clave = [planId, definicion.tipoNotificacion, entrada.accionId ?? '', formatearFechaBogota(new Date()), [...destinatarios.ToAddresses].map((c) => c.toLowerCase()).sort().join(',')].join('|');
      // La reserva va antes de cualquier espera para que dos llamadas casi simultáneas no pasen las dos
      const yaReservada = this.enviadasEnSesion.has(clave);
      this.enviadasEnSesion.add(clave);
      if (yaReservada || (await this.yaSalioHoy(planId, definicion.tipoNotificacion, destinatarios.ToAddresses, entrada.accionId))) {
        console.debug(`[Notificaciones plan de mejoramiento] «${evento}» ya salió hoy para esta acción y estos destinatarios: no se repite.`);
        return;
      }
      reserva = clave;
    }

    const contexto: ContextoPlantillaPlan = {
      auditCode: codigoAuditoria(auditoria),
      auditName: auditoria?.titulo ?? '',
      dependencyName: nombresDeDependencias(datosDependencias),
      accionCode: entrada.accionCode ?? '',
      findingNumber: entrada.findingNumber ?? '',
      supportDependencyName: entrada.supportDependencyName ?? '',
      destinationDependencyName: entrada.destinationDependencyName ?? '',
      compliancePercentage: entrada.calificacion != null ? String(entrada.calificacion) : '',
      oldDate: this.fechaLarga(entrada.fechaAnterior),
      newDate: this.fechaLarga(entrada.fechaNueva),
      auditorName: remitente?.NombreCompleto ?? etiquetaRolRemitente(entrada.rol),
      reviewComments: entrada.observaciones ?? '',
      businessDays: String(environment.DIAS_FORMULACION_PLAN),
      dueDate: this.fechaLarga(entrada.fechaLimite),
    };
    const variables = definicion.variables(contexto);

    // Con las notificaciones deshabilitadas el servicio no emite nada: no hay respuesta ni bitácora.
    // Si el envío no salió (deshabilitado, sin respuesta 200 o con error) se libera la reserva para poder reintentar
    const respuesta: any = await lastValueFrom(
      this.notificacionesService.enviarNotificacionPlantilla(destinatarios, definicion.plantilla, variables),
      { defaultValue: null },
    ).catch((error) => {
      if (reserva) this.enviadasEnSesion.delete(reserva);
      // Un envío que falla queda en la bitácora para saber qué aviso faltó y poder reenviarlo
      this.registrar(entrada, definicion.plantilla, definicion.tipoNotificacion, destinatarios, variables, 'fallido', error);
      throw error;
    });
    if (respuesta?.Status == 200) {
      this.registrar(entrada, definicion.plantilla, definicion.tipoNotificacion, destinatarios, variables, 'enviado');
    } else {
      if (reserva) this.enviadasEnSesion.delete(reserva);
      // Con las notificaciones deshabilitadas no hay respuesta y no se registra nada; una respuesta que no es 200 sí es un fallo
      if (respuesta) this.registrar(entrada, definicion.plantilla, definicion.tipoNotificacion, destinatarios, variables, 'fallido', respuesta);
    }
  }

  private fechaLarga(fecha: Date | string | undefined): string {
    return fecha ? formatearFechaBogota(new Date(fecha), true) : '';
  }

  private async auditoriaDelPlan(planId: string): Promise<string> {
    const plan: any = await this.esperar(this.planAuditoria.get(`plan-mejoramiento/${planId}`));
    return plan?.Data?.auditoria_id;
  }

  /** Ids de las dependencias a las que va el evento (vacío cuando solo importan las auditadas por defecto). */
  private async dependenciasDestino(
    entrada: EntradaNotificacionPlan,
    modo: boolean | 'accion',
    datosDependencias: any[],
  ): Promise<number[]> {
    // Un arreglo acotado vacío (o con ids inválidos) significa «ninguna», no «todas las de la auditoría»
    if (entrada.dependenciaIds) return [...new Set(entrada.dependenciaIds.map(Number).filter(Boolean))];
    if (modo === 'accion' && entrada.accionId) {
      const res: any = await this.opcional(
        this.planAuditoria.get(`responsable-accion?query=accion_mejora_id:${entrada.accionId},activo:true&limit=0`),
      );
      return [...new Set<number>((res?.Data ?? []).map((r: any) => Number(r?.dependencia_id)).filter(Boolean))];
    }
    return [...new Set(datosDependencias.map((d) => Number(d?.dependencia_id)).filter(Boolean))];
  }

  /**
   * Correos de jefes y asistentes. Las dependencias que ya vienen en los datos de la auditoría usan esos correos
   * (incluido el de la dependencia y el complementario); las demás se consultan en Terceros por dependencia y cargo.
   */
  private async correosDeDependenciasPorId(ids: number[], datosDependencias: any[], todasLasAuditadas: boolean): Promise<string[]> {
    if (todasLasAuditadas) return correosDeDependencias(datosDependencias);
    const listas = await Promise.all(
      ids.map(async (id) => {
        const conocida = datosDependencias.filter((d) => Number(d?.dependencia_id) === id);
        if (conocida.length) return correosDeDependencias(conocida);
        return this.opcional(this.tercerosService.getCorreosDependencia(id)).then((correos) => correos ?? ([] as string[]));
      }),
    );
    return unirCorreos(...listas);
  }

  /** Correos de los auditores: los acotados, los del plan, o los de la auditoría cuando el plan aún no tiene auditores. */
  private async correosAuditores(entrada: EntradaNotificacionPlan, fuente: 'auditoria' | 'plan', auditoriaId: string): Promise<string[]> {
    let ids: number[];
    if (entrada.auditorIds) {
      ids = entrada.auditorIds;
    } else {
      const respuesta: any =
        fuente === 'plan'
          ? await this.esperar(
              this.planAuditoriaMid.get(`plan-mejoramiento-auditor?query=plan_mejoramiento_id:${entrada.planId},activo:true&limit=0`),
            )
          : await this.esperar(
              this.planAuditoria.get(`auditor?query=auditoria_id:${auditoriaId},asignado:true,activo:true&limit=0`),
            );
      ids = (respuesta?.Data ?? []).filter((a: any) => a?.asignado !== false).map((a: any) => a.auditor_id);
    }
    if (entrada.excluirAuditoresDeLaAuditoria) {
      const deLaAuditoria: any = await this.opcional(
        this.planAuditoria.get(`auditor?query=auditoria_id:${auditoriaId},asignado:true,activo:true&limit=0`),
      );
      const yaAsignados = new Set<number>((deLaAuditoria?.Data ?? []).map((a: any) => Number(a?.auditor_id)));
      ids = ids.filter((id) => !yaAsignados.has(Number(id)));
    }
    return this.correosDeTerceros(ids);
  }

  /** Correos de los ejecutores: los acotados o los que las dependencias asignaron a este plan. */
  private async correosEjecutores(entrada: EntradaNotificacionPlan, idsDependencias: number[], datosDependencias: any[]): Promise<string[]> {
    if (entrada.ejecutorUsuarioIds) return this.correosDeTerceros(entrada.ejecutorUsuarioIds);
    const dependencias = idsDependencias.length ? idsDependencias : datosDependencias.map((d) => Number(d?.dependencia_id)).filter(Boolean);
    const porDependencia = await Promise.all(
      [...new Set(dependencias)].map((dependenciaId) =>
        this.opcional(this.planAuditoria.planilla(`ejecutor-dependencia/dependencia/planes/${dependenciaId}`)),
      ),
    );
    const usuarios = porDependencia.flatMap((res: any) =>
      ((res?.Data ?? []) as any[])
        .filter((plan) => plan?.plan_mejoramiento_id === entrada.planId)
        .flatMap((plan) => (plan?.ejecutores ?? []) as any[])
        .map((ejecutor) => ejecutor?.usuario_id),
    );
    return this.correosDeTerceros(usuarios);
  }

  private async correosDeTerceros(ids: Array<number | null | undefined>): Promise<string[]> {
    const unicos = [...new Set(ids.filter((id): id is number => id != null))];
    const terceros = await Promise.all(
      unicos.map((id) => this.opcional(this.tercerosService.getTerceroById(id))),
    );
    return unirCorreos(terceros.map((t: any) => t?.UsuarioWSO2));
  }

  /**
   * ¿Ya hay en la bitácora de este plan una notificación igual (mismo tipo, misma acción y mismos destinatarios) de hoy?
   * Los envíos fallidos no cuentan: ese aviso sí debe poder repetirse.
   */
  private async yaSalioHoy(planId: string, tipoNotificacion: string, destinatarios: string[], accionId?: string): Promise<boolean> {
    const res: any = await this.opcional(
      this.planAuditoria.get(`notificacion?query=referencia_id:${planId}&sortby=fecha_envio&order=desc&limit=50`),
    );
    const hoy = new Date();
    return ((res?.Data ?? []) as any[]).some(
      (n) =>
        n?.metadato?.estado_envio !== 'fallido' &&
        (!accionId || n?.metadato?.accion_id === accionId) &&
        n?.metadato?.tipo_notificacion === tipoNotificacion &&
        mismoDiaBogota(new Date(n?.fecha_envio), hoy) &&
        mismosCorreos(n?.metadato?.destinatarios_to ?? [], destinatarios),
    );
  }

  private textoDelError(error: unknown): string {
    const texto = (error as any)?.message ?? (error as any)?.Message ?? (typeof error === 'string' ? error : JSON.stringify(error ?? ''));
    return String(texto).slice(0, 500);
  }

  private registrar(
    entrada: EntradaNotificacionPlan,
    plantilla: string,
    tipoNotificacion: string,
    destinatarios: DestinatariosEmail,
    variables: Record<string, string>,
    estadoEnvio: 'enviado' | 'fallido',
    error?: unknown,
  ): void {
    this.registroService
      .post({
        plantilla,
        fecha_envio: new Date(),
        metadato: {
          ...variables,
          tipo_notificacion: tipoNotificacion,
          estado_envio: estadoEnvio,
          ...(entrada.accionId ? { accion_id: entrada.accionId } : {}),
          ...(estadoEnvio === 'fallido' ? { error: this.textoDelError(error) } : {}),
          destinatarios_to: destinatarios.ToAddresses,
          destinatarios_cc: destinatarios.CcAddresses ?? [],
          destinatarios_bcc: destinatarios.BccAddresses ?? [],
        },
        referencia_id: entrada.planId,
        referencia_tipo: REFERENCIA_TIPO_PLAN_MEJORAMIENTO,
      })
      .subscribe({
        next: (res) => console.debug('[Notificaciones plan de mejoramiento] Registro guardado:', res),
        error: (err) => console.warn('[Notificaciones plan de mejoramiento] Error guardando el registro:', err),
      });
  }
}
