import { environment } from "src/environments/environment";
import type { DocumentoReferenciaPdf } from "src/app/core/services/referencia-pdf.service";
import type {
  BotonTabDocumentoContext,
  TabDocumento,
} from "src/app/shared/elements/components/dialogs/modal-ver-documentos/modal-ver-documentos.component";
import {
  DocumentoAuditoriaFirma,
  DOCUMENTOS_FIRMA_JEFE_PLANEACION,
  obtenerTipoFirma,
} from "src/app/shared/services/firma-documento.service";

/** Título y descripción del modal "Firmar Documentos" del Jefe OCI en Planeación */
export const MODAL_FIRMA_JEFE = {
  titulo: "Firmar Documentos",
  descripcion: "Revise y aplique la firma electrónica al Oficio Anuncio Solicitud de información y al Programa de trabajo.",
};

const PESTANAS_FIRMA_JEFE: Record<number, { nombre: string; nombreDescarga: string }> = {
  [environment.TIPO_DOCUMENTO_PARAMETROS.SOLICITUD_INFORMACION]: {
    nombre: "Oficio Anuncio Solicitud de información",
    nombreDescarga: "oficio-solicitud-informacion",
  },
  [environment.TIPO_DOCUMENTO_PARAMETROS.PROGRAMA_TRABAJO]: {
    nombre: "Programa de trabajo",
    nombreDescarga: "programa-trabajo",
  },
};

/**
 * Pestañas del modal "Firmar Documentos": una por cada documento a firmar que tenga la auditoría,
 * con el botón de firma electrónica mientras el documento no esté firmado.
 * @param documentos documentos vigentes de la auditoría (uno por tipo)
 * @param aplicarFirma firma el documento de la pestaña y refresca el modal
 */
export function construirTabsFirmaJefe(
  documentos: DocumentoReferenciaPdf[],
  aplicarFirma: (documento: DocumentoAuditoriaFirma, contexto?: BotonTabDocumentoContext) => Promise<void>
): TabDocumento[] {
  return DOCUMENTOS_FIRMA_JEFE_PLANEACION.flatMap((documentoFirma): TabDocumento[] => {
    const vigente = documentos.find((documento) => documento.tipo_id === documentoFirma.tipoDocumento);
    if (!vigente) return [];

    return [{
      ...PESTANAS_FIRMA_JEFE[documentoFirma.tipoDocumento],
      tipoId: documentoFirma.tipoDocumento,
      documentoId: vigente._id,
      botones: [{
        nombre: "Aplicar Firma Electrónica",
        icono: "draw",
        color: "primary",
        tipo: "flat",
        visible: (documento) => !!documento && !obtenerTipoFirma(documento),
        accion: (contexto) => aplicarFirma(documentoFirma, contexto),
      }],
    }];
  });
}
