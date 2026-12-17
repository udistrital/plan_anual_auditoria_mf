import { environment } from '../../../environments/environment';
import {
  agregarEvidencias,
  esImagen,
  esPdf,
  MENSAJE_SIN_VISTA_PREVIA,
  puedeVerse,
  iconoEvidencia,
  tipoMimeDe,
  atributoAccept,
  extensionDe,
  extensionesPermitidasTexto,
  nombreAcotado,
  validarEvidencias,
} from './evidencias-cargue.util';

const { TAMANO_MAXIMO_MB, TAMANO_MINIMO_BYTES, MAX_ARCHIVOS, LONGITUD_MAXIMA_NOMBRE } = environment.EVIDENCIAS_CARGUE;
const archivo = (name: string, size = 5000) => ({ name, size });

describe('evidencias-cargue.util (#980)', () => {
  describe('extensionDe', () => {
    it('devuelve la extensión en minúsculas y vacío si no hay', () => {
      expect(extensionDe('Informe.FINAL.PDF')).toBe('pdf');
      expect(extensionDe('sin_extension')).toBe('');
    });
  });

  describe('validarEvidencias', () => {
    it.each(['a.pdf', 'a.xlsx', 'a.xls', 'a.doc', 'a.docx', 'a.zip', 'a.rar', 'a.jpg', 'a.jpeg', 'a.PNG'])(
      'acepta %s',
      (nombre) => {
        const { validos, errores } = validarEvidencias([archivo(nombre)]);
        expect(validos).toHaveLength(1);
        expect(errores).toEqual([]);
      },
    );

    it.each(['virus.exe', 'script.js', 'sin_extension', 'a.pdf.exe'])('rechaza el formato de %s', (nombre) => {
      const { validos, errores } = validarEvidencias([archivo(nombre)]);
      expect(validos).toEqual([]);
      expect(errores[0].motivo).toContain('Formato no permitido');
    });

    it('rechaza lo que pesa más del máximo y acepta justo el máximo', () => {
      const maximo = TAMANO_MAXIMO_MB * 1024 * 1024;
      const { validos, errores } = validarEvidencias([archivo('a.zip', maximo), archivo('b.zip', maximo + 1)]);
      expect(validos.map((v) => v.name)).toEqual(['a.zip']);
      expect(errores).toEqual([{ nombre: 'b.zip', motivo: `Pesa más de ${TAMANO_MAXIMO_MB} MB` }]);
    });

    it('rechaza lo que el gestor no acepta por pequeño y acepta el mínimo', () => {
      const { validos, errores } = validarEvidencias([
        archivo('a.pdf', TAMANO_MINIMO_BYTES - 1),
        archivo('b.pdf', TAMANO_MINIMO_BYTES),
        archivo('c.pdf', 0),
      ]);
      expect(validos.map((v) => v.name)).toEqual(['b.pdf']);
      expect(errores.map((e) => e.nombre)).toEqual(['a.pdf', 'c.pdf']);
    });

    it('limita la cantidad por carga contando los ya seleccionados', () => {
      const lote = Array.from({ length: MAX_ARCHIVOS + 2 }, (_, i) => archivo(`f${i}.pdf`));
      const { validos, errores } = validarEvidencias(lote);
      expect(validos).toHaveLength(MAX_ARCHIVOS);
      expect(errores).toHaveLength(2);
      expect(errores[0].motivo).toContain(`máximo de ${MAX_ARCHIVOS}`);

      const conPrevios = validarEvidencias([archivo('x.pdf'), archivo('y.pdf')], MAX_ARCHIVOS - 1);
      expect(conPrevios.validos.map((v) => v.name)).toEqual(['x.pdf']);
      expect(conPrevios.errores.map((e) => e.nombre)).toEqual(['y.pdf']);
    });

    it('un rechazo no consume cupo de la cantidad', () => {
      const lote = [archivo('malo.exe'), ...Array.from({ length: MAX_ARCHIVOS }, (_, i) => archivo(`f${i}.pdf`))];
      const { validos, errores } = validarEvidencias(lote);
      expect(validos).toHaveLength(MAX_ARCHIVOS);
      expect(errores.map((e) => e.nombre)).toEqual(['malo.exe']);
    });
  });

  describe('nombreAcotado', () => {
    it('no toca los nombres que caben', () => {
      expect(nombreAcotado('soporte.pdf')).toBe('soporte.pdf');
    });

    it('recorta al máximo conservando la extensión', () => {
      const largo = `${'x'.repeat(200)}.zip`;
      const recortado = nombreAcotado(largo);
      expect(recortado).toHaveLength(LONGITUD_MAXIMA_NOMBRE);
      expect(recortado.endsWith('.zip')).toBe(true);
    });
  });

  it('arma el texto y el atributo accept con las extensiones permitidas', () => {
    expect(extensionesPermitidasTexto()).toBe('pdf, xlsx, xls, doc, docx, zip, rar, jpg, jpeg, png');
    expect(atributoAccept()).toBe('.pdf,.xlsx,.xls,.doc,.docx,.zip,.rar,.jpg,.jpeg,.png');
  });

  describe('agregarEvidencias', () => {
    it('suma los válidos a la lista y reporta los rechazados', () => {
      const a = archivo('a.pdf');
      const { lista, errores } = agregarEvidencias([a], [archivo('b.zip'), archivo('malo.exe')]);
      expect(lista.map((x) => x.name)).toEqual(['a.pdf', 'b.zip']);
      expect(errores.map((e) => e.nombre)).toEqual(['malo.exe']);
    });

    it('descarta repetidos (mismo nombre y peso) y conserva el mismo nombre con otro peso', () => {
      const { lista, errores } = agregarEvidencias(
        [archivo('a.pdf', 5000)],
        [archivo('a.pdf', 5000), archivo('a.pdf', 6000), archivo('a.pdf', 6000)],
      );
      expect(lista.map((x) => x.size)).toEqual([5000, 6000]);
      expect(errores.map((e) => e.motivo)).toEqual(['Ya está en la lista', 'Ya está en la lista']);
    });

    it('respeta el máximo de archivos contando los que ya estaban', () => {
      const actuales = Array.from({ length: MAX_ARCHIVOS - 1 }, (_, i) => archivo(`f${i}.pdf`));
      const { lista, errores } = agregarEvidencias(actuales, [archivo('x.pdf'), archivo('y.pdf')]);
      expect(lista).toHaveLength(MAX_ARCHIVOS);
      expect(errores.map((e) => e.nombre)).toEqual(['y.pdf']);
    });
  });
});

describe('tipo de archivo de la evidencia', () => {
  it('devuelve el tipo MIME según la extensión, sin importar mayúsculas', () => {
    expect(tipoMimeDe('Informe.PDF')).toBe('application/pdf');
    expect(tipoMimeDe('matriz.xlsx')).toContain('spreadsheetml');
    expect(tipoMimeDe('foto.JPG')).toBe('image/jpeg');
    expect(tipoMimeDe('soportes.rar')).toBe('application/vnd.rar');
    expect(tipoMimeDe('sin-extension')).toBe('application/octet-stream');
  });

  it('solo el PDF se reconoce como PDF', () => {
    expect(esPdf('a.pdf')).toBe(true);
    expect(esPdf('a.docx')).toBe(false);
  });

  it('las imágenes jpg, jpeg y png se reconocen sin importar mayúsculas', () => {
    expect(esImagen('foto.JPG')).toBe(true);
    expect(esImagen('foto.jpeg')).toBe(true);
    expect(esImagen('foto.png')).toBe(true);
    expect(esImagen('foto.gif')).toBe(false);
    expect(esImagen('informe.pdf')).toBe(false);
    expect(esImagen(null)).toBe(false);
  });

  it('se ven en el visor el PDF y las imágenes; Office, zip y rar solo se descargan', () => {
    for (const nombre of ['a.pdf', 'a.PNG', 'a.jpg', 'a.jpeg']) expect(puedeVerse(nombre)).toBe(true);
    for (const nombre of ['a.doc', 'a.docx', 'a.xls', 'a.xlsx', 'a.zip', 'a.rar', 'sin-extension']) expect(puedeVerse(nombre)).toBe(false);
  });

  it('cada formato permitido se puede ver o tiene su razón para no verse', () => {
    for (const extension of environment.EVIDENCIAS_CARGUE.EXTENSIONES) {
      expect(typeof puedeVerse(`a.${extension}`)).toBe('boolean');
    }
    expect(MENSAJE_SIN_VISTA_PREVIA).toContain('Descargar');
  });

  it('elige el ícono por tipo', () => {
    expect(iconoEvidencia('a.pdf')).toBe('picture_as_pdf');
    expect(iconoEvidencia('a.xls')).toBe('table_chart');
    expect(iconoEvidencia('a.docx')).toBe('description');
    expect(iconoEvidencia('a.zip')).toBe('folder_zip');
    expect(iconoEvidencia('a.png')).toBe('image');
    expect(iconoEvidencia('a.xyz')).toBe('attach_file');
  });
});
