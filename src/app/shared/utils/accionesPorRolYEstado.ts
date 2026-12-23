import { environment } from "src/environments/environment";

export const accionesProgramacion: {
  [rol: string]: { [estado: number]: string[] };
} = {
  [environment.ROL.ADMIN]: {
    [environment.PLAN_ESTADO.EN_BORRADOR_ID]: [
      "Editar Marco General",
      "Registrar Auditorías",
      "Historial de Observaciones",
    ],
    [environment.PLAN_ESTADO.EN_REVISION_JEFE_ID]: [
      "Ver Marco General",
      "Ver Auditorias",
      "Ver Documentos",
      "Historial de Observaciones",
    ],
    [environment.PLAN_ESTADO.EN_REVISION_SECRETARIO_ID]: [
      "Ver Marco General",
      "Ver Auditorias",
      "Ver Documentos",
      "Historial de Observaciones",
    ],
    [environment.PLAN_ESTADO.APROBADO_SECRETARIO_ID]: [
      "Ver Marco General",
      "Ver Auditorias",
      "Ver Documentos",
      "Historial de Observaciones",
      "Historial de Ediciones Extraordinarias",
    ],
    [environment.PLAN_ESTADO.RECHAZADO]: [
      "Editar Marco General",
      "Registrar Auditorías",
      "Historial de Observaciones",
    ],
  },

  [environment.ROL.JEFE]: {
    [environment.PLAN_ESTADO.EN_BORRADOR_ID]: [],
    [environment.PLAN_ESTADO.EN_REVISION_JEFE_ID]: [
      "Ver Plan",
      "Editar Auditorías",
      "Historial de Observaciones",
    ],
    [environment.PLAN_ESTADO.EN_REVISION_SECRETARIO_ID]: [
      "Ver Documentos",
      "Historial de Observaciones",
    ],
    [environment.PLAN_ESTADO.APROBADO_SECRETARIO_ID]: [
      "Ver Documentos",
      "Historial de Observaciones",
      "Edición Extraordinaria de Auditorías",
      "Historial de Ediciones Extraordinarias",
    ],
    [environment.PLAN_ESTADO.RECHAZADO]: [
      "Ver Documentos",
      "Historial de Observaciones"
    ],
  },

  [environment.ROL.SECRETARIO]: {
    [environment.PLAN_ESTADO.EN_BORRADOR_ID]: [],
    [environment.PLAN_ESTADO.EN_REVISION_JEFE_ID]: [],
    [environment.PLAN_ESTADO.EN_REVISION_SECRETARIO_ID]: [
      "Ver Plan",
      "Historial de Observaciones",
    ],
    [environment.PLAN_ESTADO.APROBADO_SECRETARIO_ID]: [
      "Ver Documentos",
      "Historial de Observaciones",
    ],
    [environment.PLAN_ESTADO.RECHAZADO]: [
      "Ver Documentos",
      "Historial de Observaciones"
    ],
  },

  [environment.ROL.AUDITOR_EXPERTO]: {
    [environment.PLAN_ESTADO.EN_BORRADOR_ID]: [
      "Editar Marco General",
      "Registrar Auditorías",
      "Enviar Aprobación",
    ],
    [environment.PLAN_ESTADO.EN_REVISION_JEFE_ID]: [
      "Ver Marco General",
      "Ver Auditorias",
      "Ver Documentos",
      "Historial de Observaciones",
    ],
    [environment.PLAN_ESTADO.EN_REVISION_SECRETARIO_ID]: [
      "Ver Marco General",
      "Ver Auditorias",
      "Ver Documentos",
      "Historial de Observaciones",
    ],
    [environment.PLAN_ESTADO.APROBADO_SECRETARIO_ID]: [
      "Ver Marco General",
      "Ver Auditorias",
      "Ver Documentos",
      "Historial de Observaciones",
      "Edición Extraordinaria de Auditorías",
      "Historial de Ediciones Extraordinarias",
    ],
    [environment.PLAN_ESTADO.RECHAZADO]: [
      "Editar Marco General",
      "Registrar Auditorías",
      "Enviar Aprobación",
      "Historial de Observaciones",
    ],
  },
};

export const accionesPlaneacion: {
  [rol: string]: { [estado: number]: string[] };
} = {
  [environment.ROL.ADMIN]: {
    [environment.AUDITORIA_ESTADO.PROGRAMACION.AUDITOR_ASIGNADO]: [
      "Editar Auditoría",
      "Enviar a Aprobación por Jefe",
    ],
    [environment.AUDITORIA_ESTADO.PLANEACION.CREANDO_PROGRAMA]: [
      "Editar Auditoría",
      "Enviar a Aprobación por Jefe",
    ],
    [environment.AUDITORIA_ESTADO.PROGRAMACION.BORRADOR_ID]: [
      "Editar Auditoría",
      "Revisar Auditoría",
    ],
    [environment.AUDITORIA_ESTADO.PLANEACION.REVISION_PROGRAMA_JEFE]: [
      "Ver Auditoría",
      "Revisar Auditoría",
      "Historial de Observaciones",
    ],
    [environment.AUDITORIA_ESTADO.PLANEACION.REVISION_PROGRAMA_AUDITADO]: [
      "Ver Auditoría",
      "Revisar Auditoría",
      "Historial de Observaciones",
    ],
    [environment.AUDITORIA_ESTADO.PLANEACION.APROBADO_PROGRAMA_AUDITADO]: [
      "Ver Auditoría",
      "Revisar Auditoría",
      "Iniciar Ejecución",
    ],
    [environment.AUDITORIA_ESTADO.PLANEACION.RECHAZADO_PROGRAMA_JEFE]: [
      "Editar Auditoría",
      "Revisar Auditoría",
      "Historial de Observaciones",
    ],
  },

  [environment.ROL.JEFE]: {
    [environment.AUDITORIA_ESTADO.PROGRAMACION.BORRADOR_ID]: [
      "Revisar Auditoría",
    ],
    [environment.AUDITORIA_ESTADO.PLANEACION.CREANDO_PROGRAMA]: [
      "Ver Auditoría",
    ],
    [environment.AUDITORIA_ESTADO.PLANEACION.REVISION_PROGRAMA_JEFE]: [
      "Ver Auditoría",
      "Editar Auditoría",
      "Revisar Auditoría",
      "Ver Documentos",
      "Historial de Observaciones",
    ],
    [environment.AUDITORIA_ESTADO.PLANEACION.REVISION_PROGRAMA_AUDITADO]: [
      "Ver Auditoría",
      "Revisar Auditoría",
      "Iniciar Ejecución",
      "Ver Documentos",
      "Historial de Observaciones",
    ],
    [environment.AUDITORIA_ESTADO.PLANEACION.APROBADO_PROGRAMA_AUDITADO]: [
      "Ver Auditoría",
      "Revisar Auditoría",
      "Iniciar Ejecución",
      "Ver Documentos",
      "Historial de Observaciones",
      "Ver Cartas de representación",
    ],
    [environment.AUDITORIA_ESTADO.PLANEACION.RECHAZADO_PROGRAMA_JEFE]: [
      "Ver Auditoría",
      "Editar Auditoría",
      "Revisar Auditoría",
      "Ver Documentos",
      "Historial de Observaciones",
    ],
    [environment.AUDITORIA_ESTADO.EJECUCION.POR_EJECUTAR]: [
      "Ver Auditoría",
    ],

  },

  [environment.ROL.AUDITOR_EXPERTO]: {
    [environment.AUDITORIA_ESTADO.PROGRAMACION.AUDITOR_ASIGNADO]: [
      "Editar Auditoría",
      "Ver Documentos",
      "Enviar a Aprobación por Jefe",
    ],
    [environment.AUDITORIA_ESTADO.PLANEACION.CREANDO_PROGRAMA]: [
      "Editar Auditoría",
      "Ver Documentos",
      "Enviar a Aprobación por Jefe",
    ],
    [environment.AUDITORIA_ESTADO.PLANEACION.REVISION_PROGRAMA_JEFE]: [
      "Ver Auditoría",
      "Ver Documentos",
      "Historial de Observaciones",
    ],
    [environment.AUDITORIA_ESTADO.PLANEACION.REVISION_PROGRAMA_AUDITADO]: [
      "Ver Auditoría",
      "Ver Documentos",
      "Historial de Observaciones",
    ],
    [environment.AUDITORIA_ESTADO.PLANEACION.APROBADO_PROGRAMA_AUDITADO]: [
      "Ver Auditoría",
      "Ver Documentos",
      "Historial de Observaciones",
      "Iniciar Ejecución",
      "Ver Cartas de representación",
    ],
    [environment.AUDITORIA_ESTADO.PLANEACION.RECHAZADO_PROGRAMA_JEFE]: [
      "Editar Auditoría",
      "Ver Documentos",
      "Historial de Observaciones",
      "Enviar a Aprobación por Jefe",
    ],
    [environment.AUDITORIA_ESTADO.EJECUCION.POR_EJECUTAR]: [
      "Ver Auditoría",
    ],
  },

  [environment.ROL.AUDITOR]: {
    [environment.AUDITORIA_ESTADO.PROGRAMACION.AUDITOR_ASIGNADO]: [
      "Editar Auditoría",
      "Ver Documentos",
      "Enviar a Aprobación por Jefe",
    ],
    [environment.AUDITORIA_ESTADO.PLANEACION.CREANDO_PROGRAMA]: [
      "Editar Auditoría",
      "Ver Documentos",
      "Enviar a Aprobación por Jefe",
    ],
    [environment.AUDITORIA_ESTADO.PLANEACION.REVISION_PROGRAMA_JEFE]: [
      "Ver Auditoría",
      "Ver Documentos",
      "Historial de Observaciones",
    ],
    [environment.AUDITORIA_ESTADO.PLANEACION.REVISION_PROGRAMA_AUDITADO]: [
      "Ver Auditoría",
      "Ver Documentos",
      "Historial de Observaciones",
    ],
    [environment.AUDITORIA_ESTADO.PLANEACION.APROBADO_PROGRAMA_AUDITADO]: [
      "Ver Auditoría",
      "Ver Documentos",
      "Historial de Observaciones",
      "Iniciar Ejecución",
      "Ver Cartas de representación",
    ],
    [environment.AUDITORIA_ESTADO.PLANEACION.RECHAZADO_PROGRAMA_JEFE]: [
      "Editar Auditoría",
      "Enviar a Aprobación por Jefe",
      "Ver Documentos",
      "Historial de Observaciones",
    ],
    [environment.AUDITORIA_ESTADO.EJECUCION.POR_EJECUTAR]: [
      "Ver Auditoría",
    ],
  },

  [environment.ROL.AUDITOR_ASISTENTE]: {
    [environment.AUDITORIA_ESTADO.PROGRAMACION.AUDITOR_ASIGNADO]: [
      "Editar Auditoría",
      "Ver Documentos",
      "Enviar a Aprobación por Jefe",
    ],
    [environment.AUDITORIA_ESTADO.PLANEACION.CREANDO_PROGRAMA]: [
      "Editar Auditoría",
      "Ver Documentos",
      "Enviar a Aprobación por Jefe",
    ],
    [environment.AUDITORIA_ESTADO.PLANEACION.REVISION_PROGRAMA_JEFE]: [
      "Ver Auditoría",
      "Ver Documentos",
      "Historial de Observaciones",
    ],
    [environment.AUDITORIA_ESTADO.PLANEACION.REVISION_PROGRAMA_AUDITADO]: [
      "Ver Auditoría",
      "Ver Documentos",
      "Historial de Observaciones",
    ],
    [environment.AUDITORIA_ESTADO.PLANEACION.APROBADO_PROGRAMA_AUDITADO]: [
      "Ver Auditoría",
      "Ver Documentos",
      "Historial de Observaciones",
      "Ver Cartas de representación",
    ],
    [environment.AUDITORIA_ESTADO.PLANEACION.RECHAZADO_PROGRAMA_JEFE]: [
      "Editar Auditoría",
      "Ver Documentos",
      "Historial de Observaciones",
      "Enviar a Aprobación por Jefe",
    ],
    [environment.AUDITORIA_ESTADO.EJECUCION.POR_EJECUTAR]: [
      "Ver Auditoría",
    ],
  },

  [environment.ROL.JEFE_DEPENDENCIA]: {
    [environment.AUDITORIA_ESTADO.PLANEACION.REVISION_PROGRAMA_AUDITADO]: [
      "Revisar Auditoría",
      "Ver Documentos",
    ],
    [environment.AUDITORIA_ESTADO.PLANEACION.APROBADO_PROGRAMA_AUDITADO]: [
      "Ver Documentos",
    ],
    [environment.AUDITORIA_ESTADO.PLANEACION.RECHAZADO_PROGRAMA_JEFE]: [
      "Ver Documentos",
      "Historial de Observaciones",
    ],
  },

  [environment.ROL.ASISTENTE_DEPENDENCIA]: {
    [environment.AUDITORIA_ESTADO.PLANEACION.REVISION_PROGRAMA_AUDITADO]: [
      "Revisar Auditoría",
      "Ver Documentos",
    ],
    [environment.AUDITORIA_ESTADO.PLANEACION.APROBADO_PROGRAMA_AUDITADO]: [
      "Ver Documentos",
    ],
    [environment.AUDITORIA_ESTADO.PLANEACION.RECHAZADO_PROGRAMA_JEFE]: [
      "Ver Documentos",
      "Historial de Observaciones",
    ],
  },
};

export function mostrarAccionPlaneacionMarcarActividadCompletada(rol: string, estado: number): boolean {
  const rolesAuditor = [
    environment.ROL.AUDITOR,
    environment.ROL.AUDITOR_EXPERTO,
    environment.ROL.AUDITOR_ASISTENTE
  ];
  if (!rolesAuditor.includes(rol))
    return false;

  const estadoMin = environment.AUDITORIA_ESTADO.PLANEACION.APROBADO_PROGRAMA_JEFE;
  const estadoMax = environment.AUDITORIA_ESTADO.EJECUCION.POR_EJECUTAR;
  return estado >= estadoMin && estado <= estadoMax;
}

export const accionesEjecucionPreliminar: {
  [rol: string]: { [estado: number]: string[] };
} = {
  [environment.ROL.ADMIN]: {
    [environment.AUDITORIA_ESTADO.EJECUCION.POR_EJECUTAR]: [
      "Editar Preinforme",
    ],
    [environment.AUDITORIA_ESTADO.EJECUCION.CREANDO_PREINFORME]: [
      "Editar Preinforme",
      "Ver Documentos del informe",
      "Enviar a Aprobación por Jefe",
    ],
    [environment.AUDITORIA_ESTADO.EJECUCION.REVISION_PREINFORME_JEFE]: [
      "Ver Preinforme",
      "Ver Documentos del informe",
    ],
    [environment.AUDITORIA_ESTADO.EJECUCION.APROBADO_PREINFORME_JEFE]: [
      "Ver Preinforme",
      "Ver Documentos del informe",
    ],
    [environment.AUDITORIA_ESTADO.EJECUCION.REVISION_PREINFORME_AUDITADO]: [
      "Ver Preinforme",
      "Ver Documentos del informe",
    ],
    [environment.AUDITORIA_ESTADO.EJECUCION.APROBADO_PREINFORME_AUDITADO]: [
      "Ver Preinforme",
      "Ver Documentos del informe",
    ],
    [environment.AUDITORIA_ESTADO.EJECUCION.RECHAZADO_PREINFORME_JEFE]: [
      "Editar Preinforme",
      "Ver Documentos del informe",
      "Historial de Observaciones",
    ],
    [environment.AUDITORIA_ESTADO.EJECUCION.OBSERVACIONES_PREINFORME_AUDITADO]: [
      "Editar Preinforme",
      "Ver Documentos del informe",
      "Enviar a Aprobación por Jefe",
      "Historial de Observaciones",
    ],
  },

  [environment.ROL.JEFE]: {
    [environment.AUDITORIA_ESTADO.EJECUCION.REVISION_PREINFORME_JEFE]: [
      "Editar Preinforme",
      "Ver Documentos del informe",
      "Historial de Observaciones",
    ],
    [environment.AUDITORIA_ESTADO.EJECUCION.APROBADO_PREINFORME_JEFE]: [
      
      "Ver Preinforme",
      "Ver Documentos del informe",
      "Historial de Observaciones",
    ],
    [environment.AUDITORIA_ESTADO.EJECUCION.REVISION_PREINFORME_AUDITADO]: [
      "Ver Documentos del informe",
      "Historial de Observaciones",
    ],
    [environment.AUDITORIA_ESTADO.EJECUCION.APROBADO_PREINFORME_AUDITADO]: [
      "Ver Preinforme",
      "Ver Documentos del informe",
      "Historial de Observaciones",
    ],
    [environment.AUDITORIA_ESTADO.EJECUCION.RECHAZADO_PREINFORME_JEFE]: [
      "Ver Documentos del informe",
      "Historial de Observaciones",
    ],
    [environment.AUDITORIA_ESTADO.EJECUCION.OBSERVACIONES_PREINFORME_AUDITADO]: [
      "Ver Preinforme",
      "Ver Documentos del informe",
      "Historial de Observaciones",
    ],
  },

  [environment.ROL.AUDITOR_EXPERTO]: {
    [environment.AUDITORIA_ESTADO.EJECUCION.POR_EJECUTAR]: [
      "Editar Preinforme",
    ],
    [environment.AUDITORIA_ESTADO.EJECUCION.CREANDO_PREINFORME]: [
      "Editar Preinforme",
      "Ver Documentos del informe",
      "Enviar a Aprobación por Jefe",
    ],
    [environment.AUDITORIA_ESTADO.EJECUCION.REVISION_PREINFORME_JEFE]: [
      "Ver Preinforme",
      "Ver Documentos del informe",
      "Historial de Observaciones",
    ],
    [environment.AUDITORIA_ESTADO.EJECUCION.APROBADO_PREINFORME_JEFE]: [
      "Ver Preinforme",
      "Ver Documentos del informe",
      "Historial de Observaciones",
    ],
    [environment.AUDITORIA_ESTADO.EJECUCION.REVISION_PREINFORME_AUDITADO]: [
      "Ver Preinforme",
      "Ver Documentos del informe",
      "Historial de Observaciones",
      "Ampliar tiempo de revisión auditado",
    ],
    [environment.AUDITORIA_ESTADO.EJECUCION.APROBADO_PREINFORME_AUDITADO]: [
      "Ver Preinforme",
      "Ver Documentos del informe",
      "Historial de Observaciones",
      "Ampliar tiempo de revisión auditado",
    ],
    [environment.AUDITORIA_ESTADO.EJECUCION.RECHAZADO_PREINFORME_JEFE]: [
      "Editar Preinforme",
      "Ver Documentos del informe",
      "Enviar a Aprobación por Jefe",
      "Historial de Observaciones",
    ],
    [environment.AUDITORIA_ESTADO.EJECUCION.OBSERVACIONES_PREINFORME_AUDITADO]: [
      "Editar Preinforme",
      "Ver Documentos del informe",
      "Enviar a Aprobación por Jefe",
      "Historial de Observaciones",
    ],
  },

  [environment.ROL.AUDITOR]: {
    [environment.AUDITORIA_ESTADO.EJECUCION.POR_EJECUTAR]: [
      "Editar Preinforme",
    ],
    [environment.AUDITORIA_ESTADO.EJECUCION.CREANDO_PREINFORME]: [
      "Editar Preinforme",
      "Ver Documentos del informe",
      "Enviar a Aprobación por Jefe",
    ],
    [environment.AUDITORIA_ESTADO.EJECUCION.REVISION_PREINFORME_JEFE]: [
      "Ver Preinforme",
      "Ver Documentos del informe",
      "Historial de Observaciones",
    ],
    [environment.AUDITORIA_ESTADO.EJECUCION.APROBADO_PREINFORME_JEFE]: [
      "Ver Preinforme",
      "Ver Documentos del informe",
      "Historial de Observaciones",
    ],
    [environment.AUDITORIA_ESTADO.EJECUCION.REVISION_PREINFORME_AUDITADO]: [
      "Ver Preinforme",
      "Ver Documentos del informe",
      "Historial de Observaciones",
      "Ampliar tiempo de revisión auditado",
    ],
    [environment.AUDITORIA_ESTADO.EJECUCION.APROBADO_PREINFORME_AUDITADO]: [
      "Ver Preinforme",
      "Ver Documentos del informe",
      "Historial de Observaciones",
      "Ampliar tiempo de revisión auditado",
    ],
    [environment.AUDITORIA_ESTADO.EJECUCION.RECHAZADO_PREINFORME_JEFE]: [
      "Editar Preinforme",
      "Ver Documentos del informe",
      "Enviar a Aprobación por Jefe",
      "Historial de Observaciones",
    ],
    [environment.AUDITORIA_ESTADO.EJECUCION.OBSERVACIONES_PREINFORME_AUDITADO]: [
      "Editar Preinforme",
      "Ver Documentos del informe",
      "Enviar a Aprobación por Jefe",
      "Historial de Observaciones",
    ],
  },

  [environment.ROL.AUDITOR_ASISTENTE]: {
    [environment.AUDITORIA_ESTADO.EJECUCION.POR_EJECUTAR]: [
      "Editar Preinforme",
    ],
    [environment.AUDITORIA_ESTADO.EJECUCION.CREANDO_PREINFORME]: [
      "Editar Preinforme",
      "Ver Documentos del informe",
      "Enviar a Aprobación por Jefe",
    ],
    [environment.AUDITORIA_ESTADO.EJECUCION.REVISION_PREINFORME_JEFE]: [
      "Ver Preinforme",
      "Ver Documentos del informe",
      "Historial de Observaciones",
    ],
    [environment.AUDITORIA_ESTADO.EJECUCION.APROBADO_PREINFORME_JEFE]: [
      "Ver Preinforme",
      "Ver Documentos del informe",
      "Historial de Observaciones",
    ],
    [environment.AUDITORIA_ESTADO.EJECUCION.REVISION_PREINFORME_AUDITADO]: [
      "Ver Preinforme",
      "Ver Documentos del informe",
      "Historial de Observaciones",
    ],
    [environment.AUDITORIA_ESTADO.EJECUCION.APROBADO_PREINFORME_AUDITADO]: [
      "Editar Preinforme",
      "Ver Documentos del informe",
      "Historial de Observaciones",
    ],
    [environment.AUDITORIA_ESTADO.EJECUCION.RECHAZADO_PREINFORME_JEFE]: [
      "Editar Preinforme",
      "Ver Documentos del informe",
      "Historial de Observaciones",
      "Enviar a Aprobación por Jefe",
    ],
    [environment.AUDITORIA_ESTADO.EJECUCION.OBSERVACIONES_PREINFORME_AUDITADO]: [ 
      "Editar Preinforme",
      "Ver Documentos del informe",
      "Historial de Observaciones",
      "Enviar a Aprobación por Jefe",
    ],
  },

  [environment.ROL.JEFE_DEPENDENCIA]: {
    [environment.AUDITORIA_ESTADO.EJECUCION.APROBADO_PREINFORME_JEFE]: [
      "Ver Documentos del informe",
    ],
    [environment.AUDITORIA_ESTADO.EJECUCION.REVISION_PREINFORME_AUDITADO]: [
      "Editar Preinforme",
      "Ver Documentos del informe",
    ],
    [environment.AUDITORIA_ESTADO.EJECUCION.APROBADO_PREINFORME_AUDITADO]: [
      "Ver Documentos del informe",
    ],
    [environment.AUDITORIA_ESTADO.EJECUCION.OBSERVACIONES_PREINFORME_AUDITADO]: [
      "Ver Documentos del informe",
    ],
  },

  [environment.ROL.ASISTENTE_DEPENDENCIA]: {
    [environment.AUDITORIA_ESTADO.EJECUCION.APROBADO_PREINFORME_JEFE]: [
      "Ver Documentos del informe",
    ],
    [environment.AUDITORIA_ESTADO.EJECUCION.REVISION_PREINFORME_AUDITADO]: [
      "Editar Preinforme",
      "Ver Documentos del informe",
    ],
    [environment.AUDITORIA_ESTADO.EJECUCION.APROBADO_PREINFORME_AUDITADO]: [
      "Ver Documentos del informe",
    ],
    [environment.AUDITORIA_ESTADO.EJECUCION.OBSERVACIONES_PREINFORME_AUDITADO]: [
      "Ver Documentos del informe",
    ],
  },
};

export const accionesEjecucionFinal: {
  [rol: string]: { [estado: number]: string[] };
} = {
  [environment.ROL.ADMIN]: {
    [environment.AUDITORIA_ESTADO.EJECUCION.POR_EJECUTAR]: [
      "Editar Informe",
    ],
    [environment.AUDITORIA_ESTADO.EJECUCION.CREANDO_INFORME_FINAL]: [
      "Editar Informe",
      "Ver Documentos del informe",
      "Historial de Observaciones",
      "Enviar a Aprobación por Jefe",
    ],
    [environment.AUDITORIA_ESTADO.EJECUCION.REVISION_INFORME_FINAL_JEFE]: [
      "Ver Informe",
      "Ver Documentos del informe",
      "Historial de Observaciones",
    ],
    [environment.AUDITORIA_ESTADO.EJECUCION.APROBADO_INFORME_FINAL_JEFE]: [
      "Ver Informe",
      "Ver Documentos del informe",
      "Historial de Observaciones",
    ],
    [environment.AUDITORIA_ESTADO.EJECUCION.RECHAZADO_INFORME_FINAL_JEFE]: [
      "Editar Informe",
      "Ver Documentos del informe",
      "Historial de Observaciones",
      "Enviar a Aprobación por Jefe",
    ],
  },

  [environment.ROL.JEFE]: {
    [environment.AUDITORIA_ESTADO.EJECUCION.REVISION_INFORME_FINAL_JEFE]: [
      "Editar Informe",
      "Ver Documentos del informe",
      "Historial de Observaciones",
    ],
    [environment.AUDITORIA_ESTADO.EJECUCION.APROBADO_INFORME_FINAL_JEFE]: [
      "Ver Informe",
      "Ver Documentos del informe",
      "Historial de Observaciones",
    ],
    [environment.AUDITORIA_ESTADO.EJECUCION.RECHAZADO_INFORME_FINAL_JEFE]: [
      "Editar Informe",
      "Ver Documentos del informe",
      "Historial de Observaciones",
    ],
  },

  [environment.ROL.AUDITOR_EXPERTO]: {
    [environment.AUDITORIA_ESTADO.EJECUCION.POR_EJECUTAR]: [
      "Editar Informe",
    ],
    [environment.AUDITORIA_ESTADO.EJECUCION.CREANDO_INFORME_FINAL]: [
      "Editar Informe",
      "Ver Documentos del informe",
      "Enviar a Aprobación por Jefe",
    ],
    [environment.AUDITORIA_ESTADO.EJECUCION.REVISION_INFORME_FINAL_JEFE]: [
      "Ver Informe",
      "Ver Documentos del informe",
      "Historial de Observaciones",
    ],
    [environment.AUDITORIA_ESTADO.EJECUCION.APROBADO_INFORME_FINAL_JEFE]: [
      "Ver Informe",
      "Ver Documentos del informe",
      "Historial de Observaciones",
    ],
    [environment.AUDITORIA_ESTADO.EJECUCION.RECHAZADO_INFORME_FINAL_JEFE]: [
      "Editar Informe",
      "Ver Documentos del informe",
      "Historial de Observaciones",
      "Enviar a Aprobación por Jefe",
    ],
  },

  [environment.ROL.AUDITOR]: {
    [environment.AUDITORIA_ESTADO.EJECUCION.POR_EJECUTAR]: [
      "Editar Informe",
    ],
    [environment.AUDITORIA_ESTADO.EJECUCION.CREANDO_INFORME_FINAL]: [
      "Editar Informe",
      "Ver Documentos del informe",
      "Enviar a Aprobación por Jefe",
    ],
    [environment.AUDITORIA_ESTADO.EJECUCION.REVISION_INFORME_FINAL_JEFE]: [
      "Ver Informe",
      "Ver Documentos del informe",
      "Historial de Observaciones",
    ],
    [environment.AUDITORIA_ESTADO.EJECUCION.APROBADO_INFORME_FINAL_JEFE]: [
      "Ver Informe",
      "Ver Documentos del informe",
      "Historial de Observaciones",
    ],
    [environment.AUDITORIA_ESTADO.EJECUCION.RECHAZADO_INFORME_FINAL_JEFE]: [
      "Editar Informe",
      "Ver Documentos del informe",
      "Historial de Observaciones",
      "Enviar a Aprobación por Jefe",
    ],
  },

  [environment.ROL.AUDITOR_ASISTENTE]: {
    [environment.AUDITORIA_ESTADO.EJECUCION.POR_EJECUTAR]: [
      "Editar Informe",
    ],
    [environment.AUDITORIA_ESTADO.EJECUCION.CREANDO_INFORME_FINAL]: [
      "Editar Informe",
      "Ver Documentos del informe",
      "Enviar a Aprobación por Jefe",
    ],
    [environment.AUDITORIA_ESTADO.EJECUCION.REVISION_INFORME_FINAL_JEFE]: [
      "Editar Informe",
      "Ver Documentos del informe",
      "Historial de Observaciones",
    ],
    [environment.AUDITORIA_ESTADO.EJECUCION.APROBADO_INFORME_FINAL_JEFE]: [
      "Editar Informe",
      "Ver Documentos del informe",
      "Historial de Observaciones",
    ],
    [environment.AUDITORIA_ESTADO.EJECUCION.RECHAZADO_INFORME_FINAL_JEFE]: [
      "Editar Informe",
      "Ver Documentos del informe",
      "Historial de Observaciones",
      "Enviar a Aprobación por Jefe",
    ],
  },

  [environment.ROL.JEFE_DEPENDENCIA]: {
    [environment.AUDITORIA_ESTADO.EJECUCION.CREANDO_INFORME_FINAL]: [
      "Ver Documentos del informe",
    ],
    [environment.AUDITORIA_ESTADO.EJECUCION.REVISION_INFORME_FINAL_JEFE]: [
      "Ver Documentos del informe",
    ],
    [environment.AUDITORIA_ESTADO.EJECUCION.APROBADO_INFORME_FINAL_JEFE]: [
      "Ver Informe",
      "Ver Documentos del informe",
    ],
    [environment.AUDITORIA_ESTADO.EJECUCION.RECHAZADO_INFORME_FINAL_JEFE]: [
      "Ver Documentos del informe",
    ],
  },

  [environment.ROL.ASISTENTE_DEPENDENCIA]: {
    [environment.AUDITORIA_ESTADO.EJECUCION.CREANDO_INFORME_FINAL]: [
      "Ver Documentos del informe",
    ],
    [environment.AUDITORIA_ESTADO.EJECUCION.REVISION_INFORME_FINAL_JEFE]: [
      "Ver Documentos del informe",
    ],
    [environment.AUDITORIA_ESTADO.EJECUCION.APROBADO_INFORME_FINAL_JEFE]: [
      "Ver Informe",
      "Ver Documentos del informe",
    ],
    [environment.AUDITORIA_ESTADO.EJECUCION.RECHAZADO_INFORME_FINAL_JEFE]: [
      "Ver Documentos del informe",
    ],
  },
};

export const accionesPlanMejoramiento: {
  [rol: string]: { [estado: number]: string[] };
} = {
  [environment.ROL.JEFE]: {
    [environment.AUDITORIA_ESTADO.PLAN_MEJORAMIENTO.SIN_PLAN_MEJORAMIENTO]: [
      "Asignar Auditor(es)",
    ],
    [environment.AUDITORIA_ESTADO.PLAN_MEJORAMIENTO.CREANDO_PLAN_MEJORAMIENTO]: [
      "Asignar Auditor(es)",
    ],
    // #979: las dependencias confirman y sus jefes firman antes de que el plan pase al auditor
    [environment.AUDITORIA_ESTADO.PLAN_MEJORAMIENTO.FIRMA_DEPENDENCIAS_PLAN_MEJORAMIENTO]: [
      "Asignar Auditor(es)",
      "Ver Plan",
      "Ver Observaciones",
    ],
    [environment.AUDITORIA_ESTADO.PLAN_MEJORAMIENTO.REVISION_PLAN_MEJORAMIENTO_AUDITOR]: [
      "Asignar Auditor(es)",
      "Ver Plan",
      "Ver Observaciones",
    ],
    [environment.AUDITORIA_ESTADO.PLAN_MEJORAMIENTO.APROBADO_PLAN_MEJORAMIENTO]: [
      "Asignar Auditor(es)",
      "Ver Plan",
      "Ver Documentos Auditoría",
      "Ver Observaciones",
    ],
    [environment.AUDITORIA_ESTADO.PLAN_MEJORAMIENTO.RECHAZADO_PLAN_MEJORAMIENTO]: [
      "Asignar Auditor(es)",
      "Ver Observaciones",
    ],
    [environment.AUDITORIA_ESTADO.PLAN_MEJORAMIENTO.FIN_PLAN_MEJORAMIENTO]: [
      "Ver Plan",
      "Ver Documentos Auditoría",
      "Ver Observaciones",
    ],
  },

  [environment.ROL.AUDITOR_EXPERTO]: {
    [environment.AUDITORIA_ESTADO.PLAN_MEJORAMIENTO.SIN_PLAN_MEJORAMIENTO]: [
      "Asignar Auditor(es)",
    ],
    [environment.AUDITORIA_ESTADO.PLAN_MEJORAMIENTO.CREANDO_PLAN_MEJORAMIENTO]: [
      "Asignar Auditor(es)",
    ],
    // #979: las dependencias confirman y sus jefes firman antes de que el plan pase al auditor
    [environment.AUDITORIA_ESTADO.PLAN_MEJORAMIENTO.FIRMA_DEPENDENCIAS_PLAN_MEJORAMIENTO]: [
      "Asignar Auditor(es)",
      "Ver Plan",
      "Ver Observaciones",
    ],
    [environment.AUDITORIA_ESTADO.PLAN_MEJORAMIENTO.REVISION_PLAN_MEJORAMIENTO_AUDITOR]: [
      "Asignar Auditor(es)",
      "Ver Plan",
      "Ver Observaciones",
    ],
    [environment.AUDITORIA_ESTADO.PLAN_MEJORAMIENTO.APROBADO_PLAN_MEJORAMIENTO]: [
      "Asignar Auditor(es)",
      "Ver Plan",
      "Ver Documentos Auditoría",
      "Ver Observaciones",
    ],
    [environment.AUDITORIA_ESTADO.PLAN_MEJORAMIENTO.RECHAZADO_PLAN_MEJORAMIENTO]: [
      "Asignar Auditor(es)",
      "Ver Observaciones",
    ],
    [environment.AUDITORIA_ESTADO.PLAN_MEJORAMIENTO.FIN_PLAN_MEJORAMIENTO]: [
      "Ver Plan",
      "Ver Documentos Auditoría",
      "Ver Observaciones",
    ],
  },

  [environment.ROL.AUDITOR]: {
    [environment.AUDITORIA_ESTADO.PLAN_MEJORAMIENTO.SIN_PLAN_MEJORAMIENTO]: [],
    [environment.AUDITORIA_ESTADO.PLAN_MEJORAMIENTO.CREANDO_PLAN_MEJORAMIENTO]: [],
    // #979: las dependencias confirman y sus jefes firman antes de que el plan pase al auditor
    [environment.AUDITORIA_ESTADO.PLAN_MEJORAMIENTO.FIRMA_DEPENDENCIAS_PLAN_MEJORAMIENTO]: [
      "Ver Plan",
      "Ver Observaciones",
    ],
    [environment.AUDITORIA_ESTADO.PLAN_MEJORAMIENTO.REVISION_PLAN_MEJORAMIENTO_AUDITOR]: [
      "Ver Plan",
      "Ver Observaciones",
    ],
    [environment.AUDITORIA_ESTADO.PLAN_MEJORAMIENTO.APROBADO_PLAN_MEJORAMIENTO]: [
      "Ver Plan",
      "Ver Documentos Auditoría",
      "Ver Observaciones",
    ],
    [environment.AUDITORIA_ESTADO.PLAN_MEJORAMIENTO.RECHAZADO_PLAN_MEJORAMIENTO]: [
      "Ver Observaciones",
    ],
    [environment.AUDITORIA_ESTADO.PLAN_MEJORAMIENTO.FIN_PLAN_MEJORAMIENTO]: [
      "Ver Plan",
      "Ver Documentos Auditoría",
      "Ver Observaciones",
    ],
  },

  [environment.ROL.AUDITOR_ASISTENTE]: {
    [environment.AUDITORIA_ESTADO.PLAN_MEJORAMIENTO.SIN_PLAN_MEJORAMIENTO]: [],
    [environment.AUDITORIA_ESTADO.PLAN_MEJORAMIENTO.CREANDO_PLAN_MEJORAMIENTO]: [],
    // #979: las dependencias confirman y sus jefes firman antes de que el plan pase al auditor
    [environment.AUDITORIA_ESTADO.PLAN_MEJORAMIENTO.FIRMA_DEPENDENCIAS_PLAN_MEJORAMIENTO]: [
      "Ver Plan",
      "Ver Observaciones",
    ],
    [environment.AUDITORIA_ESTADO.PLAN_MEJORAMIENTO.REVISION_PLAN_MEJORAMIENTO_AUDITOR]: [
      "Ver Plan",
      "Ver Observaciones",
    ],
    [environment.AUDITORIA_ESTADO.PLAN_MEJORAMIENTO.APROBADO_PLAN_MEJORAMIENTO]: [
      "Ver Plan",
      "Ver Documentos Auditoría",
      "Ver Observaciones",
    ],
    [environment.AUDITORIA_ESTADO.PLAN_MEJORAMIENTO.RECHAZADO_PLAN_MEJORAMIENTO]: [
      "Ver Observaciones",
    ],
    [environment.AUDITORIA_ESTADO.PLAN_MEJORAMIENTO.FIN_PLAN_MEJORAMIENTO]: [
      "Ver Plan",
      "Ver Documentos Auditoría",
      "Ver Observaciones",
    ],
  },

  [environment.ROL.JEFE_DEPENDENCIA]: {
    [environment.AUDITORIA_ESTADO.PLAN_MEJORAMIENTO.SIN_PLAN_MEJORAMIENTO]: [
      "Registrar Plan",
      "Ver Documentos Auditoría",
    ],
    [environment.AUDITORIA_ESTADO.PLAN_MEJORAMIENTO.CREANDO_PLAN_MEJORAMIENTO]: [
      "Registrar Plan",
      "Enviar a Revisión",
      "Ver Documentos Auditoría",
    ],
    // #979: las dependencias confirman y sus jefes firman antes de que el plan pase al auditor
    [environment.AUDITORIA_ESTADO.PLAN_MEJORAMIENTO.FIRMA_DEPENDENCIAS_PLAN_MEJORAMIENTO]: [
      "Registrar Plan",
      "Ver Documentos Auditoría",
      "Ver Observaciones",
    ],
    [environment.AUDITORIA_ESTADO.PLAN_MEJORAMIENTO.REVISION_PLAN_MEJORAMIENTO_AUDITOR]: [
      "Ver Documentos Auditoría",
      "Ver Observaciones",
    ],
    [environment.AUDITORIA_ESTADO.PLAN_MEJORAMIENTO.APROBADO_PLAN_MEJORAMIENTO]: [
      "Ver Plan",
      "Ver Documentos Auditoría",
      "Ver Observaciones",
    ],
    [environment.AUDITORIA_ESTADO.PLAN_MEJORAMIENTO.RECHAZADO_PLAN_MEJORAMIENTO]: [
      "Registrar Plan",
      "Enviar a Revisión",
      "Ver Documentos Auditoría",
      "Ver Observaciones",
    ],
    [environment.AUDITORIA_ESTADO.PLAN_MEJORAMIENTO.FIN_PLAN_MEJORAMIENTO]: [
      "Ver Plan",
      "Ver Documentos Auditoría",
      "Ver Observaciones",
    ],
  },

  [environment.ROL.ASISTENTE_DEPENDENCIA]: {
    [environment.AUDITORIA_ESTADO.PLAN_MEJORAMIENTO.SIN_PLAN_MEJORAMIENTO]: [
      "Registrar Plan",
      "Ver Documentos Auditoría",
    ],
    [environment.AUDITORIA_ESTADO.PLAN_MEJORAMIENTO.CREANDO_PLAN_MEJORAMIENTO]: [
      "Registrar Plan",
      "Enviar a Revisión",
      "Ver Documentos Auditoría",
    ],
    // #979: las dependencias confirman y sus jefes firman antes de que el plan pase al auditor
    [environment.AUDITORIA_ESTADO.PLAN_MEJORAMIENTO.FIRMA_DEPENDENCIAS_PLAN_MEJORAMIENTO]: [
      "Registrar Plan",
      "Ver Documentos Auditoría",
      "Ver Observaciones",
    ],
    [environment.AUDITORIA_ESTADO.PLAN_MEJORAMIENTO.REVISION_PLAN_MEJORAMIENTO_AUDITOR]: [
      "Ver Documentos Auditoría",
      "Ver Observaciones",
    ],
    [environment.AUDITORIA_ESTADO.PLAN_MEJORAMIENTO.APROBADO_PLAN_MEJORAMIENTO]: [
      "Ver Plan",
      "Ver Documentos Auditoría",
      "Ver Observaciones",
    ],
    [environment.AUDITORIA_ESTADO.PLAN_MEJORAMIENTO.RECHAZADO_PLAN_MEJORAMIENTO]: [
      "Registrar Plan",
      "Enviar a Revisión",
      "Ver Documentos Auditoría",
      "Ver Observaciones",
    ],
    [environment.AUDITORIA_ESTADO.PLAN_MEJORAMIENTO.FIN_PLAN_MEJORAMIENTO]: [
      "Ver Plan",
      "Ver Documentos Auditoría",
      "Ver Observaciones",
    ],
  },

  // El rol Ejecutor (EJECUTOR_AUDITADO) tiene, sobre el plan de mejoramiento, los
  // mismos permisos que el rol auditado (JEFE_DEPENDENCIA / ASISTENTE_DEPENDENCIA).
  [environment.ROL.EJECUTOR]: {
    [environment.AUDITORIA_ESTADO.PLAN_MEJORAMIENTO.SIN_PLAN_MEJORAMIENTO]: [
      "Registrar Plan",
      "Ver Documentos Auditoría",
    ],
    [environment.AUDITORIA_ESTADO.PLAN_MEJORAMIENTO.CREANDO_PLAN_MEJORAMIENTO]: [
      "Registrar Plan",
      "Enviar a Revisión",
      "Ver Documentos Auditoría",
    ],
    // #979: las dependencias confirman y sus jefes firman antes de que el plan pase al auditor
    [environment.AUDITORIA_ESTADO.PLAN_MEJORAMIENTO.FIRMA_DEPENDENCIAS_PLAN_MEJORAMIENTO]: [
      "Registrar Plan",
      "Ver Documentos Auditoría",
      "Ver Observaciones",
    ],
    [environment.AUDITORIA_ESTADO.PLAN_MEJORAMIENTO.REVISION_PLAN_MEJORAMIENTO_AUDITOR]: [
      "Ver Documentos Auditoría",
      "Ver Observaciones",
    ],
    [environment.AUDITORIA_ESTADO.PLAN_MEJORAMIENTO.APROBADO_PLAN_MEJORAMIENTO]: [
      "Ver Plan",
      "Ver Documentos Auditoría",
      "Ver Observaciones",
    ],
    [environment.AUDITORIA_ESTADO.PLAN_MEJORAMIENTO.RECHAZADO_PLAN_MEJORAMIENTO]: [
      "Registrar Plan",
      "Enviar a Revisión",
      "Ver Documentos Auditoría",
      "Ver Observaciones",
    ],
    [environment.AUDITORIA_ESTADO.PLAN_MEJORAMIENTO.FIN_PLAN_MEJORAMIENTO]: [
      "Ver Plan",
      "Ver Documentos Auditoría",
      "Ver Observaciones",
    ],
  },
};
