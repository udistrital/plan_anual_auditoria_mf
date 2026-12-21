import { environment } from "src/environments/environment";

const configAuditado = {
  estadoAprobacion: environment.AUDITORIA_ESTADO.PLANEACION.APROBADO_PROGRAMA_AUDITADO,
  preguntaAprobacion: "¿Está seguro(a) de enviar auditoría?",
  mensajeAprobacion: "La auditoria fue enviada al auditor",
  botonAprobacion: "Enviar a Auditor",
  botonFirmar: "Cargar Carta Firmada",
  iconoFirmar: "upload_file",
  tooltipFirmar: "Cargar Carta de Representación firmada por el jefe de la dependencia que va a ser auditada"
};

/** El Jefe de dependencia puede firmar electrónicamente la carta o cargarla firmada */
const configJefeDependencia = {
  ...configAuditado,
  botonFirmar: "Firmar Carta",
  iconoFirmar: "draw",
  tooltipFirmar: "Aplicar la firma electrónica o cargar firmada la Carta de Representación de la dependencia que va a ser auditada"
};

const configJefe = {
  estadoAprobacion: [
    environment.AUDITORIA_ESTADO.PLANEACION.APROBADO_PROGRAMA_JEFE,
    environment.AUDITORIA_ESTADO.PLANEACION.REVISION_PROGRAMA_AUDITADO,
  ],
  preguntaAprobacion: "¿Está seguro(a) de aprobar y enviar la auditoría al auditado (a) responsable?",
  /** Se usa cuando el Oficio Anuncio o el Programa de trabajo aún no han sido firmados */
  preguntaAprobacionConFirma: "Los documentos (Oficio Anuncio Solicitud de información y Programa de trabajo) que no han sido firmados serán firmados electrónicamente al aprobar y la auditoría será enviada al auditado (a) responsable. ¿Está seguro(a) de firmar y enviar la auditoría?",
  mensajeAprobacion: "La auditoría fue enviada al auditado (a) responsable",
  botonAprobacion: "Aprobar y enviar a Auditado",
  botonFirmar: "Firmar Documentos",
  iconoFirmar: "draw",
  tooltipFirmar: "Aplicar la firma electrónica del Jefe de la Oficina de Control Interno al Oficio Anuncio Solicitud de Información y al Programa de trabajo"
};

export const rolesAprobacion: { [key: string]: any } = {
  [environment.ROL.JEFE]: configJefe,
  [environment.ROL.JEFE_DEPENDENCIA]: configJefeDependencia,
  [environment.ROL.ASISTENTE_DEPENDENCIA]: configAuditado,
};
