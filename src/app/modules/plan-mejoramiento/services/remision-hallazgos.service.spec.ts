import { firstValueFrom, of, throwError } from 'rxjs';
import { RemisionHallazgosService } from './remision-hallazgos.service';

/** Nombres de las dependencias responsables de los remitidos (#987): Oikos no admite `Id__in` con varios ids. */
describe('RemisionHallazgosService.remitidos', () => {
  const remitidosMid = [
    { hallazgo_id: 'h1', no_hallazgo: '1', dependencia_responsable_id: [11], formulacion_terminada: false },
    { hallazgo_id: 'h2', no_hallazgo: '2', dependencia_responsable_id: [165], formulacion_terminada: false },
    { hallazgo_id: 'h3', no_hallazgo: '3', dependencia_responsable_id: [11], formulacion_terminada: true },
  ];
  const nombres: Record<number, string> = { 11: 'OFICINA DE PLANEACION', 165: 'COORDINACION DE LABORATORIOS' };

  function crear(oikosGet: jest.Mock) {
    const mid = { get: jest.fn(() => of({ Data: remitidosMid })) };
    return new RemisionHallazgosService(mid as any, { get: oikosGet } as any, {} as any, {} as any);
  }

  it('consulta Oikos una vez por dependencia y nombra cada remitido con la suya', async () => {
    const oikosGet = jest.fn((ruta: string) => {
      const id = Number(/Id:(\d+)/.exec(ruta)?.[1]);
      return of([{ Id: id, Nombre: nombres[id] }]);
    });
    const remitidos = await firstValueFrom(crear(oikosGet).remitidos('plan-1'));
    expect(oikosGet.mock.calls.map(([r]) => r)).toEqual(['dependencia?query=Id:11&limit=1', 'dependencia?query=Id:165&limit=1']);
    expect(remitidos.map((r) => r.dependencia_responsable_nombre)).toEqual(['OFICINA DE PLANEACION', 'COORDINACION DE LABORATORIOS', 'OFICINA DE PLANEACION']);
  });

  it('si falla una dependencia solo esa queda como «Dependencia N»', async () => {
    const oikosGet = jest.fn((ruta: string) =>
      ruta.includes('Id:165') ? throwError(() => new Error('404')) : of([{ Id: 11, Nombre: nombres[11] }]));
    const remitidos = await firstValueFrom(crear(oikosGet).remitidos('plan-1'));
    expect(remitidos.map((r) => r.dependencia_responsable_nombre)).toEqual(['OFICINA DE PLANEACION', 'Dependencia 165', 'OFICINA DE PLANEACION']);
  });

  it('sin remitidos no consulta Oikos', async () => {
    const oikosGet = jest.fn();
    const mid = { get: jest.fn(() => of({ Data: [] })) };
    const servicio = new RemisionHallazgosService(mid as any, { get: oikosGet } as any, {} as any, {} as any);
    expect(await firstValueFrom(servicio.remitidos('plan-1'))).toEqual([]);
    expect(oikosGet).not.toHaveBeenCalled();
  });
});

describe('RemisionHallazgosService: respuesta del destino (#987)', () => {
  const remitido = (cambios: any = {}) => ({
    hallazgo_id: 'h1', no_hallazgo: '2.1', dependencia_responsable_id: [11], dependencia_origen_id: 14, acciones: 0,
    formulacion_terminada: false, fecha_formulacion_terminada: null, formulacion_terminada_por: null,
    dependencia_responsable_nombre: 'OFICINA DE PLANEACION', ...cambios,
  });

  it('responder envía la decisión con la persona y su rol, sin observación vacía', async () => {
    const mid = { put: jest.fn(() => of({ Data: { estado: 'rechazada', notificar: true } })) };
    const rol = { getRolPrioritario: jest.fn(() => 'ASISTENTE_DEPENDENCIA') };
    const usuario = { getPersonaId: jest.fn(() => Promise.resolve(77)) };
    const servicio = new RemisionHallazgosService(mid as any, {} as any, rol as any, usuario as any);

    const r = await firstValueFrom(servicio.responder('h1', true, '   '));

    expect(mid.put).toHaveBeenCalledWith('hallazgo-remision/respuesta/h1', {
      aceptada: true, observacion: undefined, usuario_id: 77, usuario_rol: 'ASISTENTE_DEPENDENCIA',
    });
    expect(r).toEqual({ estado: 'rechazada', notificar: true });
  });

  it('remisionVigente pide la más reciente y responde null si no hay', async () => {
    const mid = { get: jest.fn(() => of({ Data: [] })) };
    const servicio = new RemisionHallazgosService(mid as any, {} as any, {} as any, {} as any);
    expect(await firstValueFrom(servicio.remisionVigente('h1'))).toBeNull();
    expect(mid.get).toHaveBeenCalledWith('hallazgo-remision?query=hallazgo_id:h1,activo:true&limit=1&sortby=fecha_creacion&order=desc');
  });

  it('listaPendientes marca los remitidos sin aceptar', () => {
    const lista = RemisionHallazgosService.listaPendientes([
      remitido({ estado_remision: 'pendiente' }),
      remitido({ hallazgo_id: 'h2', no_hallazgo: '2.2', estado_remision: 'aceptada' }),
      remitido({ hallazgo_id: 'h3', no_hallazgo: '2.3', estado_remision: 'aceptada', formulacion_terminada: true }),
    ]);
    expect(lista).toBe('2.1 (OFICINA DE PLANEACION, sin aceptar), 2.2 (OFICINA DE PLANEACION)');
  });
});
