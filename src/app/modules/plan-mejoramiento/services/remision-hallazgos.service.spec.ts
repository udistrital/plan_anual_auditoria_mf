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
