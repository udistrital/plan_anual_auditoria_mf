import { of, throwError } from 'rxjs';
import { ActividadesSeguimientoComponent } from './actividades-seguimiento.component';

/** El botón Continuar del paso Actividades solo avanza si las actividades quedaron guardadas */
describe('ActividadesSeguimientoComponent - validarActividadesGuardadas', () => {
  let planAuditoriaMid: { get: jest.Mock };
  let alertaService: { showAlert: jest.Mock; showErrorAlert: jest.Mock };
  let componente: ActividadesSeguimientoComponent;

  const crear = (respuesta: any) => {
    planAuditoriaMid = {
      get: jest.fn().mockReturnValue(respuesta instanceof Error ? throwError(() => respuesta) : of(respuesta)),
    };
    alertaService = { showAlert: jest.fn(), showErrorAlert: jest.fn() };
    componente = new ActividadesSeguimientoComponent(
      {} as any, { markForCheck: jest.fn() } as any, planAuditoriaMid as any, alertaService as any,
      {} as any, {} as any, {} as any, {} as any,
    );
    componente.idAuditoria = 'a1';
    jest.spyOn(componente, 'listaractividades').mockImplementation(() => undefined);
  };

  it('consulta las actividades guardadas de la auditoría', async () => {
    crear({ Data: [{ _id: '1' }] });
    componente.datos.data = [{ id: '1' }];

    await expect(componente.validarActividadesGuardadas()).resolves.toBe(true);
    expect(planAuditoriaMid.get).toHaveBeenCalledWith('actividad?query=auditoria_id:a1,activo:true&limit=0');
    expect(componente.listaractividades).not.toHaveBeenCalled();
  });

  it('no deja continuar si no hay actividades guardadas', async () => {
    crear({ Data: [] });

    await expect(componente.validarActividadesGuardadas()).resolves.toBe(false);
    expect(alertaService.showAlert).toHaveBeenCalledWith(
      'Sin actividades guardadas', 'Debe crear al menos una actividad antes de continuar.'
    );
  });

  it('refresca la tabla si no coincide con lo guardado', async () => {
    crear({ Data: [{ _id: '1' }, { _id: '2' }] });
    componente.datos.data = [{ id: '1' }];

    await expect(componente.validarActividadesGuardadas()).resolves.toBe(true);
    expect(componente.listaractividades).toHaveBeenCalled();
  });

  it('no deja continuar si no puede validar', async () => {
    crear(new Error('sin conexión'));
    jest.spyOn(console, 'error').mockImplementation(() => undefined);

    await expect(componente.validarActividadesGuardadas()).resolves.toBe(false);
    expect(alertaService.showErrorAlert).toHaveBeenCalled();
  });
});
