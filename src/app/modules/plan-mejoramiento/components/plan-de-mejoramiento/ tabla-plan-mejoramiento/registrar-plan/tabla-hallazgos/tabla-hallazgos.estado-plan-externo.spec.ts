import { of } from 'rxjs';
import { environment } from 'src/environments/environment';
import { TablaHallazgosComponent } from './tabla-hallazgos.component';

const PLAN = environment.AUDITORIA_ESTADO.PLAN_MEJORAMIENTO;
const ACCION = environment.ACCION_MEJORA_ESTADOS;

function crearComponente(planAuditoriaService: any): TablaHallazgosComponent {
  return new (TablaHallazgosComponent as any)(
    planAuditoriaService, {}, {}, {}, {}, {}, {}, {}, {}, {},
  );
}

describe('TablaHallazgosComponent - estado global de planes externos', () => {
  it('pasa el plan a rechazado cuando el auditor rechaza una acción externa', async () => {
    const planAuditoriaService = {
      get: jest.fn().mockReturnValue(of({ Data: { estado_id: PLAN.REVISION_PLAN_MEJORAMIENTO_AUDITOR } })),
      post: jest.fn().mockReturnValue(of({ Data: {} })),
    };
    const component = crearComponente(planAuditoriaService);
    component.esExterna = true;
    component.planMejoramientoId = 'plan-externo';
    component.usuarioId = 25;
    component.role = 'AUDITOR';
    const emitirEstado = jest.spyOn(component.estadoPlanCambiado, 'emit');

    await (component as any).registrarEstadoPlanExterno(
      PLAN.RECHAZADO_PLAN_MEJORAMIENTO,
      'La acción requiere correcciones.',
    );

    expect(planAuditoriaService.post).toHaveBeenCalledWith(
      'plan-mejoramiento-estado',
      expect.objectContaining({
        plan_mejoramiento_id: 'plan-externo',
        usuario_id: 25,
        estado_id: PLAN.RECHAZADO_PLAN_MEJORAMIENTO,
        fase_id: environment.AUDITORIA_FASE.PLAN_MEJORAMIENTO,
      }),
    );
    expect(emitirEstado).toHaveBeenCalledWith(PLAN.RECHAZADO_PLAN_MEJORAMIENTO);
  });

  it('aprueba el plan externo cuando todas sus acciones están aprobadas', async () => {
    const planAuditoriaService = {
      get: jest.fn()
        .mockReturnValueOnce(of({ Data: [{ estado_id: ACCION.APROBADA }, { estado_id: ACCION.APROBADA }] }))
        .mockReturnValueOnce(of({ Data: { estado_id: PLAN.REVISION_PLAN_MEJORAMIENTO_AUDITOR } })),
      post: jest.fn().mockReturnValue(of({ Data: {} })),
    };
    const component = crearComponente(planAuditoriaService);
    component.esExterna = true;
    component.planMejoramientoId = 'plan-externo';
    component.usuarioId = 25;
    component.role = 'AUDITOR';
    const emitirEstado = jest.spyOn(component.estadoPlanCambiado, 'emit');

    await (component as any).aprobarPlanExternoSiTodasLasAccionesEstanAprobadas('Todas conformes.');

    expect(planAuditoriaService.post).toHaveBeenCalledWith(
      'plan-mejoramiento-estado',
      expect.objectContaining({
        plan_mejoramiento_id: 'plan-externo',
        usuario_id: 25,
        estado_id: PLAN.APROBADO_PLAN_MEJORAMIENTO,
        fase_id: environment.AUDITORIA_FASE.PLAN_MEJORAMIENTO,
      }),
    );
    expect(emitirEstado).toHaveBeenCalledWith(PLAN.APROBADO_PLAN_MEJORAMIENTO);
  });

  it('no aprueba el plan externo mientras alguna acción siga pendiente o rechazada', async () => {
    const planAuditoriaService = {
      get: jest.fn().mockReturnValue(of({ Data: [
        { estado_id: ACCION.APROBADA },
        { estado_id: ACCION.PENDIENTE_REVISION },
      ] })),
      post: jest.fn(),
    };
    const component = crearComponente(planAuditoriaService);
    component.esExterna = true;
    component.planMejoramientoId = 'plan-externo';

    await (component as any).aprobarPlanExternoSiTodasLasAccionesEstanAprobadas('');

    expect(planAuditoriaService.post).not.toHaveBeenCalled();
    expect(planAuditoriaService.get).toHaveBeenCalledTimes(1);
  });

  it('deja el plan rechazado tras corregir una acción y espera el envío manual', () => {
    const planAuditoriaService = {
      post: jest.fn().mockReturnValue(of({ Data: {} })),
    };
    const component = crearComponente(planAuditoriaService);
    component.esExterna = true;
    component.planMejoramientoId = 'plan-externo';
    const emitirEstado = jest.spyOn(component.estadoPlanCambiado, 'emit');
    (component as any).planAuditoriaMid = { put: jest.fn().mockReturnValue(of({ Data: {} })) };
    (component as any).sincronizarResponsables = (...args: any[]) => args[4]([]);
    (component as any).notificarDependenciasDeApoyo = jest.fn();
    (component as any).recargarTrasCambio = jest.fn();
    (component as any).alertService = { showSuccessAlert: jest.fn() };

    (component as any).actualizarAccion(
      { accion: {}, responsablesNuevos: [], responsablesAEliminar: [], responsablesActualizar: [] },
      { accionId: 'accion-1', numero: '1', estadoId: ACCION.RECHAZADA },
      { hallazgoId: 'hallazgo-1' },
    );

    expect(planAuditoriaService.post).toHaveBeenCalledWith(
      'accion-mejora-estado',
      expect.objectContaining({ estado_id: ACCION.PENDIENTE_REVISION }),
    );
    expect(planAuditoriaService.post).not.toHaveBeenCalledWith(
      'plan-mejoramiento-estado',
      expect.anything(),
    );
    expect(emitirEstado).not.toHaveBeenCalled();
  });
});
