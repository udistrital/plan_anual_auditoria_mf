import {
  codigoAuditoria,
  ContextoPlantillaPlan,
  correosDeDependencias,
  etiquetaRolRemitente,
  EventoNotificacionPlan,
  nombresDeDependencias,
  NOTIFICACIONES_PLAN,
  unirCorreos,
} from './notificaciones-plan-mejoramiento.utilidades';

const ctx: ContextoPlantillaPlan = {
  auditCode: '019',
  auditName: 'Sistema de Gestión Ambiental',
  planCode: 'PM-019',
  dependencyName: 'Administración Ambiental',
  auditorName: 'Ana Pérez',
  reviewComments: 'Falta la acción 3',
  businessDays: '5',
  dueDate: '2 de diciembre de 2026',
};

describe('notificaciones del plan de mejoramiento: plantillas propias', () => {
  const casos: Array<[EventoNotificacionPlan, string, string[]]> = [
    ['aprobacion_informe_final', 'SISIFO_PM_INFORME_FINAL_APROBADO', ['audit_code', 'audit_name', 'business_days', 'due_date']],
    ['envio_plan_revision', 'SISIFO_PM_PLAN_ENVIADO_REVISION', ['plan_code', 'audit_name', 'dependency_name']],
    ['rechazo_plan', 'SISIFO_PM_PLAN_RECHAZADO', ['plan_code', 'audit_name', 'auditor_name', 'review_comments']],
    ['aprobacion_plan', 'SISIFO_PM_PLAN_APROBADO', ['plan_code', 'audit_name', 'auditor_name']],
  ];

  it.each(casos)('%s usa la plantilla %s con las variables del catálogo', (evento, plantilla, variables) => {
    const definicion = NOTIFICACIONES_PLAN[evento];
    expect(definicion.plantilla).toBe(plantilla);
    expect(Object.keys(definicion.variables(ctx)).sort()).toEqual([...variables].sort());
  });

  it('NOT-001 informa el plazo de formulación', () => {
    const v = NOTIFICACIONES_PLAN.aprobacion_informe_final.variables(ctx);
    expect(v).toEqual({ audit_code: '019', audit_name: 'Sistema de Gestión Ambiental', business_days: '5', due_date: '2 de diciembre de 2026' });
  });

  it('NOT-007 lleva las observaciones y el nombre del auditor', () => {
    const v = NOTIFICACIONES_PLAN.rechazo_plan.variables(ctx);
    expect(v['review_comments']).toBe('Falta la acción 3');
    expect(v['auditor_name']).toBe('Ana Pérez');
  });

  it('ninguna variable queda indefinida', () => {
    for (const definicion of Object.values(NOTIFICACIONES_PLAN)) {
      for (const valor of Object.values(definicion.variables(ctx))) expect(valor).toEqual(expect.any(String));
    }
  });

  it('cada evento tiene plantilla y tipo de bitácora distintos', () => {
    const plantillas = Object.values(NOTIFICACIONES_PLAN).map((d) => d.plantilla);
    const tipos = Object.values(NOTIFICACIONES_PLAN).map((d) => d.tipoNotificacion);
    expect(new Set(plantillas).size).toBe(plantillas.length);
    expect(new Set(tipos).size).toBe(tipos.length);
    expect(plantillas.every((p) => p.startsWith('SISIFO_PM_'))).toBe(true);
  });
});

describe('notificaciones del plan de mejoramiento: destinatarios', () => {
  it('NOT-001 va a dependencias y a los auditores de la auditoría', () => {
    expect(NOTIFICACIONES_PLAN.aprobacion_informe_final.audiencia).toEqual({ dependencias: true, ejecutores: false, auditores: 'auditoria' });
  });

  it('NOT-006 va solo a los auditores del plan', () => {
    expect(NOTIFICACIONES_PLAN.envio_plan_revision.audiencia).toEqual({ dependencias: false, ejecutores: false, auditores: 'plan' });
  });

  it('NOT-007 y NOT-008 van a la dependencia y a sus ejecutores', () => {
    for (const evento of ['rechazo_plan', 'aprobacion_plan'] as const) {
      expect(NOTIFICACIONES_PLAN[evento].audiencia).toEqual({ dependencias: true, ejecutores: true, auditores: false });
    }
  });

  it('unirCorreos descarta vacíos y sin @, y quita duplicados sin distinguir mayúsculas', () => {
    expect(unirCorreos(['a@u.co', ' A@u.co ', '', null, 'sin-arroba', undefined], ['b@u.co', 'a@u.co'], null)).toEqual(['a@u.co', 'b@u.co']);
  });

  it('correosDeDependencias reúne jefe, asistente, dependencia y complementario', () => {
    const datos = [
      { jefe_correo: 'jefe@u.co', asistente_correo: 'asist@u.co', correo_dependencia: 'dep@u.co' },
      { jefe_correo: 'jefe@u.co', correo_complementario: 'comp@u.co' },
    ];
    expect(correosDeDependencias(datos)).toEqual(['jefe@u.co', 'asist@u.co', 'dep@u.co', 'comp@u.co']);
    expect(correosDeDependencias(undefined)).toEqual([]);
  });
});

describe('notificaciones del plan de mejoramiento: datos de la auditoría', () => {
  it('el código es el consecutivo OCI y, si falta, el número de auditoría', () => {
    expect(codigoAuditoria({ consecutivo_OCI: 'OCI-019', consecutivo_no_auditoria: 19 })).toBe('OCI-019');
    expect(codigoAuditoria({ consecutivo_no_auditoria: 19 })).toBe('19');
    expect(codigoAuditoria(undefined)).toBe('');
  });

  it('los nombres de dependencias no se repiten', () => {
    expect(nombresDeDependencias([{ dependencia_nombre: 'A' }, { dependencia_nombre: 'B' }, { dependencia_nombre: 'A' }, {}])).toBe('A, B');
    expect(nombresDeDependencias(null)).toBe('');
  });
});

describe('notificaciones del plan de mejoramiento: etiqueta del remitente', () => {
  it('distingue auditores de la dependencia y de la Jefatura', () => {
    expect(etiquetaRolRemitente('AUDITOR')).toBe('Auditor (a)');
    expect(etiquetaRolRemitente('AUDITOR_EXPERTO')).toBe('Auditor (a)');
    expect(etiquetaRolRemitente('JEFE_CONTROL_INTERNO')).toBe('Jefe OCI');
    expect(etiquetaRolRemitente('JEFE_DEPENDENCIA')).toBe('Dependencia Auditada');
    expect(etiquetaRolRemitente('ASISTENTE_DEPENDENCIA')).toBe('Dependencia Auditada');
    expect(etiquetaRolRemitente(null)).toBe('Dependencia Auditada');
  });
});
