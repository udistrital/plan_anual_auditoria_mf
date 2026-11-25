import { EMPTY, NEVER, of, throwError } from 'rxjs';
import { NotificacionesPlanMejoramientoService } from './notificaciones-plan-mejoramiento.service';

const PLAN = 'plan-1';
const AUDITORIA = 'aud-1';

const auditoria = {
  titulo: 'Auditoría de Contratación',
  vigencia_nombre: '2026',
  consecutivo_OCI: 'OCI-019',
  datos_dependencias: [
    { dependencia_id: 10, dependencia_nombre: 'Administración Ambiental', jefe_correo: 'jefe@u.co', asistente_correo: 'asist@u.co', correo_dependencia: 'dep@u.co' },
  ],
};

function crear(opciones: { envio?: any; auditoriaFalla?: boolean } = {}) {
  const planAuditoriaMid = {
    get: jest.fn((url: string): any => {
      if (url.startsWith('auditoria/')) return opciones.auditoriaFalla ? throwError(() => new Error('caído')) : of({ Data: auditoria });
      if (url.startsWith('plan-mejoramiento-auditor')) return of({ Data: [{ auditor_id: 1 }, { auditor_id: 2, asignado: false }, { auditor_id: 3 }] });
      return of({ Data: [] });
    }),
  };
  const planAuditoria = {
    get: jest.fn(() => of({ Data: [{ auditor_id: 7 }] })),
    planilla: jest.fn(() =>
      of({ Data: [{ plan_mejoramiento_id: PLAN, ejecutores: [{ usuario_id: 20 }] }, { plan_mejoramiento_id: 'otro', ejecutores: [{ usuario_id: 99 }] }] }),
    ),
  };
  const terceros = {
    getAuthenticatedUserTerceroIdentification: jest.fn(() => of({ NombreCompleto: 'Ana Pérez' })),
    getTerceroById: jest.fn((id: number) => of({ UsuarioWSO2: `u${id}@udistrital.edu.co` })),
  };
  const notificaciones = {
    enviarNotificacionPlantilla: jest.fn((..._args: any[]) => opciones.envio ?? of({ Status: 200 })),
  };
  const registro = { post: jest.fn(() => of({})) };

  const servicio = new NotificacionesPlanMejoramientoService(
    planAuditoriaMid as any,
    planAuditoria as any,
    terceros as any,
    notificaciones as any,
    registro as any,
  );
  return { servicio, planAuditoriaMid, planAuditoria, terceros, notificaciones, registro };
}

describe('NotificacionesPlanMejoramientoService', () => {
  beforeEach(() => jest.spyOn(console, 'warn').mockImplementation(() => undefined));
  afterEach(() => jest.restoreAllMocks());

  it('NOT-006 envía solo a los auditores asignados del plan y registra la bitácora del plan', async () => {
    const { servicio, notificaciones, registro } = crear();
    await servicio.notificar({ evento: 'envio_plan_revision', planId: PLAN, auditoriaId: AUDITORIA, rol: 'JEFE_DEPENDENCIA' });

    const [destinatarios, plantilla, variables] = (notificaciones.enviarNotificacionPlantilla.mock.calls as any[][])[0];
    expect(destinatarios.ToAddresses).toEqual(['u1@udistrital.edu.co', 'u3@udistrital.edu.co']);
    expect(plantilla).toBe('SISIFO_PM_PLAN_ENVIADO_REVISION');
    expect(variables).toEqual({ audit_code: 'OCI-019', audit_name: 'Auditoría de Contratación', dependency_name: 'Administración Ambiental' });

    const [bitacora] = (registro.post.mock.calls as any[][])[0];
    expect(bitacora.referencia_id).toBe(PLAN);
    expect(bitacora.referencia_tipo).toBe('PLAN MEJORAMIENTO');
    expect(bitacora.metadato.tipo_notificacion).toBe('plan_mejoramiento_envio_revision');
    expect(bitacora.plantilla).toBe('SISIFO_PM_PLAN_ENVIADO_REVISION');
  });

  it('NOT-007 va a la dependencia y a los ejecutores de este plan, con su plantilla', async () => {
    const { servicio, notificaciones } = crear();
    await servicio.notificar({ evento: 'rechazo_plan', planId: PLAN, auditoriaId: AUDITORIA, rol: 'AUDITOR_EXPERTO', observaciones: 'Falta la acción 3' });

    const [destinatarios, plantilla, variables] = (notificaciones.enviarNotificacionPlantilla.mock.calls as any[][])[0];
    expect(destinatarios.ToAddresses).toEqual(['jefe@u.co', 'asist@u.co', 'dep@u.co', 'u20@udistrital.edu.co']);
    expect(destinatarios.ToAddresses).not.toContain('u99@udistrital.edu.co');
    expect(plantilla).toBe('SISIFO_PM_PLAN_RECHAZADO');
    expect(variables).toEqual({ audit_code: 'OCI-019', audit_name: 'Auditoría de Contratación', auditor_name: 'Ana Pérez', review_comments: 'Falta la acción 3' });
  });

  it('NOT-001 va a la dependencia y a los auditores de la auditoría, con el plazo de formulación', async () => {
    const { servicio, notificaciones } = crear();
    await servicio.notificar({
      evento: 'aprobacion_informe_final',
      planId: PLAN,
      auditoriaId: AUDITORIA,
      rol: 'JEFE_CONTROL_INTERNO',
      fechaLimite: new Date('2026-12-02T12:00:00-05:00'),
    });

    const [destinatarios, plantilla, variables] = (notificaciones.enviarNotificacionPlantilla.mock.calls as any[][])[0];
    expect(destinatarios.ToAddresses).toEqual(['jefe@u.co', 'asist@u.co', 'dep@u.co', 'u7@udistrital.edu.co']);
    expect(plantilla).toBe('SISIFO_PM_INFORME_FINAL_APROBADO');
    expect(variables['business_days']).toBe('5');
    expect(variables['due_date']).toContain('2026');
    expect(variables['audit_code']).toBe('OCI-019');
  });

  it('con las notificaciones deshabilitadas (el envío no emite) no escribe la bitácora', async () => {
    const { servicio, registro } = crear({ envio: EMPTY });
    await servicio.notificar({ evento: 'aprobacion_plan', planId: PLAN, auditoriaId: AUDITORIA, rol: 'AUDITOR' });
    expect(registro.post).not.toHaveBeenCalled();
  });

  it('si la respuesta no es 200 no escribe la bitácora', async () => {
    const { servicio, registro } = crear({ envio: of({ Status: 500 }) });
    await servicio.notificar({ evento: 'aprobacion_plan', planId: PLAN, auditoriaId: AUDITORIA });
    expect(registro.post).not.toHaveBeenCalled();
  });

  it('sin destinatarios no envía', async () => {
    const { servicio, notificaciones, planAuditoriaMid } = crear();
    planAuditoriaMid.get.mockImplementation((url: string) =>
      url.startsWith('auditoria/') ? of({ Data: { titulo: 'X', datos_dependencias: [] } }) : of({ Data: [] }),
    );
    await servicio.notificar({ evento: 'envio_plan_revision', planId: PLAN, auditoriaId: AUDITORIA });
    expect(notificaciones.enviarNotificacionPlantilla).not.toHaveBeenCalled();
  });

  it('un fallo al consultar la auditoría no lanza error ni interrumpe el flujo', async () => {
    const { servicio, notificaciones } = crear({ auditoriaFalla: true });
    await expect(servicio.notificar({ evento: 'rechazo_plan', planId: PLAN, auditoriaId: AUDITORIA })).resolves.toBeUndefined();
    expect(notificaciones.enviarNotificacionPlantilla).not.toHaveBeenCalled();
  });
  it('si Terceros no responde al identificar a quien envía, el correo sale igual con el rol como nombre', async () => {
    jest.useFakeTimers();
    try {
      const { servicio, terceros, notificaciones } = crear();
      terceros.getAuthenticatedUserTerceroIdentification.mockReturnValue(NEVER as any);
      const pendiente = servicio.notificar({ evento: 'aprobacion_plan', planId: PLAN, auditoriaId: AUDITORIA, rol: 'AUDITOR' });
      await jest.advanceTimersByTimeAsync(8000);
      await pendiente;
      const [, , variables] = (notificaciones.enviarNotificacionPlantilla.mock.calls as any[][])[0];
      expect(variables['auditor_name']).toBe('Auditor (a)');
    } finally {
      jest.useRealTimers();
    }
  });
});
