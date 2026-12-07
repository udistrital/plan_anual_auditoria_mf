import { of, throwError } from 'rxjs';
import { AuditoresPlanMejoramientoService, normalizarAuditoresAuditoria } from './auditores-plan-mejoramiento.service';

const PLAN = 'plan-1';
const AUDITORIA = 'aud-1';

function crear(opciones: { delPlan?: any[]; deAuditoria?: any[]; postFalla?: (body: any) => boolean; consultaFalla?: boolean } = {}) {
  const planAuditoria = {
    get: jest.fn((url: string): any => {
      if (opciones.consultaFalla) return throwError(() => new Error('caído'));
      if (url.startsWith('plan-mejoramiento-auditor')) return of({ Data: opciones.delPlan ?? [] });
      if (url.startsWith('auditor?')) return of({ Data: opciones.deAuditoria ?? [] });
      return of({ Data: [] });
    }),
    post: jest.fn((_endpoint: string, body: any): any =>
      opciones.postFalla?.(body) ? throwError(() => new Error('falló')) : of({ Data: { _id: `reg-${body.auditor_id}` } }),
    ),
  };
  const planAuditoriaMid = {
    get: jest.fn((): any =>
      of({ Data: [{ auditor_id: 5, auditor_nombre: 'Ana Pérez', auditor_lider: true }, { auditor_id: 6, auditor_nombre: 'Luis Gómez' }] }),
    ),
  };
  const servicio = new AuditoresPlanMejoramientoService(planAuditoria as any, planAuditoriaMid as any);
  return { servicio, planAuditoria, planAuditoriaMid };
}

describe('normalizarAuditoresAuditoria', () => {
  it('quita desasignados, inactivos, sin id y repetidos, conservando la marca de líder', () => {
    expect(
      normalizarAuditoresAuditoria([
        { auditor_id: 1, auditor_nombre: 'Uno' },
        { auditor_id: 1, auditor_lider: true },
        { auditor_id: 2, asignado: false },
        { auditor_id: 3, activo: false },
        { auditor_id: null },
        { auditor_id: '4', auditor_nombre: 'Cuatro' },
      ]),
    ).toEqual([
      { auditor_id: 1, auditor_nombre: 'Uno', auditor_lider: true },
      { auditor_id: 4, auditor_nombre: 'Cuatro', auditor_lider: false },
    ]);
  });
});

describe('AuditoresPlanMejoramientoService', () => {
  beforeEach(() => jest.spyOn(console, 'warn').mockImplementation(() => undefined));
  afterEach(() => jest.restoreAllMocks());

  it('hereda al plan vacío los auditores de la auditoría, con su marca de líder', async () => {
    const { servicio, planAuditoria } = crear({
      deAuditoria: [{ auditor_id: 5, auditor_lider: true }, { auditor_id: 6 }, { auditor_id: 6 }],
    });

    await expect(servicio.heredarAuditoresAuditoria(PLAN, AUDITORIA, 99)).resolves.toBe(2);

    expect(planAuditoria.post).toHaveBeenCalledTimes(2);
    expect(planAuditoria.post).toHaveBeenCalledWith('plan-mejoramiento-auditor', {
      plan_mejoramiento_id: PLAN,
      auditor_id: 5,
      asignado: true,
      asignado_por_id: 99,
      auditor_lider: true,
      activo: true,
    });
    expect(planAuditoria.post).toHaveBeenCalledWith('plan-mejoramiento-auditor', expect.objectContaining({ auditor_id: 6, auditor_lider: false }));
  });

  it('no toca un plan que ya tiene auditores (no duplica ni deshace una reasignación)', async () => {
    const { servicio, planAuditoria } = crear({ delPlan: [{ auditor_id: 8 }], deAuditoria: [{ auditor_id: 5 }] });

    await expect(servicio.heredarAuditoresAuditoria(PLAN, AUDITORIA, 99)).resolves.toBe(0);

    expect(planAuditoria.post).not.toHaveBeenCalled();
    expect(planAuditoria.get).toHaveBeenCalledTimes(1);
  });

  it('sin auditores en la auditoría no crea nada', async () => {
    const { servicio, planAuditoria } = crear({ deAuditoria: [] });
    await expect(servicio.heredarAuditoresAuditoria(PLAN, AUDITORIA, 99)).resolves.toBe(0);
    expect(planAuditoria.post).not.toHaveBeenCalled();
  });

  it('si un POST falla sigue con los demás y cuenta solo los creados', async () => {
    const { servicio, planAuditoria } = crear({
      deAuditoria: [{ auditor_id: 5 }, { auditor_id: 6 }],
      postFalla: (body) => body.auditor_id === 5,
    });

    await expect(servicio.heredarAuditoresAuditoria(PLAN, AUDITORIA, 99)).resolves.toBe(1);
    expect(planAuditoria.post).toHaveBeenCalledTimes(2);
    expect(console.warn).toHaveBeenCalled();
  });

  it('propaga el error si no puede consultar el plan', async () => {
    const { servicio } = crear({ consultaFalla: true });
    await expect(servicio.heredarAuditoresAuditoria(PLAN, AUDITORIA, 99)).rejects.toThrow('caído');
  });

  it('sin plan o sin auditoría no consulta nada', async () => {
    const { servicio, planAuditoria } = crear();
    await expect(servicio.heredarAuditoresAuditoria('', AUDITORIA, 99)).resolves.toBe(0);
    await expect(servicio.heredarAuditoresAuditoria(PLAN, '', 99)).resolves.toBe(0);
    expect(planAuditoria.get).not.toHaveBeenCalled();
  });

  it('consulta los auditores de la auditoría con nombre en el MID', async () => {
    const { servicio, planAuditoriaMid } = crear();

    await expect(servicio.auditoresDeLaAuditoria(AUDITORIA)).resolves.toEqual([
      { auditor_id: 5, auditor_nombre: 'Ana Pérez', auditor_lider: true },
      { auditor_id: 6, auditor_nombre: 'Luis Gómez', auditor_lider: false },
    ]);
    expect(planAuditoriaMid.get).toHaveBeenCalledWith(`auditor?query=auditoria_id:${AUDITORIA},asignado:true,activo:true&limit=0`);
  });
});
