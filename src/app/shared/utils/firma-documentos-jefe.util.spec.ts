import { environment } from 'src/environments/environment';
import { construirTabsFirmaJefe } from './firma-documentos-jefe.util';
import { DOCUMENTOS_AUDITORIA_FIRMA } from 'src/app/shared/services/firma-documento.service';

const { SOLICITUD_INFORMACION, PROGRAMA_TRABAJO } = environment.TIPO_DOCUMENTO_PARAMETROS;

const documento = (tipo_id: number, _id: string, metadatos: Record<string, any> = {}) =>
  ({ _id, tipo_id, nuxeo_id: 1, nuxeo_enlace: `enlace-${_id}`, metadatos }) as any;

describe('construirTabsFirmaJefe', () => {
  it('arma una pestaña para el Oficio y otra para el Programa de trabajo, en ese orden', () => {
    const tabs = construirTabsFirmaJefe(
      [documento(PROGRAMA_TRABAJO, 'p1'), documento(SOLICITUD_INFORMACION, 'o1')],
      jest.fn(),
    );

    expect(tabs.map((tab) => [tab.nombre, tab.tipoId, tab.documentoId])).toEqual([
      ['Oficio Anuncio Solicitud de información', SOLICITUD_INFORMACION, 'o1'],
      ['Programa de trabajo', PROGRAMA_TRABAJO, 'p1'],
    ]);
  });

  it('omite los documentos que la auditoría no tiene', () => {
    const tabs = construirTabsFirmaJefe([documento(SOLICITUD_INFORMACION, 'o1')], jest.fn());
    expect(tabs.map((tab) => tab.tipoId)).toEqual([SOLICITUD_INFORMACION]);
  });

  it('muestra el botón de firma solo mientras el documento no esté firmado', () => {
    const [tab] = construirTabsFirmaJefe([documento(SOLICITUD_INFORMACION, 'o1')], jest.fn());
    const visible = tab.botones![0].visible!;

    expect(visible(undefined)).toBe(false);
    expect(visible(documento(SOLICITUD_INFORMACION, 'o1'))).toBe(true);
    expect(visible(documento(SOLICITUD_INFORMACION, 'o1', { firmado: true, tipo_firma: 'electronica' }))).toBe(false);
  });

  it('firma el documento de la pestaña', async () => {
    const aplicarFirma = jest.fn().mockResolvedValue(undefined);
    const tabs = construirTabsFirmaJefe(
      [documento(SOLICITUD_INFORMACION, 'o1'), documento(PROGRAMA_TRABAJO, 'p1')],
      aplicarFirma,
    );

    await tabs[1].botones![0].accion();
    expect(aplicarFirma).toHaveBeenCalledWith(DOCUMENTOS_AUDITORIA_FIRMA.PROGRAMA_TRABAJO, undefined);
  });
});
