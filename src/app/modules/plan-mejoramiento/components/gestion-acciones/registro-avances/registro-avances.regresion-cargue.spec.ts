// Regresiones de la revisión del PR #559 (#980): avance, descarga, reintento, lista paginada.
import { of, Subject } from 'rxjs';
import { environment } from 'src/environments/environment';
import { DescargaService } from 'src/app/shared/services/descarga.service';
import { datosDeDescarga } from 'src/app/shared/utils/evidencias-cargue.util';
import { rutaEvidencias } from 'src/app/shared/utils/evidencias-consulta.util';
import { RegistroAvancesComponent } from './registro-avances.component';
import { ProgresoCargueEvidenciasComponent } from './progreso-cargue-evidencias/progreso-cargue-evidencias.component';
import { crearEstadoCargue } from './cargue-evidencias';

const saveAs = jest.fn();
jest.mock('file-saver', () => ({ saveAs: (...a: any[]) => saveAs(...a) }));

const archivo = (nombre: string) => ({ name: nombre, size: 1000 }) as File;
const esperar = () => new Promise((r) => setTimeout(r, 20));

function crear() {
  const roles = [environment.ROL.JEFE_DEPENDENCIA];
  const dialog = { open: jest.fn().mockReturnValue({ afterClosed: () => of(undefined) }) };
  const alertas = { showErrorAlert: jest.fn(), showSuccessAlert: jest.fn(), showConfirmAlert: jest.fn() };
  const gestor = { guardarArchivo: jest.fn((f: any) => of({ Id: `id-${f.nombre}`, Enlace: `e-${f.nombre}` })) };
  const referencias = {
    guardarReferencia: jest.fn((g: any, _t: string, _i: string, _ti: number, m: any) => of({ Data: { _id: m.nombre, nuxeo_enlace: g.Enlace, metadatos: m } })),
    consultarDocumentosPaginados: jest.fn((..._args: any[]): any => of({ documentos: [], total: 0 })),
  };
  const crud = { get: jest.fn(() => of({ Data: [{ en_revision: true }] })) };
  const terceros = { getTerceroById: jest.fn(() => of({ PrimerNombre: 'Ana', PrimerApellido: 'Pérez' })) };
  const rolService = { getRoles: () => roles, getRolPrioritario: (p: string[]) => p.find((r) => roles.includes(r)) ?? null };
  const c = new RegistroAvancesComponent(
    {} as any, {} as any, {} as any, crud as any, { detectChanges: jest.fn() } as any, alertas as any, {} as any,
    rolService as any, dialog as any, referencias as any, gestor as any, {} as any, terceros as any, {} as any,
  );
  c.accionId = 'a1'; c.usuarioId = 77; c.roles = roles; c.habilitado = true;
  return { c, dialog, referencias, gestor };
}

describe('regresiones del PR #559 (#980)', () => {
  it('la barra de avance nunca es negativa mientras un archivo se sube', () => {
    const estado = crearEstadoCargue([{ archivo: archivo('a.pdf'), nombre: 'a.pdf' }, { archivo: archivo('b.pdf'), nombre: 'b.pdf' }]);
    const p = new ProgresoCargueEvidenciasComponent({ estado, reintentar: jest.fn() }, {} as any);
    estado.items[0].estado = 'subiendo';
    expect(p.avance).toBe(0);
    estado.items[0].estado = 'guardado';
    estado.items[1].estado = 'subiendo';
    expect(p.avance).toBe(50);
    estado.items[1].estado = 'error';
    expect(p.avance).toBe(100);
  });

  it('la descarga conserva la extensión real una sola vez', async () => {
    saveAs.mockClear();
    const servicio = new DescargaService();
    const b64 = btoa('x');
    for (const nombre of ['foto.png', 'acta.pdf', 'datos.xls', 'carta.docx', 'todo.zip']) {
      const { base, tipo } = datosDeDescarga(nombre);
      await servicio.descargarArchivo(b64, tipo, base);
    }
    expect(saveAs.mock.calls.map((x) => x[1])).toEqual(['foto.png', 'acta.pdf', 'datos.xls', 'carta.docx', 'todo.zip']);
    expect(datosDeDescarga('Sin nombre')).toEqual({ base: 'Sin nombre', tipo: 'application/pdf' });
  });

  it('el reintento solo da por guardado un homónimo de la misma carga', async () => {
    const { c, dialog, referencias, gestor } = crear();
    referencias.consultarDocumentosPaginados.mockImplementation((_i: string, _t: number, q: any) =>
      of({ documentos: [], total: q?.nombreExacto && q?.cargaId ? 0 : q?.nombreExacto ? 1 : 0 }),
    );
    gestor.guardarArchivo.mockImplementationOnce(() => { throw new Error('boom'); });
    await (c as any).iniciarCargue([{ archivo: archivo('Informe.pdf'), nombre: 'Informe.pdf' }]);
    const { estado, reintentar } = dialog.open.mock.calls[0][1].data;
    reintentar();
    await esperar();
    const porNombre = referencias.consultarDocumentosPaginados.mock.calls.filter((x: any[]) => x[2]?.nombreExacto);
    expect(porNombre[0][2].cargaId).toBe(estado.cargaId);
    expect(estado.items[0].yaExistia).not.toBe(true);
    expect(estado.items[0].estado).toBe('guardado');
  });

  it('la ruta filtra por carga cuando se pide', () => {
    expect(rutaEvidencias('a1', 5, { nombreExacto: 'a.pdf', cargaId: 'c-1' })).toContain('metadatos.carga_id:c-1');
  });

  it('un segundo clic en reintentar no apaga la protección de salida de la primera', async () => {
    const { c, dialog, gestor } = crear();
    gestor.guardarArchivo.mockImplementationOnce(() => { throw new Error('boom'); });
    await (c as any).iniciarCargue([{ archivo: archivo('a.pdf'), nombre: 'a.pdf' }]);
    const { reintentar } = dialog.open.mock.calls[0][1].data;
    const subida = new Subject<any>();
    gestor.guardarArchivo.mockImplementation(() => subida.asObservable());
    reintentar();
    reintentar();
    await esperar();
    expect(c.subiendoEvidencias).toBe(true);
    expect(gestor.guardarArchivo).toHaveBeenCalledTimes(2); // 1 del cargue inicial + 1 del reintento
    subida.next({ Id: 'x', Enlace: 'x' });
    subida.complete();
    await esperar();
    expect(c.subiendoEvidencias).toBe(false);
  });

  it('con filas ocultas (total del servidor mayor) no repite la consulta sin fin', async () => {
    const { c, referencias } = crear();
    c.pagina = 1;
    referencias.consultarDocumentosPaginados.mockImplementation(() => of({ documentos: [], total: 11 }));
    await c.cargarEvidencias();
    expect(referencias.consultarDocumentosPaginados.mock.calls.length).toBeLessThanOrEqual(2);
    expect(c.errorEvidencias).toBe(false);
  });

  it('si se borra lo último de la página, vuelve a la anterior', async () => {
    const { c, referencias } = crear();
    c.pagina = 2;
    referencias.consultarDocumentosPaginados
      .mockReturnValueOnce(of({ documentos: [], total: 10 }))
      .mockReturnValueOnce(of({ documentos: [{ nuxeo_enlace: 'x', metadatos: { nombre: 'a.pdf' } }], total: 10 }));
    await c.cargarEvidencias();
    expect(c.pagina).toBe(0);
    expect(c.documentos).toHaveLength(1);
  });

  it('una respuesta vieja que llega tarde no pisa la consulta más reciente', async () => {
    const { c, referencias } = crear();
    const lenta = new Subject<any>();
    const rapida = new Subject<any>();
    referencias.consultarDocumentosPaginados.mockReturnValueOnce(lenta.asObservable()).mockReturnValueOnce(rapida.asObservable());
    c.textoBusqueda = 'a';
    const p1 = c.cargarEvidencias();
    c.textoBusqueda = 'ab';
    const p2 = c.cargarEvidencias();
    rapida.next({ documentos: [{ nuxeo_enlace: 'x', metadatos: { nombre: 'ab.pdf' } }], total: 1 });
    rapida.complete();
    await p2;
    lenta.next({ documentos: [{ nuxeo_enlace: 'x', metadatos: { nombre: 'a.pdf' } }, { nuxeo_enlace: 'x', metadatos: { nombre: 'a2.pdf' } }], total: 2 });
    lenta.complete();
    await p1;
    expect(c.totalDocumentos).toBe(1);
    expect(c.documentos[0].nombre).toBe('ab.pdf');
    expect(c.cargandoEvidencias).toBe(false);
  });
});
