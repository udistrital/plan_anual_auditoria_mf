import { CargarArchivoComponent } from './cargar-archivo.component';

const MB = 1024 * 1024;
const archivo = (nombre: string, tamano = 2 * MB) => ({ name: nombre, size: tamano }) as File;

function crear(data: Record<string, unknown> = {}) {
  const dialogRef = { close: jest.fn() };
  const alertas = { showErrorAlert: jest.fn() };
  const componente = new CargarArchivoComponent(
    dialogRef as any,
    {} as any,
    {} as any,
    alertas as any,
    {} as any,
    {} as any,
    { tipoArchivo: 'pdf', ...data } as any,
  );
  return { componente, dialogRef, alertas };
}

function eventoCon(...archivos: File[]) {
  const input = { files: archivos, value: 'x' };
  return { evento: { target: input } as unknown as Event, input };
}

describe('CargarArchivoComponent · modo múltiple (#980)', () => {
  it('suma los archivos válidos a la lista y limpia el input para poder repetir la selección', () => {
    const { componente } = crear({ multiple: true });
    const { evento, input } = eventoCon(archivo('a.pdf'), archivo('b.xlsx'));
    componente.onArchivosSeleccionados(evento);
    expect(componente.archivos.map((a) => a.name)).toEqual(['a.pdf', 'b.xlsx']);
    expect(componente.erroresSeleccion).toEqual([]);
    expect(input.value).toBe('');
  });

  it('rechaza formatos no permitidos y archivos pesados, con el motivo por archivo', () => {
    const { componente } = crear({ multiple: true });
    componente.onArchivosSeleccionados(eventoCon(archivo('virus.exe'), archivo('grande.pdf', 11 * MB), archivo('ok.pdf')).evento);
    expect(componente.archivos.map((a) => a.name)).toEqual(['ok.pdf']);
    expect(componente.erroresSeleccion.map((e) => e.nombre).sort()).toEqual(['grande.pdf', 'virus.exe']);
    expect(componente.erroresSeleccion.every((e) => !!e.motivo)).toBe(true);
  });

  it('no agrega dos veces el mismo archivo', () => {
    const { componente } = crear({ multiple: true });
    componente.onArchivosSeleccionados(eventoCon(archivo('a.pdf')).evento);
    componente.onArchivosSeleccionados(eventoCon(archivo('a.pdf')).evento);
    expect(componente.archivos).toHaveLength(1);
    expect(componente.erroresSeleccion).toHaveLength(1);
  });

  it('respeta el máximo de archivos contando los que ya estaban', () => {
    const { componente } = crear({ multiple: true });
    const diez = Array.from({ length: componente.maxArchivos }, (_, i) => archivo(`f${i}.pdf`));
    componente.onArchivosSeleccionados(eventoCon(...diez).evento);
    componente.onArchivosSeleccionados(eventoCon(archivo('extra.pdf')).evento);
    expect(componente.archivos).toHaveLength(componente.maxArchivos);
    expect(componente.erroresSeleccion[0].nombre).toBe('extra.pdf');
  });

  it('quita un archivo de la lista y limpia los avisos', () => {
    const { componente } = crear({ multiple: true });
    componente.onArchivosSeleccionados(eventoCon(archivo('a.pdf'), archivo('b.pdf')).evento);
    componente.quitarArchivoDeLista(0);
    expect(componente.archivos.map((a) => a.name)).toEqual(['b.pdf']);
    expect(componente.erroresSeleccion).toEqual([]);
  });

  it('al confirmar cierra el diálogo con la lista de documentos y no sube nada', async () => {
    const { componente, dialogRef } = crear({ multiple: true, id: 'accion1', idTipoDocumento: 7 });
    componente.onArchivosSeleccionados(eventoCon(archivo('a.pdf'), archivo('b.pdf')).evento);
    await componente.cargarArchivo();
    const cierre = dialogRef.close.mock.calls[0][0];
    expect(cierre.documentos).toHaveLength(2);
    expect(cierre.documentos[0]).toMatchObject({ nombre: 'a.pdf', id: 'accion1', idTipoDocumento: 7 });
    expect(cierre.documentos[0].archivo.name).toBe('a.pdf');
  });

  it('sin archivos elegidos avisa y no cierra', async () => {
    const { componente, dialogRef, alertas } = crear({ multiple: true });
    await componente.cargarArchivo();
    expect(alertas.showErrorAlert).toHaveBeenCalledWith('No se ha seleccionado ningún archivo.');
    expect(dialogRef.close).not.toHaveBeenCalled();
  });

  it('sin el flag `multiple` conserva el comportamiento de siempre (un archivo)', async () => {
    const { componente, dialogRef, alertas } = crear();
    await componente.cargarArchivo();
    expect(alertas.showErrorAlert).toHaveBeenCalled();
    expect(dialogRef.close).not.toHaveBeenCalled();
  });
});
