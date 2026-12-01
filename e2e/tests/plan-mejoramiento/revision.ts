/**
 * Datos de los escenarios de la revisión del plan por el auditor (ver specs/revision-plan-mejoramiento.plan.md).
 * Se usa el plan existente de AUDITORIA_FORMULACION y se simula (simularGet) el estado del plan y el de sus acciones:
 * en pruebas no hay un plan en revisión con acciones en cada combinación. Las escrituras siguen bloqueadas (@lectura).
 */
import { expect, type Page } from '@playwright/test';

/** AUDITORIA_ESTADO.PLAN_MEJORAMIENTO.REVISION_PLAN_MEJORAMIENTO_AUDITOR del environment de pruebas. */
export const ESTADO_REVISION = Number(process.env['E2E_ESTADO_REVISION'] || 7083);
/** AUDITORIA_ESTADO.PLAN_MEJORAMIENTO.RECHAZADO_PLAN_MEJORAMIENTO del environment de pruebas. */
export const ESTADO_RECHAZADO = Number(process.env['E2E_ESTADO_RECHAZADO'] || 7085);

/** ACCION_MEJORA_ESTADOS del environment de pruebas. */
export const ACCION = {
  PENDIENTE: Number(process.env['E2E_ACCION_PENDIENTE'] || 7160),
  APROBADA: Number(process.env['E2E_ACCION_APROBADA'] || 7161),
  RECHAZADA: Number(process.env['E2E_ACCION_RECHAZADA'] || 7163),
} as const;

/** Consulta de las acciones del plan: la liviana (fields=estado_id) y la de la tabla (por hallazgos de la página). */
export const GET_ACCIONES = /\/accion-mejora\?query=plan_mejoramiento_id/;

/** Plan de la auditoría en el estado indicado (transformador para `simularGet(GET_PLAN, …)`). */
export const planEn = (estado: number) => (data: any) =>
  Array.isArray(data) ? data.map((plan) => ({ ...plan, estado_id: estado })) : data;

/** Plan en revisión del auditor. */
export const planEnRevision = planEn(ESTADO_REVISION);

/**
 * Acciones del plan con estos estados, en ese orden y repitiendo el último si hay más acciones que estados:
 * `accionesConEstado(ACCION.APROBADA)` las deja todas conformes. Sin argumentos devuelve el plan sin acciones.
 */
export const accionesConEstado =
  (...estados: number[]) =>
  (data: any) =>
    Array.isArray(data) && estados.length
      ? data.map((accion, i) => ({ ...accion, estado_id: estados[Math.min(i, estados.length - 1)] }))
      : [];

/** Deja sin acciones el plan (para el caso del plan vacío). */
export const sinAcciones = () => [];

/** Texto «N» de un contador del dictamen («Conformes: 3») dentro de la barra de avance. */
export async function leerContador(page: Page, etiqueta: 'Conformes' | 'No conformes' | 'Sin revisar'): Promise<number> {
  const contador = page.locator('.contadores .contador').filter({ hasText: new RegExp(`^\\s*${etiqueta}:`) });
  await expect(contador).toBeVisible();
  return Number((await contador.locator('b').innerText()).trim());
}
