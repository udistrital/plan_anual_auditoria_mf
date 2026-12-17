import { agruparPorCarga, crearEstadoCargue, mensajeDeError, metadatosDeCarga, resumenCargue, subirEnSecuencia, textoResumenCargue } from './cargue-evidencias';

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

describe('carga de evidencias: identificación y agrupación (#980)', () => {
  it('cada carga lleva su id, su fecha y cuántos archivos tenía', () => {
    const ahora = new Date('2026-12-16T10:30:00.000Z');
    const estado = crearEstadoCargue(documentos('a.pdf', 'b.pdf', 'c.pdf'), ahora);
    expect(estado.cargaId).toBeTruthy();
    expect(metadatosDeCarga(estado)).toEqual({ carga_id: estado.cargaId, fecha_carga: ahora.toISOString(), total_carga: 3 });
    expect(crearEstadoCargue(documentos('a.pdf')).cargaId).not.toBe(estado.cargaId);
  });

  it('los reintentos conservan el id de la carga (el estado es el mismo)', async () => {
    const estado = crearEstadoCargue(documentos('a.pdf', 'b.pdf'));
    const id = estado.cargaId;
    await subirEnSecuencia(estado, async (item) => {
      if (item.nombre === 'b.pdf') throw { status: 504 };
    });
    await subirEnSecuencia(estado, async () => undefined);
    expect(estado.cargaId).toBe(id);
    expect(metadatosDeCarga(estado).total_carga).toBe(2);
  });

  const doc = (nombre: string, meta: Record<string, any> = {}) => ({ metadatos: { nombre, ...meta } });

  it('agrupa los documentos seguidos de una misma carga y conserva el orden y el índice', () => {
    const grupos = agruparPorCarga([
      doc('a', { carga_id: 'X', fecha_carga: '2026-12-16T10:30:00.000Z', total_carga: 10 }),
      doc('b', { carga_id: 'X', fecha_carga: '2026-12-16T10:30:00.000Z', total_carga: 10 }),
      doc('c', { carga_id: 'Y', fecha_carga: '2026-12-15T09:00:00.000Z', total_carga: 2 }),
      doc('d'),
      doc('e'),
    ]);
    expect(grupos.map((g) => [g.cargaId, g.items.map((i) => i.indice)])).toEqual([['X', [0, 1]], ['Y', [2]], [null, [3, 4]]]);
    expect(grupos[0].totalCarga).toBe(10);
    expect(grupos[0].fecha?.toISOString()).toBe('2026-12-16T10:30:00.000Z');
    expect(grupos[2].fecha).toBeNull();
    expect(grupos[2].totalCarga).toBeNull();
  });

  it('lo guardado antes de las cargas queda en «sin carga» y una carga partida no se mezcla con ellos', () => {
    const grupos = agruparPorCarga([doc('a'), doc('b', { carga_id: 'X' }), doc('c')]);
    expect(grupos.map((g) => g.cargaId)).toEqual([null, 'X', null]);
    expect(new Set(grupos.map((g) => g.clave)).size).toBe(3);
  });

  it('una fecha o un total inválidos no rompen el grupo', () => {
    const [grupo] = agruparPorCarga([doc('a', { carga_id: 'X', fecha_carga: 'no-es-fecha', total_carga: 'abc' })]);
    expect(grupo.fecha).toBeNull();
    expect(grupo.totalCarga).toBeNull();
  });

  it('sin documentos no hay grupos', () => {
    expect(agruparPorCarga([])).toEqual([]);
  });
});
