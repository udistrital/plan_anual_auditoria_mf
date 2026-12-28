import { EMPTY, NEVER, of, throwError } from 'rxjs';
import { environment } from '../../../environments/environment';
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

function crear(opciones: { envio?: any; auditoriaFalla?: boolean; bitacora?: any[]; responsables?: any[] } = {}) {
  const planAuditoriaMid = {
    get: jest.fn((url: string): any => {
      if (url.startsWith('auditoria/')) return opciones.auditoriaFalla ? throwError(() => new Error('caído')) : of({ Data: auditoria });
      if (url.startsWith('plan-mejoramiento-auditor')) return of({ Data: [{ auditor_id: 1 }, { auditor_id: 2, asignado: false }, { auditor_id: 3 }] });
      return of({ Data: [] });
    }),
  };
  const planAuditoria = {
    get: jest.fn((url: string): any => {
      if (url.startsWith('plan-mejoramiento/')) return of({ Data: { auditoria_id: AUDITORIA } });
      if (url.startsWith('responsable-accion')) return of({ Data: opciones.responsables ?? [{ dependencia_id: 10 }] });
      if (url.startsWith('notificacion')) return of({ Data: opciones.bitacora ?? [] });
      return of({ Data: [{ auditor_id: 7 }] });
    }),
    planilla: jest.fn(() =>
      of({ Data: [{ plan_mejoramiento_id: PLAN, ejecutores: [{ usuario_id: 20 }] }, { plan_mejoramiento_id: 'otro', ejecutores: [{ usuario_id: 99 }] }] }),
    ),
  };
  const terceros = {
    getAuthenticatedUserTerceroIdentification: jest.fn(() => of({ NombreCompleto: 'Ana Pérez' })),
    getTerceroById: jest.fn((id: number) => of({ UsuarioWSO2: `u${id}@udistrital.edu.co` })),
    getCorreosDependencia: jest.fn((id: number) => of([`jefe-${id}@u.co`, `asist-${id}@u.co`])),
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

  it('si la respuesta no es 200 la bitácora lo registra como fallido, no como enviado', async () => {
    const { servicio, registro } = crear({ envio: of({ Status: 500, Message: 'SES rechazó el envío' }) });
    await servicio.notificar({ evento: 'aprobacion_plan', planId: PLAN, auditoriaId: AUDITORIA });
    const [bitacora] = (registro.post.mock.calls as any[][])[0];
    expect(bitacora.metadato.estado_envio).toBe('fallido');
    expect(bitacora.metadato.error).toContain('SES rechazó el envío');
  });

  it('si el envío lanza un error queda registrado como fallido y el flujo no se interrumpe', async () => {
    const { servicio, registro } = crear({ envio: throwError(() => new Error('sin red')) });
    await expect(servicio.notificar({ evento: 'aprobacion_plan', planId: PLAN, auditoriaId: AUDITORIA })).resolves.toBeUndefined();
    const [bitacora] = (registro.post.mock.calls as any[][])[0];
    expect(bitacora.metadato.estado_envio).toBe('fallido');
    expect(bitacora.metadato.error).toBe('sin red');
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

describe('NotificacionesPlanMejoramientoService: Fase 5', () => {
  const original = environment.NOTIFICACIONES_POR_ACCION_HABILITADAS;
  beforeEach(() => {
    jest.spyOn(console, 'warn').mockImplementation(() => undefined);
    jest.spyOn(console, 'debug').mockImplementation(() => undefined);
  });
  afterEach(() => {
    environment.NOTIFICACIONES_POR_ACCION_HABILITADAS = original;
    jest.restoreAllMocks();
  });
  const llamada = (n: any) => (n.enviarNotificacionPlantilla.mock.calls as any[][])[0];

  it('NOT-002 avisa solo a los auditores recién asignados que no estaban en la auditoría', async () => {
    const { servicio, notificaciones } = crear();
    // la auditoría ya tiene al auditor 7: queda fuera; el 8 es nuevo
    await servicio.notificar({ evento: 'auditor_asignado', planId: PLAN, rol: 'AUDITOR_EXPERTO', auditorIds: [7, 8], excluirAuditoresDeLaAuditoria: true });
    const [destinatarios, plantilla, variables] = llamada(notificaciones);
    expect(destinatarios.ToAddresses).toEqual(['u8@udistrital.edu.co']);
    expect(plantilla).toBe('SISIFO_PM_AUDITOR_ASIGNADO');
    expect(variables).toEqual({ audit_code: 'OCI-019', audit_name: 'Auditoría de Contratación' });
  });

  it('si todos los auditores asignados ya estaban en la auditoría, no envía', async () => {
    const { servicio, notificaciones } = crear();
    await servicio.notificar({ evento: 'auditor_asignado', planId: PLAN, auditorIds: [7], excluirAuditoresDeLaAuditoria: true });
    expect(notificaciones.enviarNotificacionPlantilla).not.toHaveBeenCalled();
  });

  it('el ejecutor asignado recibe el aviso y los demás ejecutores no', async () => {
    const { servicio, notificaciones } = crear();
    await servicio.notificar({ evento: 'ejecutor_asignado', planId: PLAN, ejecutorUsuarioIds: [20] });
    const [destinatarios, plantilla, variables] = llamada(notificaciones);
    expect(destinatarios.ToAddresses).toEqual(['u20@udistrital.edu.co']);
    expect(plantilla).toBe('SISIFO_PM_EJECUTOR_ASIGNADO');
    expect(variables['dependency_name']).toBe('Administración Ambiental');
  });

  it('NOT-004 va a los jefes y asistentes de la dependencia destino, consultados en Terceros', async () => {
    const { servicio, notificaciones, terceros } = crear();
    await servicio.notificar({ evento: 'hallazgo_remitido', planId: PLAN, dependenciaIds: [99], findingNumber: '2.1.3' });
    const [destinatarios, plantilla, variables] = llamada(notificaciones);
    expect(terceros.getCorreosDependencia).toHaveBeenCalledWith(99);
    expect(destinatarios.ToAddresses).toEqual(['jefe-99@u.co', 'asist-99@u.co']);
    expect(plantilla).toBe('SISIFO_PM_HALLAZGO_REMITIDO');
    expect(variables).toEqual({ finding_number: '2.1.3', audit_code: 'OCI-019', audit_name: 'Auditoría de Contratación' });
  });

  it('NOT-019 va a las dependencias de la auditoría y nombra a la dependencia destino que terminó', async () => {
    const { servicio, notificaciones, terceros } = crear();
    await servicio.notificar({
      evento: 'remitido_terminado',
      planId: PLAN,
      findingNumber: '2.1',
      destinationDependencyName: 'Oficina Asesora de Planeación',
    });
    const [destinatarios, plantilla, variables] = llamada(notificaciones);
    expect(terceros.getCorreosDependencia).not.toHaveBeenCalled();
    expect(destinatarios.ToAddresses).toEqual(['jefe@u.co', 'asist@u.co', 'dep@u.co']);
    expect(plantilla).toBe('SISIFO_PM_REMITIDO_TERMINADO');
    expect(variables).toEqual({
      finding_number: '2.1',
      audit_code: 'OCI-019',
      audit_name: 'Auditoría de Contratación',
      dependency_name: 'Oficina Asesora de Planeación',
    });
  });

  it('NOT-005 va solo a la dependencia que remitió, con quien rechaza y el motivo', async () => {
    const { servicio, notificaciones, terceros } = crear();
    await servicio.notificar({
      evento: 'remision_rechazada',
      planId: PLAN,
      dependenciaIds: [99],
      findingNumber: '2.1',
      destinationDependencyName: 'Oficina Jurídica',
      observaciones: 'No es de nuestra competencia',
    });
    const [destinatarios, plantilla, variables] = llamada(notificaciones);
    expect(terceros.getCorreosDependencia).toHaveBeenCalledWith(99);
    expect(destinatarios.ToAddresses).toEqual(['jefe-99@u.co', 'asist-99@u.co']);
    expect(plantilla).toBe('SISIFO_PM_REMISION_RECHAZADA');
    expect(variables).toEqual({
      finding_number: '2.1',
      audit_code: 'OCI-019',
      audit_name: 'Auditoría de Contratación',
      target_dependency_name: 'Oficina Jurídica',
      rejection_reason: 'No es de nuestra competencia',
    });
  });

  it('una dependencia que ya viene en la auditoría usa esos correos y no consulta Terceros', async () => {
    const { servicio, notificaciones, terceros } = crear();
    await servicio.notificar({ evento: 'hallazgo_remitido', planId: PLAN, dependenciaIds: [10], findingNumber: '1.1' });
    expect(terceros.getCorreosDependencia).not.toHaveBeenCalled();
    expect(llamada(notificaciones)[0].ToAddresses).toEqual(['jefe@u.co', 'asist@u.co', 'dep@u.co']);
  });

  it('NOT-018 va a la dependencia, sus ejecutores y los auditores del plan, con las fechas', async () => {
    const { servicio, notificaciones } = crear();
    await servicio.notificar({
      evento: 'inicio_plan_modificado',
      planId: PLAN,
      auditoriaId: AUDITORIA,
      fechaAnterior: new Date('2026-12-01T12:00:00-05:00'),
      fechaNueva: new Date('2026-12-03T12:00:00-05:00'),
    });
    const [destinatarios, plantilla, variables] = llamada(notificaciones);
    expect(destinatarios.ToAddresses).toEqual(['jefe@u.co', 'asist@u.co', 'dep@u.co', 'u20@udistrital.edu.co', 'u1@udistrital.edu.co', 'u3@udistrital.edu.co']);
    expect(plantilla).toBe('SISIFO_PM_INICIO_PLAN_MODIFICADO');
    expect(variables['old_date']).toContain('diciembre de 2026');
    expect(variables['new_date']).not.toBe(variables['old_date']);
  });

  it('si falla la consulta de los auditores del plan, la dependencia y los ejecutores igual reciben el aviso', async () => {
    const { servicio, notificaciones, planAuditoriaMid } = crear();
    planAuditoriaMid.get.mockImplementation((url: string) =>
      url.startsWith('plan-mejoramiento-auditor') ? throwError(() => new Error('caído')) : url.startsWith('auditoria/') ? of({ Data: auditoria }) : of({ Data: [] }),
    );
    await servicio.notificar({
      evento: 'inicio_plan_modificado',
      planId: PLAN,
      auditoriaId: AUDITORIA,
      fechaAnterior: new Date('2026-12-01T12:00:00-05:00'),
      fechaNueva: new Date('2026-12-03T12:00:00-05:00'),
    });
    const [destinatarios] = llamada(notificaciones);
    expect(destinatarios.ToAddresses).toEqual(['jefe@u.co', 'asist@u.co', 'dep@u.co', 'u20@udistrital.edu.co']);
  });

  it('sin auditoría informada la toma del plan', async () => {
    const { servicio, planAuditoria, planAuditoriaMid } = crear();
    await servicio.notificar({ evento: 'aprobacion_plan', planId: PLAN });
    expect(planAuditoria.get).toHaveBeenCalledWith(`plan-mejoramiento/${PLAN}`);
    expect(planAuditoriaMid.get).toHaveBeenCalledWith(`auditoria/${AUDITORIA}`);
  });

  describe('por acción (un interruptor rápido para las cuatro)', () => {
    it('con NOTIFICACIONES_POR_ACCION_HABILITADAS en false las cuatro se apagan sin consultar nada', async () => {
      environment.NOTIFICACIONES_POR_ACCION_HABILITADAS = false;
      const { servicio, notificaciones, planAuditoriaMid, planAuditoria } = crear();
      for (const evento of ['dependencia_apoyo', 'cargue_bloqueado', 'cargue_habilitado', 'calificacion_registrada'] as const) {
        await servicio.notificar({ evento, planId: PLAN, accionId: 'acc-1', accionCode: '1', dependenciaIds: [10] });
      }
      expect(notificaciones.enviarNotificacionPlantilla).not.toHaveBeenCalled();
      expect(planAuditoriaMid.get).not.toHaveBeenCalled();
      expect(planAuditoria.get).not.toHaveBeenCalled();
    });

    it('el interruptor por acción no afecta a las demás notificaciones', async () => {
      environment.NOTIFICACIONES_POR_ACCION_HABILITADAS = false;
      const { servicio, notificaciones } = crear();
      await servicio.notificar({ evento: 'aprobacion_plan', planId: PLAN, auditoriaId: AUDITORIA });
      expect(notificaciones.enviarNotificacionPlantilla).toHaveBeenCalledTimes(1);
    });

    it('encendidas, NOT-009 va a las dependencias responsables de la acción y a sus ejecutores', async () => {
      const { servicio, notificaciones, planAuditoria } = crear({ responsables: [{ dependencia_id: 10 }, { dependencia_id: 55 }] });
      await servicio.notificar({ evento: 'cargue_bloqueado', planId: PLAN, accionId: 'acc-1', accionCode: '2.1.3-1', rol: 'AUDITOR' });
      expect(planAuditoria.get).toHaveBeenCalledWith('responsable-accion?query=accion_mejora_id:acc-1,activo:true&limit=0');
      const [destinatarios, plantilla, variables] = llamada(notificaciones);
      expect(destinatarios.ToAddresses).toEqual(expect.arrayContaining(['jefe@u.co', 'jefe-55@u.co', 'u20@udistrital.edu.co']));
      expect(plantilla).toBe('SISIFO_PM_CARGUE_BLOQUEADO');
      expect(variables['accion_code']).toBe('2.1.3-1');
    });

    it('NOT-011 envía la calificación de la acción', async () => {
      const { servicio, notificaciones } = crear();
      await servicio.notificar({ evento: 'calificacion_registrada', planId: PLAN, accionId: 'acc-1', accionCode: '3', calificacion: 85 });
      const [, plantilla, variables] = llamada(notificaciones);
      expect(plantilla).toBe('SISIFO_PM_CALIFICACION_REGISTRADA');
      expect(variables).toEqual({ accion_code: '3', compliance_percentage: '85', audit_code: 'OCI-019', audit_name: 'Auditoría de Contratación' });
    });

    it('NOT-003 va solo a la dependencia de apoyo vinculada, con su nombre', async () => {
      const { servicio, notificaciones } = crear();
      await servicio.notificar({
        evento: 'dependencia_apoyo', planId: PLAN, dependenciaIds: [77], accionCode: '2', findingNumber: '1.1', supportDependencyName: 'Oficina de Planeación',
      });
      const [destinatarios, , variables] = llamada(notificaciones);
      expect(destinatarios.ToAddresses).toEqual(['jefe-77@u.co', 'asist-77@u.co']);
      expect(variables['support_dependency_name']).toBe('Oficina de Planeación');
      expect(variables['accion_code']).toBe('2');
      expect(variables['finding_number']).toBe('1.1');
    });

    it('no repite el mismo día la misma notificación para los mismos destinatarios', async () => {
      const hoy = new Date().toISOString();
      const bitacora = [{ fecha_envio: hoy, metadato: { tipo_notificacion: 'plan_mejoramiento_cargue_habilitado', accion_id: 'acc-1', destinatarios_to: ['U20@udistrital.edu.co', 'dep@u.co', 'asist@u.co', 'jefe@u.co'] } }];
      const { servicio, notificaciones } = crear({ bitacora });
      await servicio.notificar({ evento: 'cargue_habilitado', planId: PLAN, accionId: 'acc-1', accionCode: '1' });
      expect(notificaciones.enviarNotificacionPlantilla).not.toHaveBeenCalled();
    });

    it('dos acciones distintas del mismo plan, el mismo día y para los mismos destinatarios salen las dos', async () => {
      const { servicio, notificaciones } = crear();
      await servicio.notificar({ evento: 'cargue_bloqueado', planId: PLAN, accionId: 'acc-1', accionCode: '1' });
      await servicio.notificar({ evento: 'cargue_bloqueado', planId: PLAN, accionId: 'acc-2', accionCode: '2' });
      const codigos = (notificaciones.enviarNotificacionPlantilla.mock.calls as any[][]).map((c) => c[2]['accion_code']);
      expect(codigos).toEqual(['1', '2']);
    });

    it('un aviso de hoy de otra acción en la bitácora no impide el de esta acción', async () => {
      const bitacora = [{ fecha_envio: new Date().toISOString(), metadato: { tipo_notificacion: 'plan_mejoramiento_cargue_habilitado', accion_id: 'acc-9', destinatarios_to: ['U20@udistrital.edu.co', 'dep@u.co', 'asist@u.co', 'jefe@u.co'] } }];
      const { servicio, notificaciones } = crear({ bitacora });
      await servicio.notificar({ evento: 'cargue_habilitado', planId: PLAN, accionId: 'acc-1', accionCode: '1' });
      expect(notificaciones.enviarNotificacionPlantilla).toHaveBeenCalledTimes(1);
    });

    it('la misma acción repetida el mismo día se sigue enviando una sola vez', async () => {
      const { servicio, notificaciones } = crear();
      const entrada = { evento: 'cargue_bloqueado' as const, planId: PLAN, accionId: 'acc-1', accionCode: '1' };
      await servicio.notificar(entrada);
      await servicio.notificar(entrada);
      expect(notificaciones.enviarNotificacionPlantilla).toHaveBeenCalledTimes(1);
    });

    it('un envío fallido de hoy en la bitácora no cuenta: el aviso se puede reintentar', async () => {
      const bitacora = [{ fecha_envio: new Date().toISOString(), metadato: { tipo_notificacion: 'plan_mejoramiento_cargue_habilitado', accion_id: 'acc-1', estado_envio: 'fallido', destinatarios_to: ['U20@udistrital.edu.co', 'dep@u.co', 'asist@u.co', 'jefe@u.co'] } }];
      const { servicio, notificaciones } = crear({ bitacora });
      await servicio.notificar({ evento: 'cargue_habilitado', planId: PLAN, accionId: 'acc-1', accionCode: '1' });
      expect(notificaciones.enviarNotificacionPlantilla).toHaveBeenCalledTimes(1);
    });

    it('la bitácora guarda la acción y el estado del envío', async () => {
      const { servicio, registro } = crear();
      await servicio.notificar({ evento: 'cargue_bloqueado', planId: PLAN, accionId: 'acc-1', accionCode: '1' });
      const [bitacora] = (registro.post.mock.calls as any[][])[0];
      expect(bitacora.metadato.accion_id).toBe('acc-1');
      expect(bitacora.metadato.estado_envio).toBe('enviado');
    });

    it('una consulta de la bitácora que no responde no deja el aviso esperando para siempre', async () => {
      jest.useFakeTimers();
      try {
        const { servicio, planAuditoria, notificaciones } = crear();
        const original = planAuditoria.get.getMockImplementation()!;
        planAuditoria.get.mockImplementation((url: string) => (url.startsWith('notificacion') ? (NEVER as any) : original(url)));
        const pendiente = servicio.notificar({ evento: 'cargue_bloqueado', planId: PLAN, accionId: 'acc-1', accionCode: '1' });
        await jest.advanceTimersByTimeAsync(15000);
        await pendiente;
        expect(notificaciones.enviarNotificacionPlantilla).toHaveBeenCalledTimes(1);
      } finally {
        jest.useRealTimers();
      }
    });

    it('dos avisos casi simultáneos iguales salen una sola vez aunque la bitácora aún esté vacía', async () => {
      const { servicio, notificaciones } = crear();
      const entrada = { evento: 'cargue_bloqueado' as const, planId: PLAN, accionId: 'acc-1', accionCode: '1' };
      await Promise.all([servicio.notificar(entrada), servicio.notificar(entrada), servicio.notificar(entrada)]);
      expect(notificaciones.enviarNotificacionPlantilla).toHaveBeenCalledTimes(1);
    });

    it('si el envío no fue exitoso se libera la reserva y se puede reintentar', async () => {
      const { servicio, notificaciones } = crear({ envio: of({ Status: 500 }) });
      const entrada = { evento: 'cargue_bloqueado' as const, planId: PLAN, accionId: 'acc-1', accionCode: '1' };
      await servicio.notificar(entrada);
      await servicio.notificar(entrada);
      expect(notificaciones.enviarNotificacionPlantilla).toHaveBeenCalledTimes(2);
    });

    it('con las notificaciones deshabilitadas (el envío no emite) tampoco queda reservada', async () => {
      const { servicio, notificaciones } = crear({ envio: EMPTY });
      const entrada = { evento: 'cargue_habilitado' as const, planId: PLAN, accionId: 'acc-1', accionCode: '1' };
      await servicio.notificar(entrada);
      await servicio.notificar(entrada);
      expect(notificaciones.enviarNotificacionPlantilla).toHaveBeenCalledTimes(2);
    });

    it('acciones con otros destinatarios no se agrupan entre sí', async () => {
      const { servicio, notificaciones } = crear({ responsables: [{ dependencia_id: 55 }] });
      await servicio.notificar({ evento: 'cargue_bloqueado', planId: PLAN, accionId: 'acc-1', accionCode: '1' });
      const otra = crear({ responsables: [{ dependencia_id: 66 }] });
      await otra.servicio.notificar({ evento: 'cargue_bloqueado', planId: PLAN, accionId: 'acc-2', accionCode: '2' });
      expect(notificaciones.enviarNotificacionPlantilla).toHaveBeenCalledTimes(1);
      expect(otra.notificaciones.enviarNotificacionPlantilla).toHaveBeenCalledTimes(1);
    });

    it('sí envía si la anterior fue de otro día o de otros destinatarios', async () => {
      const ayer = new Date(Date.now() - 36 * 3600 * 1000).toISOString();
      const bitacora = [
        { fecha_envio: ayer, metadato: { tipo_notificacion: 'plan_mejoramiento_cargue_habilitado', destinatarios_to: ['jefe@u.co', 'asist@u.co', 'dep@u.co', 'u20@udistrital.edu.co'] } },
        { fecha_envio: new Date().toISOString(), metadato: { tipo_notificacion: 'plan_mejoramiento_cargue_habilitado', destinatarios_to: ['otra@u.co'] } },
      ];
      const { servicio, notificaciones } = crear({ bitacora });
      await servicio.notificar({ evento: 'cargue_habilitado', planId: PLAN, accionId: 'acc-1', accionCode: '1' });
      expect(notificaciones.enviarNotificacionPlantilla).toHaveBeenCalledTimes(1);
    });
  });

  it('un arreglo de dependencias acotado vacío no se amplía a todas las de la auditoría', async () => {
    const { servicio, notificaciones } = crear();
    await servicio.notificar({ evento: 'hallazgo_remitido', planId: PLAN, auditoriaId: AUDITORIA, dependenciaIds: [], findingNumber: '1' });
    expect(notificaciones.enviarNotificacionPlantilla).not.toHaveBeenCalled();
  });

  it('si no se encuentra la auditoría del plan no consulta ni envía', async () => {
    const { servicio, notificaciones, planAuditoria, planAuditoriaMid } = crear();
    planAuditoria.get.mockImplementation((url: string) => (url.startsWith('plan-mejoramiento/') ? of({ Data: null }) : of({ Data: [] })));
    await servicio.notificar({ evento: 'aprobacion_plan', planId: PLAN });
    expect(planAuditoriaMid.get).not.toHaveBeenCalled();
    expect(notificaciones.enviarNotificacionPlantilla).not.toHaveBeenCalled();
  });
});
