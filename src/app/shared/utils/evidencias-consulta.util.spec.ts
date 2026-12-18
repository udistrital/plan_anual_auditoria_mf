import {
  escaparParaRegex,
  FILTROS_TIPO_EVIDENCIA,
  patronNombreEvidencia,
  rutaEvidencias,
  TAMANO_PAGINA_EVIDENCIAS,
} from './evidencias-consulta.util';

const consultaDe = (ruta: string) => decodeURIComponent(ruta.split('?query=')[1].split('&')[0]);
/** Como el CRUD: filtros separados por coma; cada uno `campo:valor` (solo el primer dos puntos separa). */
const filtrosDe = (ruta: string) => consultaDe(ruta).split(',');

describe('escaparParaRegex', () => {
  it('escapa los caracteres especiales de una expresión regular', () => {
    expect(escaparParaRegex('a.b*c(d)[e]')).toBe('a\\.b\\*c\\(d\\)\\[e\\]');
    expect(escaparParaRegex('^x$|y+z?')).toBe('\\^x\\$\\|y\\+z\\?');
  });

  it('una expresión maliciosa no puede formar una expresión regular pesada', () => {
    const patron = new RegExp(escaparParaRegex('(a+)+$'), 'i');
    expect(patron.test('(a+)+$')).toBe(true);
    expect(patron.test('aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa!')).toBe(false);
  });

  it('la coma (separa los filtros del CRUD) pasa a «cualquier carácter»', () => {
    const escapado = escaparParaRegex('informe, final');
    expect(escapado).not.toContain(',');
    expect(new RegExp(escapado, 'i').test('Informe, final.pdf')).toBe(true);
  });

  it('recorta espacios y limita el largo', () => {
    expect(escaparParaRegex('  acta  ')).toBe('acta');
    expect(escaparParaRegex('x'.repeat(300))).toHaveLength(100);
  });
});

describe('patronNombreEvidencia', () => {
  it('sin texto, tipo ni nombre no hay filtro', () => {
    expect(patronNombreEvidencia({})).toBeNull();
    expect(patronNombreEvidencia({ texto: '   ' })).toBeNull();
  });

  it('solo texto: el texto escapado', () => {
    expect(patronNombreEvidencia({ texto: 'acta.1' })).toBe('acta\\.1');
  });

  it('solo tipo: las extensiones del grupo al final del nombre', () => {
    const patron = patronNombreEvidencia({ tipo: 'imagen' })!;
    const regex = new RegExp(patron, 'i');
    expect(regex.test('foto.PNG')).toBe(true);
    expect(regex.test('foto.jpeg')).toBe(true);
    expect(regex.test('foto.png.exe')).toBe(false);
    expect(regex.test('informe.pdf')).toBe(false);
  });

  it('texto y tipo se combinan en una sola expresión (el CRUD solo conserva un filtro por campo)', () => {
    const regex = new RegExp(patronNombreEvidencia({ texto: 'acta', tipo: 'pdf' })!, 'i');
    expect(regex.test('Acta-final.pdf')).toBe(true);
    expect(regex.test('Acta-final.docx')).toBe(false);
    expect(regex.test('informe.pdf')).toBe(false);
  });

  it('nombre exacto: coincide con el nombre completo y con nada más', () => {
    const regex = new RegExp(patronNombreEvidencia({ nombreExacto: 'acta (1).pdf' })!, 'i');
    expect(regex.test('acta (1).pdf')).toBe(true);
    expect(regex.test('otra acta (1).pdf')).toBe(false);
    expect(regex.test('acta (1).pdf.exe')).toBe(false);
  });

  it('un nombre de 120 caracteres no se recorta al comparar', () => {
    const nombre = `${'n'.repeat(116)}.pdf`;
    const regex = new RegExp(patronNombreEvidencia({ nombreExacto: nombre })!, 'i');
    expect(regex.test(nombre)).toBe(true);
  });

  it('cada filtro de tipo tiene extensiones y una etiqueta', () => {
    for (const filtro of FILTROS_TIPO_EVIDENCIA) {
      expect(filtro.etiqueta).toBeTruthy();
      expect(filtro.extensiones.length).toBeGreaterThan(0);
    }
  });
});

describe('rutaEvidencias', () => {
  it('por defecto: la acción, el tipo de documento, activos, más recientes primero y la primera página', () => {
    const ruta = rutaEvidencias('accion1', 77);
    expect(filtrosDe(ruta)).toEqual(['referencia_id:accion1', 'tipo_id:77', 'activo:true']);
    expect(ruta).toContain('&sortby=fecha_creacion,_id&order=desc');
    expect(ruta).toContain(`&limit=${TAMANO_PAGINA_EVIDENCIAS}&offset=0`);
  });

  it('la página se pide con limit y offset', () => {
    expect(rutaEvidencias('a', 1, { limit: 10, offset: 30 })).toContain('&limit=10&offset=30');
  });

  it('con texto, tipo y autor agrega un filtro por campo, sin comas sobrantes', () => {
    const filtros = filtrosDe(rutaEvidencias('a', 1, { texto: 'acta, final', tipo: 'pdf', autor: 'Núñez' }));
    expect(filtros).toHaveLength(5);
    expect(filtros.filter((f) => f.startsWith('metadatos.nombre__icontains:'))).toHaveLength(1);
    expect(filtros.filter((f) => f.startsWith('metadatos.creado_por__icontains:'))).toHaveLength(1);
  });

  it('el texto del usuario viaja codificado: no puede agregar filtros ni parámetros', () => {
    const ruta = rutaEvidencias('a', 1, { texto: 'x&limit=0&query=activo:false' });
    expect(ruta.split('&limit=')).toHaveLength(2);
    expect(ruta).not.toContain('limit=0');
    expect(ruta.match(/\?query=/g)).toHaveLength(1);
    expect(filtrosDe(ruta)).toHaveLength(4);
  });
});
