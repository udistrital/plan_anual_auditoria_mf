import { Injectable } from '@angular/core';
import { firstValueFrom, lastValueFrom, timeout } from 'rxjs';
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
  nombresDeDependencias,
  NOTIFICACIONES_PLAN,
  REFERENCIA_TIPO_PLAN_MEJORAMIENTO,
  unirCorreos,
} from '../utils/notificaciones-plan-mejoramiento.utilidades';

/** Tiempo máximo para identificar a quien envía; después se usa su rol como nombre. */
const TIEMPO_MAXIMO_REMITENTE_MS = 8000;

export interface EntradaNotificacionPlan {
  evento: EventoNotificacionPlan;
  /** Plan de mejoramiento al que corresponde el evento (referencia de la bitácora). */
  planId: string;
  auditoriaId: string;
  /** Rol de quien ejecuta la acción (`environment.ROL.*`); sirve de nombre si Terceros no lo identifica. */
  rol?: string | null;
  /** `rechazo_plan`: observaciones del auditor. */
  observaciones?: string;
  /** `aprobacion_informe_final`: fecha límite de formulación del plan. */
  fechaLimite?: Date;
}

/**
 * Notificaciones del flujo del Plan de Mejoramiento (#959). Se llama **después** de que el cambio de estado
 * fue exitoso y nunca interrumpe el flujo: cualquier error se registra con `console.warn`.
 *
 * Cada evento usa su plantilla propia de SES (`SISIFO_PM_*`), definida con sus variables en `NOTIFICACIONES_PLAN`.
 * Usa el interruptor `NOTIFICACIONES_HABILITADAS` de `NotificacionesService`: apagado, no envía nada y
 * muestra el payload en consola, igual que las demás notificaciones del MF.
 */
@Injectable({ providedIn: 'root' })
export class NotificacionesPlanMejoramientoService {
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
    const { evento, planId, auditoriaId } = entrada;
    const definicion = NOTIFICACIONES_PLAN[evento];
    const audiencia = definicion.audiencia;

    const [auditoriaRes, remitente]: [any, any] = await Promise.all([
      firstValueFrom(this.planAuditoriaMid.get(`auditoria/${auditoriaId}`)),
      // El nombre de quien envía es accesorio: si Terceros tarda, se usa el rol y el correo sale igual
      firstValueFrom(this.tercerosService.getAuthenticatedUserTerceroIdentification().pipe(timeout(TIEMPO_MAXIMO_REMITENTE_MS))).catch(() => null),
    ]);
    const auditoria = auditoriaRes?.Data;

    const [correosDependencia, correosEjecutores, correosAuditores] = await Promise.all([
      audiencia.dependencias ? correosDeDependencias(auditoria?.datos_dependencias) : [],
      audiencia.ejecutores ? this.correosEjecutores(planId, auditoria?.datos_dependencias) : [],
      audiencia.auditores ? this.correosAuditores(audiencia.auditores, planId, auditoriaId) : [],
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

    const contexto: ContextoPlantillaPlan = {
      auditCode: codigoAuditoria(auditoria),
      auditName: auditoria?.titulo ?? '',
      planCode: codigoAuditoria(auditoria),
      dependencyName: nombresDeDependencias(auditoria?.datos_dependencias),
      auditorName: remitente?.NombreCompleto ?? etiquetaRolRemitente(entrada.rol),
      reviewComments: entrada.observaciones ?? '',
      businessDays: String(environment.DIAS_FORMULACION_PLAN),
      dueDate: entrada.fechaLimite ? formatearFechaBogota(entrada.fechaLimite, true) : '',
    };
    const variables = definicion.variables(contexto);

    // Con las notificaciones deshabilitadas el servicio no emite nada: no hay respuesta ni bitácora.
    const respuesta: any = await lastValueFrom(
      this.notificacionesService.enviarNotificacionPlantilla(destinatarios, definicion.plantilla, variables),
      { defaultValue: null },
    );
    if (respuesta?.Status == 200) {
      this.registrar(entrada, definicion.plantilla, definicion.tipoNotificacion, destinatarios, variables);
    }
  }

  /** Correos de los auditores: del plan, o de la auditoría cuando el plan aún no tiene auditores. */
  private async correosAuditores(fuente: 'auditoria' | 'plan', planId: string, auditoriaId: string): Promise<string[]> {
    const respuesta: any =
      fuente === 'plan'
        ? await firstValueFrom(
            this.planAuditoriaMid.get(`plan-mejoramiento-auditor?query=plan_mejoramiento_id:${planId},activo:true&limit=0`),
          )
        : await firstValueFrom(
            this.planAuditoria.get(`auditor?query=auditoria_id:${auditoriaId},asignado:true,activo:true&limit=0`),
          );
    const ids = (respuesta?.Data ?? []).filter((a: any) => a?.asignado !== false).map((a: any) => a.auditor_id);
    return this.correosDeTerceros(ids);
  }

  /** Correos de los ejecutores que cada dependencia auditada asignó a este plan. */
  private async correosEjecutores(planId: string, datosDependencias: any[] | undefined): Promise<string[]> {
    const idsDependencias = [...new Set((datosDependencias ?? []).map((d) => Number(d?.dependencia_id)).filter(Boolean))];
    const porDependencia = await Promise.all(
      idsDependencias.map((dependenciaId) =>
        firstValueFrom(this.planAuditoria.planilla(`ejecutor-dependencia/dependencia/${dependenciaId}/planes`)).catch(() => null),
      ),
    );
    const usuarios = porDependencia.flatMap((res: any) =>
      ((res?.Data ?? []) as any[])
        .filter((plan) => plan?.plan_mejoramiento_id === planId)
        .flatMap((plan) => (plan?.ejecutores ?? []) as any[])
        .map((ejecutor) => ejecutor?.usuario_id),
    );
    return this.correosDeTerceros(usuarios);
  }

  private async correosDeTerceros(ids: Array<number | null | undefined>): Promise<string[]> {
    const unicos = [...new Set(ids.filter((id): id is number => id != null))];
    const terceros = await Promise.all(
      unicos.map((id) => firstValueFrom(this.tercerosService.getTerceroById(id)).catch(() => null)),
    );
    return unirCorreos(terceros.map((t: any) => t?.UsuarioWSO2));
  }

  private registrar(
    entrada: EntradaNotificacionPlan,
    plantilla: string,
    tipoNotificacion: string,
    destinatarios: DestinatariosEmail,
    variables: Record<string, string>,
  ): void {
    this.registroService
      .post({
        plantilla,
        fecha_envio: new Date(),
        metadato: {
          ...variables,
          tipo_notificacion: tipoNotificacion,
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
