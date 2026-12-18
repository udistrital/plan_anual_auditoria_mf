import { of, throwError } from 'rxjs';
import { TablaConsultaAuditoriasComponent } from './tabla-consulta-auditorias.component';
import { colocacionesContructorTabla, posicionEnAuditoriaPadre } from './tabla-consulta-auditorias.utilidades';

describe('TablaConsultaAuditoriasComponent - nombre complementario (#974)', () => {
  const hermanas = [{ _id: 'h1' }, { _id: 'h2' }, { _id: 'h3' }];
  let mid: any;
  let dialog: any;
  let component: TablaConsultaAuditoriasComponent;

  beforeEach(() => {
    mid = { get: jest.fn() } as any;
    mid.get.mockReturnValue(of({ Data: hermanas }));
    dialog = { open: jest.fn() } as any;
    dialog.open.mockReturnValue({ afterClosed: () => of(undefined) });
    const roles = { tieneRol: jest.fn(), permisoCreacion: jest.fn() } as any;
    component = new TablaConsultaAuditoriasComponent(
      { showErrorAlert: jest.fn() } as any, {} as any, dialog, mid, roles,
    );
  });

  const auditoria = (extra: any) => ({ _id: 'h2', titulo: 'Auditoría', auditoria_padre_id: 'p1', ...extra });

  it('ubica la auditoría entre las concretas de su padre', () => {
    expect(posicionEnAuditoriaPadre(hermanas, 'h3')).toBe(3);
    expect(posicionEnAuditoriaPadre(hermanas, 'otra')).toBeUndefined();
  });

  it('pasa al modal el número de la auditoría dentro de su padre', async () => {
    await component.agregarAuditor(auditoria({ subtitulo: undefined }));

    expect(mid.get).toHaveBeenCalledWith('auditoria?query=activo:true,auditoria_padre_id:p1');
    expect(dialog.open.mock.calls.at(-1)[1].data.numeroConcreto).toBe(2);
  });

  it('también calcula el número si tenía la guía guardada por error', async () => {
    await component.agregarAuditor(auditoria({ subtitulo: 'Sin Subtítulo (#2)' }));
    expect(dialog.open.mock.calls.at(-1)[1].data.numeroConcreto).toBe(2);
  });

  it('con subtítulo real no consulta el número', async () => {
    await component.agregarAuditor(auditoria({ subtitulo: 'Enero' }));

    expect(mid.get).not.toHaveBeenCalled();
    expect(dialog.open.mock.calls.at(-1)[1].data.numeroConcreto).toBeUndefined();
  });

  it('si la consulta falla, abre el modal con la guía genérica', async () => {
    mid.get.mockReturnValue(throwError(() => new Error('falla')));
    jest.spyOn(console, 'error').mockImplementation(() => undefined);

    await component.agregarAuditor(auditoria({ subtitulo: undefined }));

    expect(dialog.open).toHaveBeenCalled();
    expect(dialog.open.mock.calls.at(-1)[1].data.numeroConcreto).toBeUndefined();
  });

  it('la columna Auditoría no muestra la guía guardada por error', () => {
    const columna = colocacionesContructorTabla.find((c) => c.columnDef === 'auditoria')!;
    expect(columna.cell(auditoria({ subtitulo: 'Sin Subtítulo (#2)' }))).toBe('Auditoría');
  });
});
