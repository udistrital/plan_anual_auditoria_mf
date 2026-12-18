import { of, throwError } from 'rxjs';
import { environment } from 'src/environments/environment';
import {
  CARGO_JEFE_OCI,
  DOCUMENTOS_AUDITORIA_FIRMA,
  DOCUMENTOS_FIRMA_JEFE_PLANEACION,
  FirmaDocumentoService,
} from './firma-documento.service';

const { SOLICITUD_INFORMACION, PROGRAMA_TRABAJO } = environment.TIPO_DOCUMENTO_PARAMETROS;

describe('FirmaDocumentoService - documentos pendientes de firma', () => {
  let referenciaPdfService: { consultarDocumentos: jest.Mock };
  let alertService: { showErrorAlert: jest.Mock };
  let servicio: FirmaDocumentoService;

  const crearServicio = (documentos: any) => {
    referenciaPdfService = {
      consultarDocumentos: jest.fn().mockReturnValue(
        documentos instanceof Error ? throwError(() => documentos) : of(documentos),
      ),
    };
    alertService = { showErrorAlert: jest.fn() };
    servicio = new FirmaDocumentoService(
      {} as any, referenciaPdfService as any, {} as any, {} as any, {} as any, alertService as any,
    );
  };

  it('devuelve solo los documentos existentes que no están firmados', async () => {
    crearServicio([
      { tipo_id: SOLICITUD_INFORMACION, metadatos: { firmado: true, tipo_firma: 'electronica' } },
      { tipo_id: PROGRAMA_TRABAJO, metadatos: {} },
    ]);

    const pendientes = await servicio.documentosSinFirmar('a1', DOCUMENTOS_FIRMA_JEFE_PLANEACION);

    expect(pendientes).toEqual([DOCUMENTOS_AUDITORIA_FIRMA.PROGRAMA_TRABAJO]);
    expect(referenciaPdfService.consultarDocumentos).toHaveBeenCalledWith('a1', { propagarError: true });
  });

  it('omite los documentos que la auditoría no tiene', async () => {
    crearServicio([{ tipo_id: SOLICITUD_INFORMACION, metadatos: {} }]);

    const pendientes = await servicio.documentosSinFirmar('a1', DOCUMENTOS_FIRMA_JEFE_PLANEACION);

    expect(pendientes).toEqual([DOCUMENTOS_AUDITORIA_FIRMA.OFICIO_SOLICITUD_INFORMACION]);
  });

  it('firma solo los pendientes, en orden, y no vuelve a firmar los ya firmados', async () => {
    crearServicio([
      { tipo_id: SOLICITUD_INFORMACION, metadatos: {} },
      { tipo_id: PROGRAMA_TRABAJO, metadatos: { firmado: true, tipo_firma: 'electronica' } },
    ]);
    const firmar = jest.spyOn(servicio, 'firmarDocumentoAuditoriaConAlerta').mockResolvedValue(true);

    await expect(
      servicio.firmarPendientesConAlerta('a1', DOCUMENTOS_FIRMA_JEFE_PLANEACION, CARGO_JEFE_OCI),
    ).resolves.toBe(true);

    expect(firmar).toHaveBeenCalledTimes(1);
    expect(firmar).toHaveBeenCalledWith('a1', DOCUMENTOS_AUDITORIA_FIRMA.OFICIO_SOLICITUD_INFORMACION, CARGO_JEFE_OCI);
  });

  it('se detiene si una firma falla', async () => {
    crearServicio([
      { tipo_id: SOLICITUD_INFORMACION, metadatos: {} },
      { tipo_id: PROGRAMA_TRABAJO, metadatos: {} },
    ]);
    const firmar = jest.spyOn(servicio, 'firmarDocumentoAuditoriaConAlerta').mockResolvedValue(false);

    await expect(
      servicio.firmarPendientesConAlerta('a1', DOCUMENTOS_FIRMA_JEFE_PLANEACION, CARGO_JEFE_OCI),
    ).resolves.toBe(false);
    expect(firmar).toHaveBeenCalledTimes(1);
  });

  it('no firma ni aprueba si no puede consultar los documentos', async () => {
    crearServicio(new Error('sin conexión'));
    const firmar = jest.spyOn(servicio, 'firmarDocumentoAuditoriaConAlerta');

    await expect(
      servicio.firmarPendientesConAlerta('a1', DOCUMENTOS_FIRMA_JEFE_PLANEACION, CARGO_JEFE_OCI),
    ).resolves.toBe(false);
    expect(firmar).not.toHaveBeenCalled();
    expect(alertService.showErrorAlert).toHaveBeenCalled();
  });
});
