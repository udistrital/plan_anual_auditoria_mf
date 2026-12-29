import { of } from 'rxjs';
import { ModalHistorialRechazosComponent } from 'src/app/shared/elements/components/dialogs/modal-historial-rechazos/modal-historial-rechazos.component';
import { environment } from 'src/environments/environment';
import { ModalRechazoAuditoriaEjecucionComponent } from '../revision-documentos/modal-rechazo-auditoria/modal-rechazo-auditoria.component';
import { TablaAuditoriasInternasComponent } from './tabla-auditorias-internas.component';

const EJEC = environment.AUDITORIA_ESTADO.EJECUCION;
const DOC = environment.TIPO_DOCUMENTO_PARAMETROS;

describe('TablaAuditoriasInternasComponent - observaciones al enviar al Jefe', () => {
  const crear = (resultadoModal: string | null | undefined) => {
    const component: any = Object.create(TablaAuditoriasInternasComponent.prototype);
    Object.assign(component, {
      dialog: { open: jest.fn(() => ({ afterClosed: () => of(resultadoModal) })) },
      userService: { getPersonaId: jest.fn().mockResolvedValue(7) },
      rolService: { getRolPrioritario: () => environment.ROL.AUDITOR },
      planAuditoriaService: { post: jest.fn(() => of({})) },
      referenciaPdfService: {
        consultarDocumentos: () => of([{ tipo_id: DOC.INFORME_PRELIMINAR }, { tipo_id: DOC.INFORME_FINAL }]),
      },
      alertaService: { showSuccessAlert: jest.fn(), showErrorAlert: jest.fn() },
      listarAuditoriasPorVigencia: jest.fn(),
    });
    return component;
  };
  const enviar = async (component: any, estado_id: number) => {
    component.enviarAprobacionPorJefe({ _id: 'a1', estado_id });
    await new Promise((r) => setTimeout(r));
  };

  it.each([
    ['preliminar', EJEC.CREANDO_PREINFORME, EJEC.REVISION_PREINFORME_JEFE, environment.AUDITORIA_FASE.EJECUCION_PRELIMINAR],
    ['final', EJEC.CREANDO_INFORME_FINAL, EJEC.REVISION_INFORME_FINAL_JEFE, environment.AUDITORIA_FASE.EJECUCION_FINAL],
  ])('guarda la observación al enviar el informe %s', async (tipo, estado, estadoEsperado, fase) => {
    const component = crear('  Listo para revisión ');
    await enviar(component, estado as number);

    expect(component.dialog.open.mock.calls[0][1].data.pregunta).toContain(`informe ${tipo}`);
    expect(component.planAuditoriaService.post).toHaveBeenCalledWith('auditoria-estado', expect.objectContaining({
      auditoria_id: 'a1', estado_id: estadoEsperado, fase_id: fase, observacion: 'Listo para revisión',
    }));
  });

  it('permite enviar sin observación', async () => {
    const component = crear('');
    await enviar(component, EJEC.CREANDO_PREINFORME);
    expect(component.planAuditoriaService.post).toHaveBeenCalledWith('auditoria-estado', expect.objectContaining({ observacion: '' }));
  });

  it.each([null, undefined])('no envía si el auditor cancela (%s)', async (resultado) => {
    const component = crear(resultado);
    await enviar(component, EJEC.CREANDO_PREINFORME);
    expect(component.planAuditoriaService.post).not.toHaveBeenCalled();
  });

  it('el historial muestra rechazos y envíos con observación, y omite los envíos sin ella', () => {
    const component = crear(null);
    component.abrirHistorialObservaciones({ _id: 'a1', titulo: 'X' });
    const data = component.dialog.open.mock.calls[0][1].data;
    const registros = [
      { _id: 'e1', estado_id: EJEC.REVISION_PREINFORME_JEFE, observacion: 'Nota del preliminar' },
      { _id: 'e2', estado_id: EJEC.REVISION_INFORME_FINAL_JEFE, observacion: 'Nota del final' },
      { _id: 'e3', estado_id: EJEC.REVISION_INFORME_FINAL_JEFE, observacion: '' },
      { _id: 'e4', estado_id: EJEC.RECHAZADO_INFORME_FINAL_JEFE, observacion: 'Motivo' },
    ];
    const mid = { get: jest.fn((_url: string) => of({ Data: registros })) };
    const historial = new ModalHistorialRechazosComponent(data, mid as any);
    historial.cargarRechazos();

    expect(mid.get.mock.calls[0][0]).toContain(String(EJEC.REVISION_INFORME_FINAL_JEFE));
    expect(historial.observaciones.map((o) => o._id)).toEqual(['e1', 'e2', 'e4']);
  });
});

describe('ModalRechazoAuditoriaEjecucionComponent - fase del rechazo', () => {
  const fase = (infoModal: any) => {
    const modal: any = Object.create(ModalRechazoAuditoriaEjecucionComponent.prototype);
    Object.assign(modal, { infoModal, formObservaciones: { get: () => ({ value: 'Motivo' }) } });
    return modal.construirObjetoAuditoriaEstado().fase_id;
  };

  it('usa la fase final si se indica y la preliminar por defecto', () => {
    expect(fase({ faseId: environment.AUDITORIA_FASE.EJECUCION_FINAL })).toBe(environment.AUDITORIA_FASE.EJECUCION_FINAL);
    expect(fase({})).toBe(environment.AUDITORIA_FASE.EJECUCION_PRELIMINAR);
  });
});
