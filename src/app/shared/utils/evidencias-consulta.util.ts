/**
 * Consulta paginada de las evidencias de una acción (#980). El CRUD arma el filtro con `query=campo:valor,campo:valor`:
 * separa por coma, y un mismo campo solo cuenta una vez (el segundo pisa al primero). Por eso el texto del usuario se
 * escapa (el CRUD lo usa como expresión regular sin escapar) y la búsqueda por nombre y el filtro por tipo se
 * combinan en una sola expresión sobre `metadatos.nombre`.
 */

export const TAMANO_PAGINA_EVIDENCIAS = 10;

export interface FiltroTipoEvidencia {
  clave: string;
  etiqueta: string;
  extensiones: string[];
}

/** Filtros por tipo de archivo que se ofrecen en la lista (agrupan las extensiones permitidas). */
export const FILTROS_TIPO_EVIDENCIA: FiltroTipoEvidencia[] = [
  { clave: 'pdf', etiqueta: 'PDF', extensiones: ['pdf'] },
  { clave: 'imagen', etiqueta: 'Imágenes', extensiones: ['jpg', 'jpeg', 'png'] },
  { clave: 'excel', etiqueta: 'Excel', extensiones: ['xlsx', 'xls'] },
  { clave: 'word', etiqueta: 'Word', extensiones: ['docx', 'doc'] },
  { clave: 'comprimido', etiqueta: 'Comprimidos', extensiones: ['zip', 'rar'] },
];

export interface ConsultaEvidencias {
  /** Texto que debe contener el nombre del archivo. */
  texto?: string;
  /** Texto que debe contener el nombre de quien lo cargó. */
  autor?: string;
  /** Clave de `FILTROS_TIPO_EVIDENCIA`. */
  tipo?: string;
  /** Nombre completo del archivo (comprobación al reintentar un cargue). */
  nombreExacto?: string;
  /** Solo los archivos de esa carga (con `nombreExacto`: que el homónimo sea de la misma carga, no de otra). */
  cargaId?: string;
  limit?: number;
  offset?: number;
}

/**
 * Escapa el texto para usarlo como expresión regular. La coma separa los filtros de la consulta y no se puede
 * enviar: se reemplaza por «cualquier carácter».
 */
export function escaparParaRegex(texto: string, maximo = 100): string {
  return texto
    .trim()
    .slice(0, maximo)
    .replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
    .replace(/,/g, '.');
}

/** Expresión sobre `metadatos.nombre` que reúne nombre exacto, texto y tipo; `null` si no hay ninguno. */
export function patronNombreEvidencia(consulta: ConsultaEvidencias): string | null {
  if (consulta.nombreExacto?.trim()) return `^${escaparParaRegex(consulta.nombreExacto, 250)}$`;
  const texto = consulta.texto?.trim() ? escaparParaRegex(consulta.texto) : '';
  const filtro = FILTROS_TIPO_EVIDENCIA.find((f) => f.clave === consulta.tipo);
  const extension = filtro ? `\\.(${filtro.extensiones.join('|')})$` : '';
  if (texto && extension) return `^(?=.*${texto}).*${extension}`;
  return texto || extension || null;
}

/** Ruta del CRUD con los filtros, el orden (más recientes primero) y la página pedida. */
export function rutaEvidencias(referenciaId: string, tipoDocumentoId: number, consulta: ConsultaEvidencias = {}): string {
  const filtros = [`referencia_id:${referenciaId}`, `tipo_id:${tipoDocumentoId}`, 'activo:true'];
  const patron = patronNombreEvidencia(consulta);
  if (patron) filtros.push(`metadatos.nombre__icontains:${encodeURIComponent(patron)}`);
  if (consulta.cargaId?.trim()) filtros.push(`metadatos.carga_id:${encodeURIComponent(consulta.cargaId.trim())}`);
  const autor = consulta.autor?.trim() ? escaparParaRegex(consulta.autor) : '';
  if (autor) filtros.push(`metadatos.creado_por__icontains:${encodeURIComponent(autor)}`);
  const limit = consulta.limit ?? TAMANO_PAGINA_EVIDENCIAS;
  const offset = consulta.offset ?? 0;
  return `documento?query=${filtros.join(',')}&sortby=fecha_creacion,_id&order=desc&limit=${limit}&offset=${offset}`;
}
