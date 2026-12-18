import { environment } from '../../../environments/environment';

/** Validación de los archivos de evidencia de avance (#980). Los límites viven en `environment.EVIDENCIAS_CARGUE`. */

export interface ErrorArchivoEvidencia {
  nombre: string;
  motivo: string;
}

export interface ResultadoValidacionEvidencias<T extends { name: string; size: number }> {
  validos: T[];
  errores: ErrorArchivoEvidencia[];
}

export function extensionDe(nombre: string): string {
  const posicion = nombre.lastIndexOf('.');
  return posicion < 0 ? '' : nombre.slice(posicion + 1).toLowerCase();
}

/** Texto para mensajes y para el atributo `accept` del selector (`.pdf,.xlsx,...`). */
export function extensionesPermitidasTexto(): string {
  return environment.EVIDENCIAS_CARGUE.EXTENSIONES.join(', ');
}

export function atributoAccept(): string {
  return environment.EVIDENCIAS_CARGUE.EXTENSIONES.map((e) => `.${e}`).join(',');
}

/** Recorta el nombre al máximo permitido conservando la extensión. */
export function nombreAcotado(nombre: string): string {
  const maximo = environment.EVIDENCIAS_CARGUE.LONGITUD_MAXIMA_NOMBRE;
  if (nombre.length <= maximo) return nombre;
  const extension = extensionDe(nombre);
  const sufijo = extension ? `.${extension}` : '';
  return nombre.slice(0, Math.max(1, maximo - sufijo.length)) + sufijo;
}

/**
 * Separa los archivos que se pueden subir de los que no, con el motivo de cada rechazo.
 * `yaSeleccionados` cuenta los archivos que ya están en la lista de la carga actual.
 */
export function validarEvidencias<T extends { name: string; size: number }>(
  archivos: T[],
  yaSeleccionados = 0,
): ResultadoValidacionEvidencias<T> {
  const { EXTENSIONES, TAMANO_MAXIMO_MB, TAMANO_MINIMO_BYTES, MAX_ARCHIVOS } = environment.EVIDENCIAS_CARGUE;
  const maximoBytes = TAMANO_MAXIMO_MB * 1024 * 1024;
  const validos: T[] = [];
  const errores: ErrorArchivoEvidencia[] = [];

  for (const archivo of archivos) {
    const motivo = motivoDeRechazo(archivo, EXTENSIONES, maximoBytes, TAMANO_MAXIMO_MB, TAMANO_MINIMO_BYTES);
    if (motivo) {
      errores.push({ nombre: archivo.name, motivo });
    } else if (yaSeleccionados + validos.length >= MAX_ARCHIVOS) {
      errores.push({ nombre: archivo.name, motivo: `Supera el máximo de ${MAX_ARCHIVOS} archivos por carga` });
    } else {
      validos.push(archivo);
    }
  }
  return { validos, errores };
}

function motivoDeRechazo(
  archivo: { name: string; size: number },
  extensiones: readonly string[],
  maximoBytes: number,
  maximoMb: number,
  minimoBytes: number,
): string | null {
  if (!extensiones.includes(extensionDe(archivo.name))) {
    return `Formato no permitido (solo ${extensiones.join(', ')})`;
  }
  if (archivo.size > maximoBytes) {
    return `Pesa más de ${maximoMb} MB`;
  }
  if (archivo.size < minimoBytes) {
    return 'Es demasiado pequeño o está vacío (menos de 1 KB)';
  }
  return null;
}

/**
 * Suma archivos recién elegidos a la lista de la carga: descarta repetidos (mismo nombre y peso), valida lo
 * nuevo contando los que ya estaban y devuelve la lista resultante con los rechazos y su motivo.
 */
export function agregarEvidencias<T extends { name: string; size: number }>(
  actuales: T[],
  nuevos: T[],
): { lista: T[]; errores: ErrorArchivoEvidencia[] } {
  const claves = new Set(actuales.map((a) => `${a.name}|${a.size}`));
  const errores: ErrorArchivoEvidencia[] = [];
  const candidatos: T[] = [];
  for (const archivo of nuevos) {
    const clave = `${archivo.name}|${archivo.size}`;
    if (claves.has(clave)) {
      errores.push({ nombre: archivo.name, motivo: 'Ya está en la lista' });
      continue;
    }
    claves.add(clave);
    candidatos.push(archivo);
  }
  const { validos, errores: rechazados } = validarEvidencias(candidatos, actuales.length);
  return { lista: [...actuales, ...validos], errores: [...errores, ...rechazados] };
}

const TIPOS_MIME: Record<string, string> = {
  pdf: 'application/pdf',
  xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  xls: 'application/vnd.ms-excel',
  doc: 'application/msword',
  docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  zip: 'application/zip',
  rar: 'application/vnd.rar',
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  png: 'image/png',
};

/** Tipo MIME según la extensión del nombre (para descargar el archivo con su tipo real). */
export function tipoMimeDe(nombre: string | null | undefined): string {
  return TIPOS_MIME[extensionDe(nombre ?? '')] ?? 'application/octet-stream';
}

/**
 * Nombre y tipo para descargar: `DescargaService` agrega la extensión según el tipo, así que el nombre va sin la suya
 * (si no, quedaría `foto.png.png`). Un nombre sin extensión conocida se trata como PDF, como los documentos antiguos.
 */
export function datosDeDescarga(nombre: string): { base: string; tipo: string } {
  const tipo = tipoMimeDe(nombre);
  if (tipo === 'application/octet-stream') return { base: nombre, tipo: 'application/pdf' };
  return { base: nombre.slice(0, nombre.lastIndexOf('.')), tipo };
}

const EXTENSIONES_IMAGEN = ['jpg', 'jpeg', 'png'];

export function esPdf(nombre: string | null | undefined): boolean {
  return extensionDe(nombre ?? '') === 'pdf';
}

export function esImagen(nombre: string | null | undefined): boolean {
  return EXTENSIONES_IMAGEN.includes(extensionDe(nombre ?? ''));
}

/** Se pueden ver en el visor de la aplicación el PDF y las imágenes; el resto (Office, zip, rar) se descarga. */
export function puedeVerse(nombre: string | null | undefined): boolean {
  return esPdf(nombre) || esImagen(nombre);
}

/** Motivo mostrado en el botón «Ver» deshabilitado de los formatos sin vista previa. */
export const MENSAJE_SIN_VISTA_PREVIA = 'Este formato no tiene vista previa; use Descargar.';

/** Ícono de Material según el tipo de archivo. */
export function iconoEvidencia(nombre: string | null | undefined): string {
  const extension = extensionDe(nombre ?? '');
  if (extension === 'pdf') return 'picture_as_pdf';
  if (extension === 'xlsx' || extension === 'xls') return 'table_chart';
  if (extension === 'doc' || extension === 'docx') return 'description';
  if (extension === 'zip' || extension === 'rar') return 'folder_zip';
  if (['jpg', 'jpeg', 'png'].includes(extension)) return 'image';
  return 'attach_file';
}
