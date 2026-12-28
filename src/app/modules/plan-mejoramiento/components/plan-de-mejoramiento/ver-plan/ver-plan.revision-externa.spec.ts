import { environment } from 'src/environments/environment';
import { VerPlanComponent } from './ver-plan.component';

const PLAN = environment.AUDITORIA_ESTADO.PLAN_MEJORAMIENTO;
const ACCION = environment.ACCION_MEJORA_ESTADOS;

function crearComponente(esExterna: boolean, estadoPlanId: number, estadosAcciones: number[]): VerPlanComponent {
  const component = Object.create(VerPlanComponent.prototype) as VerPlanComponent;
  component.esExterna = esExterna;
  component.estadoPlanId = estadoPlanId;
  component.accionesPlan = estadosAcciones.map(estadoId => ({ estadoId, hallazgoId: 'h1' }));
  (component as any).rolService = { permisoCreacion: jest.fn().mockReturnValue(true) };
  return component;
}

describe('VerPlanComponent - revisión incremental externa', () => {
  it('mantiene habilitado el dictamen de acciones pendientes tras el primer rechazo externo', () => {
    const component = crearComponente(true, PLAN.RECHAZADO_PLAN_MEJORAMIENTO, [
      ACCION.RECHAZADA,
      ACCION.PENDIENTE_REVISION,
    ]);

    expect(component.modoRevision).toBe(true);
  });

  it('espera el reenvío manual cuando ya no quedan acciones rechazadas', () => {
    const component = crearComponente(true, PLAN.RECHAZADO_PLAN_MEJORAMIENTO, [
      ACCION.PENDIENTE_REVISION,
      ACCION.APROBADA,
    ]);

    expect(component.modoRevision).toBe(false);
  });

  it('no habilita dictámenes para planes internos rechazados', () => {
    const component = crearComponente(false, PLAN.RECHAZADO_PLAN_MEJORAMIENTO, [
      ACCION.RECHAZADA,
      ACCION.PENDIENTE_REVISION,
    ]);

    expect(component.modoRevision).toBe(false);
  });
});
