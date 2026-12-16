import { crearEstadoCargue, mensajeDeError, resumenCargue, subirEnSecuencia, textoResumenCargue } from './cargue-evidencias';

const documentos = (...nombres: string[]) => nombres.map((nombre) => ({ nombre, archivo: { name: nombre } as File }));

describe('cargue de evidencias en secuencia (#980)', () => {
  it('sube un archivo a la vez y en el orden elegido', async () => {
    const estado = crearEstadoCargue(documentos('a.pdf', 'b.pdf', 'c.pdf'));
    let enParalelo = 0;
    let maximo = 0;
    const orden: string[] = [];
    await subirEnSecuencia(estado, async (item) => {
      enParalelo++;
      maximo = Math.max(maximo, enParalelo);
      await Promise.resolve();
      orden.push(item.nombre);
      enParalelo--;
    });
    expect(maximo).toBe(1);
    expect(orden).toEqual(['a.pdf', 'b.pdf', 'c.pdf']);
    expect(estado.items.every((i) => i.estado === 'guardado')).toBe(true);
    expect(estado.enCurso).toBe(false);
  });

  it('un fallo no detiene a los demás y queda el motivo', async () => {
    const estado = crearEstadoCargue(documentos('a.pdf', 'b.pdf', 'c.pdf'));
    await subirEnSecuencia(estado, async (item) => {
      if (item.nombre === 'b.pdf') throw { status: 504 };
    });
    expect(estado.items.map((i) => i.estado)).toEqual(['guardado', 'error', 'guardado']);
    expect(estado.items[1].error).toContain('tardó demasiado');
    expect(resumenCargue(estado)).toEqual({ total: 3, guardados: 2, fallidos: 1, pendientes: 0 });
  });

  it('al reintentar solo vuelve a subir los fallidos', async () => {
    const estado = crearEstadoCargue(documentos('a.pdf', 'b.pdf'));
    await subirEnSecuencia(estado, async (item) => {
      if (item.nombre === 'b.pdf') throw { status: 0 };
    });
    const subidos: string[] = [];
    await subirEnSecuencia(estado, async (item) => {
      subidos.push(item.nombre);
    });
    expect(subidos).toEqual(['b.pdf']);
    expect(estado.items.every((i) => i.estado === 'guardado')).toBe(true);
    expect(estado.items[1].error).toBeUndefined();
  });

  it('no duplica un archivo que ya está guardado en la acción', async () => {
    const estado = crearEstadoCargue(documentos('a.pdf', 'b.pdf'));
    estado.items[1].estado = 'error';
    const subidos: string[] = [];
    await subirEnSecuencia(estado, async (item) => void subidos.push(item.nombre), {
      existe: (item) => item.nombre === 'b.pdf',
    });
    expect(subidos).toEqual(['a.pdf']);
    expect(estado.items[1]).toMatchObject({ estado: 'guardado', yaExistia: true });
  });

  it('avisa cada cambio de estado para refrescar el modal', async () => {
    const estado = crearEstadoCargue(documentos('a.pdf'));
    const alCambiar = jest.fn();
    await subirEnSecuencia(estado, async () => undefined, { alCambiar });
    expect(alCambiar.mock.calls.length).toBeGreaterThanOrEqual(3); // subiendo, guardado, fin
  });

  it('no arranca una segunda carga mientras hay una en curso', async () => {
    const estado = crearEstadoCargue(documentos('a.pdf'));
    estado.enCurso = true;
    const subirUno = jest.fn();
    await subirEnSecuencia(estado, subirUno);
    expect(subirUno).not.toHaveBeenCalled();
  });

  it('traduce el error del gestor a un mensaje claro', () => {
    expect(mensajeDeError({ status: 0 })).toContain('conexión');
    expect(mensajeDeError({ status: 'Error' })).toContain('conexión'); // así llega un corte de red por HttpErrorManager
    expect(mensajeDeError({ status: 413 })).toContain('pesado');
    expect(mensajeDeError({ status: 502 })).toContain('tardó');
    expect(mensajeDeError({ status: 400 })).toContain('rechazó');
    expect(mensajeDeError(new Error('x'))).toBe('No se pudo guardar el archivo.');
  });

  it('redacta el resumen final', () => {
    const estado = crearEstadoCargue(documentos('a.pdf', 'b.pdf', 'c.pdf'));
    estado.items[0].estado = 'guardado';
    estado.items[1].estado = 'guardado';
    estado.items[2].estado = 'guardado';
    expect(textoResumenCargue(estado)).toBe('Se guardaron 3 de 3 archivos.');
    estado.items[2].estado = 'error';
    expect(textoResumenCargue(estado)).toContain('1 no se pudo guardar');
    estado.items[1].estado = 'error';
    expect(textoResumenCargue(estado)).toContain('2 no se pudieron guardar');
  });
});
