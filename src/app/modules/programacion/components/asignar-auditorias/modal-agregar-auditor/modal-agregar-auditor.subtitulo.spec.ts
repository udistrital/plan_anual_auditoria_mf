import { FormBuilder } from '@angular/forms';
import { of } from 'rxjs';
import { ModalAgregarAuditorComponent } from './modal-agregar-auditor.component';

describe('ModalAgregarAuditorComponent - nombre complementario (#974)', () => {
  let crud: any;

  const crear = (subtitulo: string | undefined, numeroConcreto?: number) => {
    const alertas = { showConfirmAlert: jest.fn(), showSuccessAlert: jest.fn(), showErrorAlert: jest.fn(), showAlert: jest.fn() } as any;
    alertas.showConfirmAlert.mockReturnValue(Promise.resolve({ isConfirmed: true }));
    const mid = { get: jest.fn() } as any;
    mid.get.mockReturnValue(of({ Data: [] }));
    crud = { put: jest.fn(), post: jest.fn(), delete: jest.fn() } as any;
    crud.put.mockReturnValue(of({ Status: 200 }));
    const autenticacion = { get: jest.fn() } as any;
    autenticacion.get.mockReturnValue(of({ Data: [] }));
    const usuario = { getPersonaId: jest.fn() } as any;
    usuario.getPersonaId.mockReturnValue(Promise.resolve(1));
    const dialogRef = { close: jest.fn() } as any;

    const component = new ModalAgregarAuditorComponent(
      alertas, new FormBuilder(), mid, crud, dialogRef, autenticacion, usuario,
      {
        auditoria: { _id: 'a1', titulo: 'Auditoría', subtitulo, tipo_evaluacion_id: [1], estado_id: 99 } as any,
        usuarioRol: 'AUDITOR',
        numeroConcreto,
      },
    );
    component.ngOnInit();
    return component;
  };

  const guardar = async (component: ModalAgregarAuditorComponent) => {
    component.guardarAuditoria();
    await Promise.resolve();
    await Promise.resolve();
    return crud.put.mock.calls.at(-1)[1];
  };

  it('sin subtítulo, el campo queda vacío y la guía muestra el número', () => {
    const component = crear(undefined, 2);

    expect(component.form.value.subtituloAuditoria).toBe('');
    expect(component.placeholderSubtitulo).toBe('Sin Subtítulo (#2)');
  });

  it('sin número, la guía es la genérica', () => {
    expect(crear(undefined).placeholderSubtitulo).toBe('Subtítulo de la Auditoría');
  });

  it('una guía guardada por error entra vacía', () => {
    expect(crear('Sin Subtítulo (#1)', 1).form.value.subtituloAuditoria).toBe('');
  });

  it('un subtítulo real se conserva', () => {
    expect(crear('Sede Macarena', 1).form.value.subtituloAuditoria).toBe('Sede Macarena');
  });

  it('si no se escribe nada, se guarda vacío y no la guía', async () => {
    const payload = await guardar(crear(undefined, 1));
    expect(payload.subtitulo).toBe('');
  });

  it('si el registro tenía la guía guardada, al guardarlo queda vacío', async () => {
    const payload = await guardar(crear('Sin Subtítulo (#1)', 1));
    expect(payload.subtitulo).toBe('');
  });

  it('lo que escribe el usuario se guarda sin espacios sobrantes', async () => {
    const component = crear(undefined, 1);
    component.form.patchValue({ subtituloAuditoria: '  Sede Macarena ' });

    const payload = await guardar(component);
    expect(payload.subtitulo).toBe('Sede Macarena');
  });
});
