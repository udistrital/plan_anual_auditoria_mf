/**
 * Cargue de evidencias de avance (#980): un archivo por petición, en secuencia. El gestor documental procesa los
 * archivos de una petición en serie y corta cerca de los 30 s, así que subir de a uno mantiene cada petición lejos del
 * límite y deja guardado (y referenciado) lo que ya terminó si el usuario recarga o se cae la conexión.
 */

export type EstadoItemCargue = 'pendiente' | 'subiendo' | 'guardado' | 'error';

export interface ItemCargue {
  archivo: File;
  nombre: string;
  estado: EstadoItemCargue;
  /** Motivo del último fallo, para mostrarlo al usuario. */
  error?: string;
  /** El documento ya estaba guardado en la acción (se detectó al reintentar): no se vuelve a subir. */
  yaExistia?: boolean;
}

export interface EstadoCargue {
  items: ItemCargue[];
  enCurso: boolean;
  /** Identifica la carga: todos sus archivos (y sus reintentos) lo llevan en los metadatos, para agruparlos en la lista. */
  cargaId: string;
  /** Cuándo se eligieron los archivos (ISO). */
  fechaCarga: string;
}

function nuevoIdCarga(): string {
  const aleatorio = globalThis.crypto?.randomUUID?.();
  return aleatorio ?? `carga-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}

export function crearEstadoCargue(documentos: { archivo: File; nombre: string }[], ahora = new Date()): EstadoCargue {
  return {
    items: documentos.map((d) => ({ archivo: d.archivo, nombre: d.nombre, estado: 'pendiente' as const })),
    enCurso: false,
    cargaId: nuevoIdCarga(),
    fechaCarga: ahora.toISOString(),
  };
}

/** Metadatos que identifican a qué carga pertenece un archivo y de cuántos constaba. */
export function metadatosDeCarga(estado: EstadoCargue): { carga_id: string; fecha_carga: string; total_carga: number } {
  return { carga_id: estado.cargaId, fecha_carga: estado.fechaCarga, total_carga: estado.items.length };
}

export interface GrupoCarga<T> {
  /** Único dentro de la página (una misma carga no se repite, pero «sin carga» sí puede aparecer más de una vez). */
  clave: string;
  cargaId: string | null;
  fecha: Date | null;
  /** Cuántos archivos tenía la carga completa (puede ser más de los que caben en esta página). */
  totalCarga: number | null;
  items: { documento: T; indice: number }[];
}

/**
 * Agrupa los documentos de la página por carga, conservando el orden (más recientes primero). Los guardados antes de
 * que existiera la carga no traen `carga_id` y quedan en grupos «sin carga».
 */
export function agruparPorCarga<T extends { metadatos?: Record<string, any> }>(documentos: T[]): GrupoCarga<T>[] {
  const grupos: GrupoCarga<T>[] = [];
  documentos.forEach((documento, indice) => {
    const cargaId = documento.metadatos?.['carga_id'] ? String(documento.metadatos['carga_id']) : null;
    const ultimo = grupos[grupos.length - 1];
    if (ultimo && ultimo.cargaId === cargaId) {
      ultimo.items.push({ documento, indice });
      return;
    }
    const fecha = cargaId && documento.metadatos?.['fecha_carga'] ? new Date(documento.metadatos['fecha_carga']) : null;
    const total = Number(documento.metadatos?.['total_carga']);
    grupos.push({
      clave: `${cargaId ?? 'sin-carga'}#${grupos.length}`,
      cargaId,
      fecha: fecha && !Number.isNaN(fecha.getTime()) ? fecha : null,
      totalCarga: cargaId && Number.isFinite(total) && total > 0 ? total : null,
      items: [{ documento, indice }],
    });
  });
  return grupos;
}

/**
 * Sube cada archivo pendiente o fallido, uno tras otro. Un fallo no detiene a los demás. `existe` permite saltar los
 * que ya están guardados (al reintentar, para no duplicar un archivo que sí llegó aunque la respuesta se perdiera).
 */
export async function subirEnSecuencia(
  estado: EstadoCargue,
  subirUno: (item: ItemCargue) => Promise<void>,
  opciones: { existe?: (item: ItemCargue) => boolean; alCambiar?: () => void } = {},
): Promise<void> {
  if (estado.enCurso) return;
  estado.enCurso = true;
  const avisar = () => opciones.alCambiar?.();
  try {
    for (const item of estado.items) {
      if (item.estado === 'guardado') continue;
      if (opciones.existe?.(item)) {
        item.estado = 'guardado';
        item.yaExistia = true;
        item.error = undefined;
        avisar();
        continue;
      }
      item.estado = 'subiendo';
      item.error = undefined;
      avisar();
      try {
        await subirUno(item);
        item.estado = 'guardado';
      } catch (error: any) {
        item.estado = 'error';
        item.error = mensajeDeError(error);
      }
      avisar();
    }
  } finally {
    estado.enCurso = false;
    avisar();
  }
}

/** El auditor bloqueó el cargue mientras la pantalla estaba abierta (se detecta justo antes de subir cada archivo). */
export class CargueBloqueadoError extends Error {
  constructor() {
    super('El cargue está bloqueado');
    this.name = 'CargueBloqueadoError';
  }
}

export function mensajeDeError(error: any): string {
  if (error instanceof CargueBloqueadoError) return 'El cargue fue bloqueado por el auditor; el archivo no se guardó.';
  const estado = error?.status;
  // `HttpErrorManager` convierte el estado 0 (sin respuesta) en el texto 'Error'
  if (estado === 0 || estado === 'Error') return 'Se perdió la conexión con el gestor documental.';
  if (estado === 413) return 'El archivo es demasiado pesado para el gestor documental.';
  if (estado === 500 || estado === 502 || estado === 504) return 'El gestor documental tardó demasiado o no respondió.';
  if (estado === 400) return 'El gestor documental rechazó el archivo.';
  return 'No se pudo guardar el archivo.';
}

export function resumenCargue(estado: EstadoCargue): { total: number; guardados: number; fallidos: number; pendientes: number } {
  const guardados = estado.items.filter((i) => i.estado === 'guardado').length;
  const fallidos = estado.items.filter((i) => i.estado === 'error').length;
  return { total: estado.items.length, guardados, fallidos, pendientes: estado.items.length - guardados - fallidos };
}

export function textoResumenCargue(estado: EstadoCargue): string {
  const { total, guardados, fallidos } = resumenCargue(estado);
  if (!fallidos) return `Se guardaron ${guardados} de ${total} archivos.`;
  const noGuardados = fallidos === 1 ? '1 no se pudo guardar' : `${fallidos} no se pudieron guardar`;
  return `Se guardaron ${guardados} de ${total} archivos. ${noGuardados}; puede reintentarlos.`;
}
