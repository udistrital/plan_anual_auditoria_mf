import { FormBuilder } from '@angular/forms';
import { of, throwError } from 'rxjs';
import { ModalResponderRemisionComponent } from './modal-responder-remision.component';

/** La dependencia destino acepta o rechaza la remisión (#987, decisiones 22–25). */
describe('ModalResponderRemisionComponent', () => {
  const crear = (respuesta: any = { estado: 'rechazada', notificar: true, dependencia_origen_id: 14 }, falla?: any) => {
    const dialogRef = { close: jest.fn(), afterClosed: jest.fn(() => of(undefined)) };
    const dialog = { open: jest.fn() };
    const alertService = {
      showConfirmAlert: jest.fn(() => Promise.resolve({ value: true })),
      showSuccessAlert: jest.fn(),
      showErrorAlert: jest.fn(),
    };
    const remision = {
      remisionVigente: jest.fn(() => of({ observacion: 'Es de su competencia', dependencia_origen: { nombre: 'Rectoría' } })),
      responder: jest.fn(() => (falla ? throwError(() => falla) : of(respuesta))),
      rolAuditado: jest.fn(() => 'JEFE_DEPENDENCIA'),
    };
    const notificaciones = { notificar: jest.fn(() => Promise.resolve()) };
    const data = {
      hallazgo: { hallazgoId: 'h1', indice: '2.1', titulo: 'T', descripcion: '', expandido: false, acciones: [] },
      auditoria: { titulo: 'Auditoría' },
      planId: 'plan-1',
      destinoNombre: 'Oficina Jurídica',
    };
    const component = new ModalResponderRemisionComponent(
      data as any, dialogRef as any, dialog as any, new FormBuilder(), alertService as any, remision as any, notificaciones as any,
    );
    component.ngOnInit();
    return { component, dialogRef, alertService, remision, notificaciones };
  };
  const esperar = () => new Promise((r) => setTimeout(r, 0));

  it('carga la remisión vigente', () => {
    const { component, remision } = crear();
    expect(remision.remisionVigente).toHaveBeenCalledWith('h1');
    expect(component.remision.dependencia_origen.nombre).toBe('Rectoría');
    expect(component.cargando).toBe(false);
  });

  it('rechazar sin motivo no se permite ni llama al MID', async () => {
    const { component, remision } = crear();
    component.form.patchValue({ observacion: '   ' });
    expect(component.puedeRechazar).toBe(false);
    component.responder(false);
    await esperar();
    expect(remision.responder).not.toHaveBeenCalled();
  });

  it('rechazar con motivo llama al MID, avisa al origen (NOT-005) y cierra con «rechazada»', async () => {
    const { component, remision, notificaciones, dialogRef } = crear();
    component.form.patchValue({ observacion: ' No es de nuestra competencia ' });
    component.responder(false);
    await esperar();
    expect(remision.responder).toHaveBeenCalledWith('h1', false, ' No es de nuestra competencia ');
    expect(notificaciones.notificar).toHaveBeenCalledWith(expect.objectContaining({
      evento: 'remision_rechazada', planId: 'plan-1', dependenciaIds: [14], findingNumber: '2.1',
      destinationDependencyName: 'Oficina Jurídica', observaciones: 'No es de nuestra competencia',
    }));
    expect(dialogRef.close).toHaveBeenCalledWith('rechazada');
  });

  it('aceptar sin observación no notifica y cierra con «aceptada»', async () => {
    const { component, remision, notificaciones, dialogRef } = crear({ estado: 'aceptada', notificar: false });
    component.responder(true);
    await esperar();
    expect(remision.responder).toHaveBeenCalledWith('h1', true, '');
    expect(notificaciones.notificar).not.toHaveBeenCalled();
    expect(dialogRef.close).toHaveBeenCalledWith('aceptada');
  });

  it('la alerta de éxito se muestra cuando el diálogo ya se cerró (evita el aria-hidden en el root)', async () => {
    const { component, alertService, dialogRef } = crear({ estado: 'aceptada', notificar: false });
    component.responder(true);
    await esperar();
    expect(dialogRef.afterClosed).toHaveBeenCalled();
    expect(dialogRef.afterClosed.mock.invocationCallOrder[0]).toBeLessThan(dialogRef.close.mock.invocationCallOrder[0]);
    expect(alertService.showSuccessAlert).toHaveBeenCalledWith(expect.stringContaining('Aceptó la remisión'), 'Remisión aceptada');
  });

  it('un 409 del MID muestra su motivo y permite reintentar', async () => {
    const { component, alertService, dialogRef } = crear(undefined, { status: 409, error: { message: 'La remisión de este hallazgo ya fue respondida' } });
    component.responder(true);
    await esperar();
    expect(alertService.showErrorAlert).toHaveBeenCalledWith('La remisión de este hallazgo ya fue respondida');
    expect(dialogRef.close).not.toHaveBeenCalled();
    expect(component.enviando).toBe(false);
  });
});
