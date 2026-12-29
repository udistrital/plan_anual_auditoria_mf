import { of } from 'rxjs';
import { DependenciaFirmaPlan } from '../../../services/firma-plan-mejoramiento.service';
import { PanelFirmaPlanComponent } from './panel-firma-plan.component';

/** #987: antes de confirmar o generar se reconsultan los remitidos; con pendientes o si la consulta falla, no se sigue */
describe('PanelFirmaPlanComponent — bloqueo por hallazgos remitidos', () => {
  const dependencia = { dependencia_id: 10, nombre: 'Dependencia A' } as DependenciaFirmaPlan;
  let firmaPlan: any;
  let alertService: any;
  let panel: PanelFirmaPlanComponent;

  beforeEach(() => {
    firmaPlan = {
      confirmar: jest.fn(() => of({ confirmado: true })),
      generarDocumento: jest.fn(() => of({})),
      resumen: jest.fn(() => of(null)),
      mensajeError: jest.fn((_e: unknown, m: string) => m),
    };
    alertService = {
      showAlert: jest.fn(),
      showErrorAlert: jest.fn(),
      showSuccessAlert: jest.fn(() => Promise.resolve({})),
      showConfirmAlert: jest.fn(() => Promise.resolve({ value: true })),
    };
    panel = new PanelFirmaPlanComponent(firmaPlan, alertService, {} as any, { enviarNotificacion: jest.fn() } as any);
    panel.planMejoramientoId = 'plan-1';
    jest.spyOn(panel as any, 'cargar').mockImplementation(() => undefined);
  });

  it('confirma cuando la reconsulta no encuentra remitidos pendientes, aunque la pantalla tuviera un bloqueo viejo', async () => {
    panel.bloqueoRemitidos = 'motivo anterior';
    panel.verificarRemitidos = jest.fn(() => Promise.resolve(null));

    await panel.confirmar(dependencia);

    expect(panel.verificarRemitidos).toHaveBeenCalled();
    expect(firmaPlan.confirmar).toHaveBeenCalledWith('plan-1', 10, 0, null);
  });

  it('no confirma si la reconsulta encuentra remitidos pendientes y muestra el motivo vigente', async () => {
    panel.verificarRemitidos = jest.fn(() => Promise.resolve('Hay hallazgos remitidos sin formulación terminada: H-1'));

    await panel.confirmar(dependencia);

    expect(alertService.showAlert).toHaveBeenCalledWith('Hallazgos remitidos sin formulación terminada', 'Hay hallazgos remitidos sin formulación terminada: H-1');
    expect(alertService.showConfirmAlert).not.toHaveBeenCalled();
    expect(firmaPlan.confirmar).not.toHaveBeenCalled();
  });

  it('no confirma ni genera si la reconsulta falla', async () => {
    panel.verificarRemitidos = jest.fn(() => Promise.reject(new Error('502')));

    await panel.confirmar(dependencia);
    await panel.generarDocumento();

    expect(alertService.showErrorAlert).toHaveBeenCalledWith('No se pudo verificar el estado de los hallazgos remitidos. Intente nuevamente.');
    expect(firmaPlan.confirmar).not.toHaveBeenCalled();
    expect(firmaPlan.generarDocumento).not.toHaveBeenCalled();
  });

  it('sin función de reconsulta usa el bloqueo recibido por input', async () => {
    panel.bloqueoRemitidos = 'Hay hallazgos remitidos sin formulación terminada: H-2';

    await panel.generarDocumento();

    expect(alertService.showAlert).toHaveBeenCalledWith('Hallazgos remitidos sin formulación terminada', 'Hay hallazgos remitidos sin formulación terminada: H-2');
    expect(firmaPlan.generarDocumento).not.toHaveBeenCalled();
  });
});
