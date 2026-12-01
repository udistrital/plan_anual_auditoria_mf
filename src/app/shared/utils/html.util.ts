/**
 * Indica si un HTML generado por Quill no tiene contenido visible
 * (p. ej. `<p><br></p>`, espacios o `&nbsp;`). Se considera con contenido
 * si incluye imágenes o tablas aunque no tenga texto.
 *
 * Debe mantenerse en sync con el util homónimo del MID
 * (`plan_anual_auditoria_mid/src/shared/utils/html.util.ts`).
 */
export function esHtmlVacio(html: string | null | undefined): boolean {
  if (!html) return true;
  if (/<(img|table|iframe)\b/i.test(html)) return false;
  const texto = html
    .replace(/<[^>]*>/g, '')
    .replace(/&nbsp;|&#160;/gi, ' ')
    .trim();
  return texto.length === 0;
}

const PREFIJO_ENLACE_NUXEO = 'NuxeoEnlace';

/** Texto que reemplaza a una descripción con imágenes en tablas, listados y exportaciones. */
export const TEXTO_CONTENIDO_CON_IMAGENES = '(Contenido con imágenes)';

/** Las descripciones de Quill siempre inician con una etiqueta de bloque; las anteriores son texto plano. */
const INICIO_HTML = /^\s*<(p|ol|ul|h[1-6]|blockquote|pre|div)\b/i;

export function esEnlaceNuxeo(valor: unknown): valor is string {
  return typeof valor === 'string' && valor.startsWith(PREFIJO_ENLACE_NUXEO);
}

export function esHtml(valor: string | null | undefined): boolean {
  return !!valor && INICIO_HTML.test(valor);
}

export function contieneImagen(html: string | null | undefined): boolean {
  return /<img\b/i.test(html ?? '');
}

function escaparHtml(texto: string): string {
  return texto
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

/**
 * Convierte texto plano en párrafos HTML, conservando sus saltos de línea.
 *
 * Debe mantenerse en sync con el util homónimo del MID
 * (`plan_anual_auditoria_mid/src/shared/utils/html.util.ts`).
 */
export function textoPlanoAHtml(texto: string | null | undefined): string {
  const limpio = (texto ?? '').trim();
  if (!limpio) return '';
  return limpio
    .split(/\r?\n/)
    .map((linea) => (linea.trim() ? `<p>${escaparHtml(linea)}</p>` : '<p><br></p>'))
    .join('');
}

/** Extrae el texto de un HTML. Usa DOMParser, que no carga imágenes ni ejecuta su contenido. */
export function htmlATexto(html: string | null | undefined): string {
  if (!html) return '';
  const conSaltos = html
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/(p|li|h[1-6]|blockquote|pre|div)>/gi, '\n');
  const documento = new DOMParser().parseFromString(conSaltos, 'text/html');
  return (documento.body.textContent ?? '')
    .replace(/\u00a0/g, ' ')
    .replace(/[ \t]+\n/g, '\n')
    .replace(/\n{2,}/g, '\n')
    .trim();
}

/** Versión en texto de una descripción para tablas y exportaciones. Nunca consulta el gestor documental. */
export function descripcionATexto(valor: string | null | undefined): string {
  if (!valor) return '';
  if (esEnlaceNuxeo(valor)) return TEXTO_CONTENIDO_CON_IMAGENES;
  if (!esHtml(valor)) return valor;
  const texto = htmlATexto(valor);
  return texto || (contieneImagen(valor) ? TEXTO_CONTENIDO_CON_IMAGENES : '');
}

/** El gestor documental devuelve el HTML codificado en base64 (UTF-8). */
function decodificarHtmlBase64(contenido: string): string {
  const bytes = Uint8Array.from(atob(contenido), (c) => c.charCodeAt(0));
  return new TextDecoder('utf-8').decode(bytes);
}

/**
 * Pasa el tamaño (`width`/`height`) de las imágenes de `style` a atributos.
 *
 * El MID guarda las imágenes con el tamaño en `style` para el renderizado; al mostrarlas en el
 * visor hay que hacer la conversión inversa, porque el sanitizador de Angular elimina `style`.
 * Se recorren todas las imágenes para soportar cualquier combinación y orden de propiedades
 * (p. ej. `style="width: 500px; height: 333px;"`), no solo `width`.
 */
export function tamanoImagenAAtributo(html: string): string {
  if (!/<img\b/i.test(html)) return html;
  const documento = new DOMParser().parseFromString(html, 'text/html');
  documento.querySelectorAll('img').forEach((img) => {
    (['width', 'height'] as const).forEach((prop) => {
      const valor = img.style.getPropertyValue(prop);
      const px = /^(\d+)px$/.exec(valor.trim());
      if (px) {
        img.style.removeProperty(prop);
        img.setAttribute(prop, `${px[1]}px`);
      }
    });
    if (!img.getAttribute('style')?.trim()) img.removeAttribute('style');
  });
  return documento.body.innerHTML;
}

/**
 * Pasa el tamaño (`width`/`height`) de las imágenes de atributos a `style`, antes de guardarlas.
 *
 * Es la conversión inversa de `tamanoImagenAAtributo`: el sistema de renderizado necesita el tamaño
 * en `style`. Soporta cualquier combinación de `width`/`height`, no solo `width`, y descarta
 * `height="auto"` (que Quill agrega y no aporta tamaño).
 */
export function tamanoImagenAEstilo(html: string): string {
  if (!/<img\b/i.test(html)) return html;
  const documento = new DOMParser().parseFromString(html, 'text/html');
  documento.querySelectorAll('img').forEach((img) => {
    (['width', 'height'] as const).forEach((prop) => {
      const valor = (img.getAttribute(prop) ?? '').trim();
      img.removeAttribute(prop);
      const px = /^(\d+)px$/.exec(valor);
      if (px) img.style.setProperty(prop, `${px[1]}px`);
    });
  });
  return documento.body.innerHTML;
}

const ETIQUETAS_HTML_PERMITIDAS = new Set([
  'a', 'blockquote', 'br', 'code', 'div', 'em', 'h1', 'h2', 'h3', 'h4',
  'h5', 'h6', 'img', 'li', 'ol', 'p', 'pre', 's', 'span', 'strong', 'u', 'ul',
]);
const ETIQUETAS_HTML_BLOQUEADAS = new Set([
  'embed', 'iframe', 'math', 'object', 'script', 'style', 'svg', 'template',
]);
const CLASES_QUILL_PERMITIDAS =
  /^(ql-align-(left|center|right|justify)|ql-indent-[1-8]|ql-direction-rtl|ql-size-(small|large|huge)|ql-font-(serif|monospace))$/;
const URL_IMAGEN_BASE64_PERMITIDA =
  /^data:image\/(?:bmp|gif|jpe?g|png|tiff|webp);base64,[a-z0-9+/]+={0,2}$/i;

function urlEnlacePermitida(url: string): boolean {
  const valor = url.trim();
  if (!valor || /[\u0000-\u001f]/.test(valor)) return false;
  if (/^(https?:|mailto:|tel:)/i.test(valor)) return true;
  return !/^[a-z][a-z\d+.-]*:/i.test(valor);
}

function agregarAtributosSeguros(origen: Element, destino: Element): void {
  const clases = (origen.getAttribute('class') ?? '')
    .split(/\s+/)
    .filter((clase) => CLASES_QUILL_PERMITIDAS.test(clase));
  if (clases.length) destino.setAttribute('class', clases.join(' '));

  if (origen.hasAttribute('title')) {
    destino.setAttribute('title', origen.getAttribute('title') ?? '');
  }

  if (destino.tagName.toLowerCase() === 'a') {
    const href = origen.getAttribute('href') ?? '';
    if (urlEnlacePermitida(href)) destino.setAttribute('href', href.trim());
    if (origen.getAttribute('target') === '_blank') {
      destino.setAttribute('target', '_blank');
      destino.setAttribute('rel', 'noopener noreferrer');
    }
  }

  if (destino.tagName.toLowerCase() === 'img') {
    const src = (origen.getAttribute('src') ?? '').replace(/\s+/g, '');
    if (URL_IMAGEN_BASE64_PERMITIDA.test(src)) destino.setAttribute('src', src);
    if (origen.hasAttribute('alt')) {
      destino.setAttribute('alt', origen.getAttribute('alt') ?? '');
    }
    (['width', 'height'] as const).forEach((atributo) => {
      const dimension = /^(\d{1,4})(?:px)?$/i.exec(
        (origen.getAttribute(atributo) ?? '').trim(),
      );
      if (dimension && Number(dimension[1]) > 0 && Number(dimension[1]) <= 4096) {
        destino.setAttribute(atributo, dimension[1]);
      }
    });
  }
}

function copiarNodoHtmlSeguro(origen: Node, destino: Node): void {
  if (origen.nodeType === 3) {
    destino.appendChild(document.createTextNode(origen.textContent ?? ''));
    return;
  }
  if (origen.nodeType !== 1) return;

  const elemento = origen as Element;
  const etiqueta = elemento.tagName.toLowerCase();
  if (ETIQUETAS_HTML_BLOQUEADAS.has(etiqueta)) return;

  if (!ETIQUETAS_HTML_PERMITIDAS.has(etiqueta)) {
    elemento.childNodes.forEach((hijo) => copiarNodoHtmlSeguro(hijo, destino));
    return;
  }

  const copia = document.createElement(etiqueta);
  agregarAtributosSeguros(elemento, copia);
  if (etiqueta === 'img' && !copia.hasAttribute('src')) return;
  destino.appendChild(copia);
  elemento.childNodes.forEach((hijo) => copiarNodoHtmlSeguro(hijo, copia));
}

/** Filtra HTML de observaciones antes de mostrarlo; solo conserva formato Quill, enlaces seguros e imágenes base64. */
export function sanitizarHtmlObservacion(html: string | null | undefined): string {
  if (!html) return '';
  const documento = new DOMParser().parseFromString(html, 'text/html');
  const contenedorSeguro = document.createElement('div');
  documento.body.childNodes.forEach((nodo) =>
    copiarNodoHtmlSeguro(nodo, contenedorSeguro),
  );
  return contenedorSeguro.innerHTML;
}

/**
 * Deja en HTML una descripción guardada, sea cual sea su formato (texto plano, HTML o enlace de Nuxeo).
 * Si el gestor documental falla, el error llega a quien la consulta.
 */
export async function descripcionAHtml(
  valor: string | null | undefined,
  obtenerDocumento: (uuid: string) => Promise<string>,
): Promise<string> {
  if (!valor) return '';
  if (esEnlaceNuxeo(valor)) {
    const uuid = valor.substring(valor.indexOf(':') + 1);
    return tamanoImagenAAtributo(decodificarHtmlBase64(await obtenerDocumento(uuid)));
  }
  return esHtml(valor) ? valor : textoPlanoAHtml(valor);
}
