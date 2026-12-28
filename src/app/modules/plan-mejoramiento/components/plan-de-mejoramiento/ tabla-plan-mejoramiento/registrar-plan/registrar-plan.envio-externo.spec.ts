import { AccionResumenPlan, planExternoListoParaEnviar } from './registrar-plan.utilidades';

const ESTADO = { PENDIENTE_REVISION: 7160, APROBADA: 7161, RECHAZADA: 7163 };
const estadosPermitidos = { pendiente: ESTADO.PENDIENTE_REVISION, conforme: ESTADO.APROBADA };

describe('planExternoListoParaEnviar', () => {
  const hallazgos = [{ _id: 'h1' }, { _id: 'h2' }];
  const validar = (acciones: AccionResumenPlan[], hallazgosValidar = hallazgos) =>
    planExternoListoParaEnviar(hallazgosValidar, acciones, estadosPermitidos);

  it('permite enviar cuando todos los hallazgos tienen acciones pendientes o conformes', () => {
    expect(validar([
      { hallazgo_id: 'h1', estado_id: ESTADO.PENDIENTE_REVISION },
      { hallazgo_id: { _id: 'h2' }, estado_id: ESTADO.APROBADA },
    ])).toBe(true);
  });

  it('considera pendientes las acciones que aún no tienen un estado dictaminado', () => {
    expect(validar([
      { hallazgo_id: 'h1' },
      { hallazgo_id: 'h2', estado_id: ESTADO.APROBADA },
    ])).toBe(true);
  });

  it('bloquea el envío si un hallazgo no tiene acciones o alguna está no conforme', () => {
    expect(validar([
      { hallazgo_id: 'h1', estado_id: ESTADO.PENDIENTE_REVISION },
    ])).toBe(false);
    expect(validar([
      { hallazgo_id: 'h1', estado_id: ESTADO.PENDIENTE_REVISION },
      { hallazgo_id: 'h2', estado_id: ESTADO.RECHAZADA },
    ])).toBe(false);
  });

  it('bloquea el envío cuando no hay hallazgos o acciones para validar', () => {
    expect(validar([], [])).toBe(false);
    expect(validar([])).toBe(false);
  });
});
