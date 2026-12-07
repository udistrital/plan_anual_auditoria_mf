import { of } from 'rxjs';
import { TablaAuditoriasEspecialesComponent } from './tabla-auditorias-especiales.component';
import { AuditoriaEspecialTablaRow, tituloAuditoriaEspecial } from './tabla-auditorias-especiales.utilidades';

describe('TablaAuditoriasEspecialesComponent - nombre complementario (#974)', () => {
  const concretas = [
    { _id: 'c1', titulo: 'Auditoría especial', subtitulo: undefined },
    { _id: 'c2', titulo: 'Auditoría especial', subtitulo: 'Sede Macarena' },
    { _id: 'c3', titulo: 'Auditoría especial', subtitulo: 'Sin Subtítulo (#3)' },
  ];

  let mid: any;
  let dialog: any;
  let component: TablaAuditoriasEspecialesComponent;

  beforeEach(() => {
    mid = { get: jest.fn() } as any;
    mid.get.mockReturnValue(of({ Data: concretas.map((c) => ({ ...c })) }));
    dialog = { open: jest.fn() } as any;
    dialog.open.mockReturnValue({ afterClosed: () => of(undefined) });
    component = new TablaAuditoriasEspecialesComponent(
      mid, {} as any, { showErrorAlert: jest.fn() } as any, {} as any, dialog,
    );
  });

  const traer = () =>
    component.traerAuditoriasConcretas({ _id: 'padre', esAuditoriaConcreta: false, filaOculta: false, numero: '1' });

  it('la fila guarda solo el subtítulo real y su número dentro del padre', async () => {
    const filas = await traer();

    expect(filas.map((f) => f.subtitulo)).toEqual(['', 'Sede Macarena', '']);
    expect(filas.map((f) => f.numeroConcreto)).toEqual([1, 2, 3]);
  });

  it('la columna Auditoría muestra la guía solo como etiqueta', async () => {
    const filas = await traer();

    expect(filas.map(tituloAuditoriaEspecial)).toEqual([
      'Sin Subtítulo (#1)',
      'Sede Macarena',
      'Sin Subtítulo (#3)',
    ]);
  });

  it('la fila padre sigue mostrando su título', () => {
    const padre: AuditoriaEspecialTablaRow = { numero: '1', titulo: 'Padre', esAuditoriaConcreta: false, filaOculta: false };
    expect(tituloAuditoriaEspecial(padre)).toBe('Padre');
  });

  it('el modal recibe el subtítulo vacío y el número para la guía', async () => {
    const [primera] = await traer();

    component.editarAuditoriaConcreta(primera);

    const data = dialog.open.mock.calls.at(-1)[1].data;
    expect(data.auditoria.subtitulo).toBe('');
    expect(data.numeroConcreto).toBe(1);
  });
});
