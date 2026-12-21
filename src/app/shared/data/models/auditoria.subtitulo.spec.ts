import {
  esSubtituloGuia,
  etiquetaSinSubtitulo,
  subtituloReal,
  tituloYSubtituloAuditoria,
} from './auditoria';

describe('Nombre complementario de la auditoría (#974)', () => {
  it('arma la guía con el número de la auditoría concreta', () => {
    expect(etiquetaSinSubtitulo(3)).toBe('Sin Subtítulo (#3)');
  });

  it('reconoce la guía guardada por error, con o sin tilde y sin importar mayúsculas', () => {
    expect(esSubtituloGuia('Sin Subtítulo (#1)')).toBe(true);
    expect(esSubtituloGuia('Sin Subtitulo (#12)')).toBe(true);
    expect(esSubtituloGuia('  sin subtítulo (#2) ')).toBe(true);
  });

  it('no confunde un subtítulo escrito por el usuario con la guía', () => {
    expect(esSubtituloGuia('Enero')).toBe(false);
    expect(esSubtituloGuia('Sin Subtítulo')).toBe(false);
    expect(esSubtituloGuia('Sin Subtítulo (#1) sede Macarena')).toBe(false);
    expect(esSubtituloGuia('')).toBe(false);
    expect(esSubtituloGuia(null)).toBe(false);
    expect(esSubtituloGuia(undefined)).toBe(false);
  });

  it('el subtítulo real descarta la guía y los espacios', () => {
    expect(subtituloReal({ subtitulo: 'Sin Subtítulo (#1)' })).toBe('');
    expect(subtituloReal({ subtitulo: '  Sede Macarena ' })).toBe('Sede Macarena');
    expect(subtituloReal({ subtitulo: undefined })).toBe('');
    expect(subtituloReal({})).toBe('');
    expect(subtituloReal(null)).toBe('');
  });

  it('el título compuesto no muestra la guía guardada por error', () => {
    expect(tituloYSubtituloAuditoria({ titulo: 'Auditoría A', subtitulo: 'Sin Subtítulo (#1)' })).toBe('Auditoría A');
    expect(tituloYSubtituloAuditoria({ titulo: 'Auditoría A', subtitulo: '' })).toBe('Auditoría A');
    expect(tituloYSubtituloAuditoria({ titulo: 'Auditoría A', subtitulo: 'Enero' })).toBe('Auditoría A - Enero');
  });
});
