import {
  descripcionAHtml,
  descripcionATexto,
  esHtml,
  esHtmlVacio,
  htmlATexto,
  tamanoImagenAAtributo,
  tamanoImagenAEstilo,
  sanitizarHtmlObservacion,
  textoPlanoAHtml,
  TEXTO_CONTENIDO_CON_IMAGENES,
} from './html.util';

describe('tamanoImagenAAtributo', () => {
  it('pasa width y height de style a atributos, en cualquier combinación', () => {
    expect(tamanoImagenAAtributo('<img src="x" style="width: 500px; height: 333px;">')).toBe('<img src="x" width="500px" height="333px">');
    expect(tamanoImagenAAtributo('<img src="x" style="width: 500px;">')).toBe('<img src="x" width="500px">');
  });

  it('no toca el HTML sin imágenes ni imágenes sin tamaño', () => {
    expect(tamanoImagenAAtributo('<p>Texto</p>')).toBe('<p>Texto</p>');
    expect(tamanoImagenAAtributo('<img src="data:image/png;base64,AAA">')).toBe('<img src="data:image/png;base64,AAA">');
  });
});

describe('tamanoImagenAEstilo', () => {
  it('pasa width y height de atributos a style', () => {
    expect(tamanoImagenAEstilo('<img src="x" width="500px" height="333px">')).toBe('<img src="x" style="width: 500px; height: 333px;">');
    expect(tamanoImagenAEstilo('<img src="x" width="500px">')).toBe('<img src="x" style="width: 500px;">');
  });

  it('descarta height="auto" y es la inversa de tamanoImagenAAtributo', () => {
    expect(tamanoImagenAEstilo('<img src="x" width="500px" height="auto">')).toBe('<img src="x" style="width: 500px;">');
    const atributos = '<img src="x" width="500px" height="333px">';
    expect(tamanoImagenAAtributo(tamanoImagenAEstilo(atributos))).toBe(atributos);
  });
});

describe('esHtmlVacio', () => {
  it('considera vacíos null, undefined y cadena vacía', () => {
    expect(esHtmlVacio(null)).toBe(true);
    expect(esHtmlVacio(undefined)).toBe(true);
    expect(esHtmlVacio('')).toBe(true);
  });

  it('considera vacío el HTML de Quill sin texto', () => {
    expect(esHtmlVacio('<p><br></p>')).toBe(true);
    expect(esHtmlVacio('<p>&nbsp;</p><p>  </p>')).toBe(true);
  });

  it('detecta contenido de texto', () => {
    expect(esHtmlVacio('<p>Texto</p>')).toBe(false);
  });

  it('detecta imágenes aunque no haya texto', () => {
    expect(esHtmlVacio('<p><img src="x"></p>')).toBe(false);
  });

  it('no considera vacío un enlace de Nuxeo', () => {
    expect(esHtmlVacio('NuxeoEnlace:123')).toBe(false);
  });
});

describe('esHtml', () => {
  it('reconoce el HTML de Quill y no el texto plano', () => {
    expect(esHtml('<p>Texto</p>')).toBe(true);
    expect(esHtml('<ol><li>Uno</li></ol>')).toBe(true);
    expect(esHtml('El valor <p> va al final')).toBe(false);
    expect(esHtml('Texto plano')).toBe(false);
    expect(esHtml(null)).toBe(false);
  });
});

describe('textoPlanoAHtml', () => {
  it('conserva los saltos de línea y las líneas en blanco', () => {
    expect(textoPlanoAHtml('Uno\n\nDos\r\nTres')).toBe('<p>Uno</p><p><br></p><p>Dos</p><p>Tres</p>');
  });

  it('escapa los caracteres de HTML', () => {
    expect(textoPlanoAHtml('a < b & <script>')).toBe('<p>a &lt; b &amp; &lt;script&gt;</p>');
  });

  it('devuelve vacío si no hay texto', () => {
    expect(textoPlanoAHtml('  \n ')).toBe('');
    expect(textoPlanoAHtml(null)).toBe('');
  });
});

describe('htmlATexto', () => {
  it('quita etiquetas y deja una línea por bloque', () => {
    expect(htmlATexto('<p><strong>Uno</strong>&nbsp;dos</p><ol><li>Tres</li><li>Cuatro</li></ol>')).toBe('Uno dos\nTres\nCuatro');
  });

  it('decodifica entidades y no ejecuta el contenido', () => {
    (window as any).__xss = false;
    expect(htmlATexto('<p>a &lt; b</p><img src=x onerror="window.__xss=true">')).toBe('a < b');
    expect((window as any).__xss).toBe(false);
  });
});

describe('descripcionATexto', () => {
  it('resuelve los tres formatos sin consultar el gestor', () => {
    expect(descripcionATexto('Texto\nplano')).toBe('Texto\nplano');
    expect(descripcionATexto('<p>Texto</p>')).toBe('Texto');
    expect(descripcionATexto('NuxeoEnlace:123')).toBe(TEXTO_CONTENIDO_CON_IMAGENES);
    expect(descripcionATexto(null)).toBe('');
  });

  it('usa el marcador si un HTML solo tiene imágenes', () => {
    expect(descripcionATexto('<p><img src="x"></p>')).toBe(TEXTO_CONTENIDO_CON_IMAGENES);
  });
});

describe('descripcionAHtml', () => {
  const base64 = (texto: string) => btoa(String.fromCharCode(...new TextEncoder().encode(texto)));

  it('convierte texto plano y deja igual el HTML, sin consultar el gestor', async () => {
    const obtener = jest.fn();
    await expect(descripcionAHtml('Uno\nDos', obtener)).resolves.toBe('<p>Uno</p><p>Dos</p>');
    await expect(descripcionAHtml('<p>Uno</p>', obtener)).resolves.toBe('<p>Uno</p>');
    expect(obtener).not.toHaveBeenCalled();
  });

  it('descarga el enlace, conserva tildes y pasa el ancho de la imagen a atributo', async () => {
    const obtener = jest.fn().mockResolvedValue(base64('<p>Evaluación</p><img src="x" style="width: 300px;">'));

    await expect(descripcionAHtml('NuxeoEnlace:uuid-1', obtener)).resolves.toBe('<p>Evaluación</p><img src="x" width="300px">');
    expect(obtener).toHaveBeenCalledWith('uuid-1');
  });

  it('pasa ancho y alto a atributos cuando ambos vienen en style', async () => {
    const obtener = jest.fn().mockResolvedValue(base64('<img src="data:image/png;base64,AAA" style="width: 500px; height: 333px;">'));

    await expect(descripcionAHtml('NuxeoEnlace:uuid-2', obtener)).resolves.toBe('<img src="data:image/png;base64,AAA" width="500px" height="333px">');
  });

  it('conserva la imagen en base64 y no la altera si no trae tamaño en style', async () => {
    const obtener = jest.fn().mockResolvedValue(base64('<p>Texto</p><img src="data:image/png;base64,AAA">'));

    await expect(descripcionAHtml('NuxeoEnlace:uuid-3', obtener)).resolves.toBe('<p>Texto</p><img src="data:image/png;base64,AAA">');
  });

  it('propaga el error del gestor', async () => {
    await expect(descripcionAHtml('NuxeoEnlace:x', jest.fn().mockRejectedValue(new Error('404')))).rejects.toThrow('404');
  });
});

describe('sanitizarHtmlObservacion', () => {
  it('conserva formato e imágenes base64 con dimensiones, pero quita atributos ejecutables y etiquetas peligrosas', () => {
    const html = sanitizarHtmlObservacion(
      '<p class="ql-align-center custom" onclick="alert(1)">Texto<script>alert(2)</script><img src="data:image/png;base64,AAAA" width="500px" height="333px" onerror="alert(3)" style="width: 500px"></p>',
    );
    const documento = new DOMParser().parseFromString(html, 'text/html');
    const parrafo = documento.querySelector('p')!;
    const imagen = documento.querySelector('img')!;

    expect(parrafo.className).toBe('ql-align-center');
    expect(parrafo.hasAttribute('onclick')).toBe(false);
    expect(documento.querySelector('script')).toBeNull();
    expect(imagen.getAttribute('src')).toBe('data:image/png;base64,AAAA');
    expect(imagen.getAttribute('width')).toBe('500');
    expect(imagen.getAttribute('height')).toBe('333');
    expect(imagen.hasAttribute('onerror')).toBe(false);
    expect(imagen.hasAttribute('style')).toBe(false);
  });

  it('elimina imágenes remotas y enlaces con protocolos no permitidos', () => {
    const html = sanitizarHtmlObservacion(
      '<p><img src="https://example.com/image.png"><a href="javascript:alert(1)">Enlace</a><a href="https://example.com" target="_blank">Seguro</a></p>',
    );
    const documento = new DOMParser().parseFromString(html, 'text/html');
    const enlaces = documento.querySelectorAll('a');

    expect(documento.querySelector('img')).toBeNull();
    expect(enlaces[0].hasAttribute('href')).toBe(false);
    expect(enlaces[1].getAttribute('href')).toBe('https://example.com');
    expect(enlaces[1].getAttribute('rel')).toBe('noopener noreferrer');
  });

  it('descarta dimensiones cero o excesivas', () => {
    const html = sanitizarHtmlObservacion(
      '<img src="data:image/png;base64,AAAA" width="0" height="5000">',
    );
    const imagen = new DOMParser().parseFromString(html, 'text/html').querySelector('img')!;

    expect(imagen.hasAttribute('width')).toBe(false);
    expect(imagen.hasAttribute('height')).toBe(false);
  });
});
