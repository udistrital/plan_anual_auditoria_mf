import { of } from 'rxjs';
import { TablaHallazgosComponent } from './tabla-hallazgos.component';

/** Reglas de los hallazgos remitidos en la tabla (#987): quién edita, chip y marcar/reabrir. */
describe('TablaHallazgosComponent - hallazgos remitidos', () => {
  const ORIGEN = 10;
  const DESTINO = 20;

  const crear = (dependenciasPersona: number[] | null, terminado = false, acciones = 1, notificar = true) => {
    const planAuditoriaMid = { put: jest.fn(() => of({ Data: { notificar } })), get: jest.fn() };
    const alertService = {
      showAlert: jest.fn(),
      showConfirmAlert: jest.fn(() => Promise.resolve({ value: true })),
      showSuccessAlert: jest.fn(),
      showErrorAlert: jest.fn(),
    };
    const rolService = { getRolPrioritario: jest.fn(() => 'JEFE_DEPENDENCIA') };
    const notificaciones = { notificar: jest.fn(() => Promise.resolve()) };
    const component = new (TablaHallazgosComponent as any)(
      {}, { markForCheck: jest.fn() }, planAuditoriaMid, alertService, {}, {}, rolService, {}, {}, notificaciones,
    );
    component.cargarDatos = jest.fn();
    component.planMejoramientoId = 'plan-1';
    component.auditoriaId = 'auditoria-1';
    component.usuarioId = 7;
    component.alcance = dependenciasPersona
      ? { dependencia_ids: dependenciasPersona, dependencias_auditoria: [ORIGEN], es_dependencia_auditoria: dependenciasPersona.includes(ORIGEN) }
      : null;
    component.hallazgos = [
      { hallazgoId: 'h-remitido', indice: '2.1', titulo: '', descripcion: '', expandido: false, dependenciaResponsableIds: [DESTINO],
        acciones: Array.from({ length: acciones }, (_, i) => ({ numero: String(i + 1) })) },
      { hallazgoId: 'h-propio', indice: '2.2', titulo: '', descripcion: '', expandido: false, dependenciaResponsableIds: [], acciones: [] },
    ];
    component.remitidos = [{
      hallazgo_id: 'h-remitido', no_hallazgo: '2.1', dependencia_responsable_id: [DESTINO], dependencia_origen_id: ORIGEN,
      acciones, formulacion_terminada: terminado, fecha_formulacion_terminada: null, formulacion_terminada_por: null,
      dependencia_responsable_nombre: 'Oficina Jurídica',
    }];
    return { component, planAuditoriaMid, alertService, notificaciones };
  };

  it('el origen ve el remitido en solo lectura, con el chip y solo el histórico', () => {
    const { component } = crear([ORIGEN]);
    expect(component.esRemitidoAjeno('h-remitido')).toBe(true);
    expect(component.accionesDe('h-remitido')).toEqual([]);
    expect(component.utilidadesDe('h-remitido')).toEqual(['Histórico de Remisiones']);
    expect(component.chipRemitido('h-remitido').texto).toBe('Remitido a Oficina Jurídica · 1 acción · En formulación');
    expect(component.esRemitidoAjeno('h-propio')).toBe(false);
  });

  it('el auditor (sin alcance) también ve el remitido como ajeno y el chip «Terminado»', () => {
    const { component } = crear(null, true, 3);
    expect(component.esRemitidoAjeno('h-remitido')).toBe(true);
    expect(component.chipRemitido('h-remitido')).toEqual({ texto: 'Remitido a Oficina Jurídica · 3 acciones · Terminado', terminado: true });
  });

  it('el destino formula y puede marcar la formulación terminada', () => {
    const { component } = crear([DESTINO]);
    expect(component.esDestino).toBe(true);
    expect(component.esRemitidoPropio('h-remitido')).toBe(true);
    expect(component.accionesDe('h-remitido')).toEqual(['Editar Acción', 'Eliminar Acción']);
    expect(component.utilidadesDe('h-remitido')).toContain('Marcar formulación terminada');
  });

  it('con la formulación terminada el destino no agrega, edita ni remite: solo reabre', () => {
    const { component } = crear([DESTINO], true);
    expect(component.accionesDe('h-remitido')).toEqual([]);
    expect(component.utilidadesDe('h-remitido')).toEqual(['Histórico de Remisiones', 'Reabrir formulación']);
  });

  it('marcar sin acciones avisa y no llama al MID', async () => {
    const { component, planAuditoriaMid, alertService } = crear([DESTINO], false, 0);
    component.realizarAccionHallazgo('h-remitido', 'Marcar formulación terminada');
    await Promise.resolve();
    expect(alertService.showAlert).toHaveBeenCalled();
    expect(planAuditoriaMid.put).not.toHaveBeenCalled();
  });

  it('marcar llama al MID y avisa a las dependencias de la auditoría (NOT-019)', async () => {
    const { component, planAuditoriaMid, notificaciones } = crear([DESTINO]);
    component.realizarAccionHallazgo('h-remitido', 'Marcar formulación terminada');
    await new Promise((r) => setTimeout(r, 0));
    expect(planAuditoriaMid.put).toHaveBeenCalledWith('hallazgo-remision/formulacion/h-remitido',
      { terminada: true, usuario_id: 7, usuario_rol: 'JEFE_DEPENDENCIA' });
    expect(notificaciones.notificar).toHaveBeenCalledWith(expect.objectContaining({
      evento: 'remitido_terminado', findingNumber: '2.1', destinationDependencyName: 'Oficina Jurídica',
    }));
    // Sin dependenciaIds: la audiencia por defecto son las dependencias de la auditoría, no la intermedia de una re-remisión
    expect((notificaciones.notificar.mock.calls[0] as any[])[0].dependenciaIds).toBeUndefined();
  });

  it('si el MID no pide aviso (el hallazgo volvió a la auditoría) marca sin NOT-019', async () => {
    const { component, planAuditoriaMid, notificaciones } = crear([DESTINO], false, 1, false);
    component.realizarAccionHallazgo('h-remitido', 'Marcar formulación terminada');
    await new Promise((r) => setTimeout(r, 0));
    expect(planAuditoriaMid.put).toHaveBeenCalled();
    expect(notificaciones.notificar).not.toHaveBeenCalled();
  });

  it('remisión sin aceptar: el destino solo la revisa o consulta el histórico, sin formular', () => {
    const { component } = crear([DESTINO], false, 0);
    component.remitidos[0].estado_remision = 'pendiente';
    expect(component.pendienteDeAceptacion('h-remitido')).toBe(true);
    expect(component.utilidadesDe('h-remitido')).toEqual(['Revisar remisión', 'Histórico de Remisiones']);
    expect(component.accionesDe('h-remitido')).toEqual([]);
    expect(component.getIconoUtilidad('Revisar remisión')).toBe('fact_check');
  });

  it('remisión sin aceptar: el origen ve «Pendiente de aceptación» en el chip', () => {
    const { component } = crear([ORIGEN]);
    component.remitidos[0].estado_remision = 'pendiente';
    expect(component.pendienteDeAceptacion('h-remitido')).toBe(false);
    expect(component.chipRemitido('h-remitido')).toEqual({ texto: 'Remitido a Oficina Jurídica · Pendiente de aceptación', terminado: false });
  });

  it('remisión aceptada: el destino formula como antes', () => {
    const { component } = crear([DESTINO]);
    component.remitidos[0].estado_remision = 'aceptada';
    expect(component.pendienteDeAceptacion('h-remitido')).toBe(false);
    expect(component.utilidadesDe('h-remitido')).toContain('Marcar formulación terminada');
  });

  it('reabrir llama al MID sin avisar', async () => {
    const { component, planAuditoriaMid, notificaciones } = crear([DESTINO], true);
    component.realizarAccionHallazgo('h-remitido', 'Reabrir formulación');
    await new Promise((r) => setTimeout(r, 0));
    expect(planAuditoriaMid.put).toHaveBeenCalledWith('hallazgo-remision/formulacion/h-remitido',
      expect.objectContaining({ terminada: false }));
    expect(notificaciones.notificar).not.toHaveBeenCalled();
  });
});
