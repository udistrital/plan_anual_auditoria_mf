import { Injectable } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { PlanAnualAuditoriaService } from '../../core/services/plan-anual-auditoria.service';
import { PlanAnualAuditoriaMid } from '../../core/services/plan-anual-auditoria-mid.service';

/** Auditor asignado a una auditoría, tal como se hereda al plan de mejoramiento. */
export interface AuditorDeAuditoria {
  auditor_id: number;
  auditor_nombre: string | null;
  auditor_lider: boolean;
}

/** Quita registros sin auditor, desasignados o repetidos (la tabla puede traer al mismo auditor dos veces). */
export function normalizarAuditoresAuditoria(registros: any[]): AuditorDeAuditoria[] {
  const porId = new Map<number, AuditorDeAuditoria>();
  for (const r of registros ?? []) {
    const id = Number(r?.auditor_id);
    if (!id || r?.asignado === false || r?.activo === false) continue;
    const previo = porId.get(id);
    porId.set(id, {
      auditor_id: id,
      auditor_nombre: previo?.auditor_nombre ?? r?.auditor_nombre ?? null,
      auditor_lider: Boolean(previo?.auditor_lider || r?.auditor_lider),
    });
  }
  return [...porId.values()];
}

/**
 * Herencia de auditores (issue #978): por defecto el plan de mejoramiento queda con los mismos
 * auditores asignados a la auditoría; después se pueden reasignar desde «Asignar Auditor(es)».
 * La herencia es solo el valor inicial: si luego cambian los auditores de la auditoría, el plan no se toca.
 */
@Injectable({ providedIn: 'root' })
export class AuditoresPlanMejoramientoService {
  constructor(
    private readonly planAuditoria: PlanAnualAuditoriaService,
    private readonly planAuditoriaMid: PlanAnualAuditoriaMid,
  ) {}

  /** Auditores asignados a la auditoría, con nombre (MID). */
  async auditoresDeLaAuditoria(auditoriaId: string): Promise<AuditorDeAuditoria[]> {
    if (!auditoriaId) return [];
    const res: any = await firstValueFrom(
      this.planAuditoriaMid.get(`auditor?query=auditoria_id:${auditoriaId},asignado:true,activo:true&limit=0`),
    );
    return normalizarAuditoresAuditoria(res?.Data ?? []);
  }

  /**
   * Asigna al plan los auditores de la auditoría, solo si el plan aún no tiene ninguno: así no
   * duplica registros al repetirse ni deshace una reasignación hecha a mano. Devuelve cuántos
   * auditores se asignaron. Lanza si una consulta falla; los POST que fallan se omiten sin cortar los demás.
   */
  async heredarAuditoresAuditoria(planId: string, auditoriaId: string, asignadoPorId: number | null | undefined): Promise<number> {
    if (!planId || !auditoriaId) return 0;

    const delPlan: any = await firstValueFrom(
      this.planAuditoria.get(`plan-mejoramiento-auditor?query=plan_mejoramiento_id:${planId},activo:true&limit=0`),
    );
    if ((delPlan?.Data ?? []).some((r: any) => r?.auditor_id)) return 0;

    const deAuditoria: any = await firstValueFrom(
      this.planAuditoria.get(`auditor?query=auditoria_id:${auditoriaId},asignado:true,activo:true&limit=0`),
    );
    const auditores = normalizarAuditoresAuditoria(deAuditoria?.Data ?? []);

    const resultados = await Promise.allSettled(
      auditores.map((a) =>
        firstValueFrom(
          this.planAuditoria.post('plan-mejoramiento-auditor', {
            plan_mejoramiento_id: planId,
            auditor_id: a.auditor_id,
            asignado: true,
            asignado_por_id: asignadoPorId != null ? Number(asignadoPorId) : null,
            auditor_lider: a.auditor_lider,
            activo: true,
          }),
        ),
      ),
    );
    const fallidos = resultados.filter((r) => r.status === 'rejected').length;
    if (fallidos) console.warn(`[Plan de mejoramiento] No se pudieron heredar ${fallidos} auditor(es) de la auditoría al plan ${planId}.`);
    return resultados.length - fallidos;
  }
}
