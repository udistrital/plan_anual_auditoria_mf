export const environment = {
  production: false,

  AUTENTICACION_MID_SERVICE:
    "https://autenticacion.portaloas.udistrital.edu.co/apioas/autenticacion_mid/v1/",
  NOTIFICACIONES_MID_SERVICE:
    "https://autenticacion.portaloas.udistrital.edu.co/apioas/notificacion_mid/v1/",
  ORIGEN_CORREO_NOTIFICACIONES:
    "sisifonotificaciones@udistrital.edu.co",
  GESTOR_DOCUMENTAL_SERVICE:
    "https://autenticacion.portaloas.udistrital.edu.co/apioas/gestor_documental_mid/v1/",
  PARAMETROS_SERVICE:
    "https://autenticacion.portaloas.udistrital.edu.co/apioas/parametros/v1/",
  // PLAN_ANUAL_AUDITORIA_SERVICE:
  //   "https://autenticacion.portaloas.udistrital.edu.co/apioas/plan_anual_auditoria_crud/v1/",
  PLAN_ANUAL_AUDITORIA_SERVICE:
    "http://localhost:8080/",
  // PLAN_ANUAL_AUDITORIA_MID:
  //   "https://autenticacion.portaloas.udistrital.edu.co/apioas/plan_anual_auditoria_mid/v1/",
  PLAN_ANUAL_AUDITORIA_MID:
    "http://localhost:8081/",
  TERCEROS_SERVICE:
    "https://autenticacion.portaloas.udistrital.edu.co/apioas/terceros_crud/v1/",
  OIKOS_SERVICE:
    "https://autenticacion.portaloas.udistrital.edu.co/apioas/oikos_crud_api/v2/",
  FIRMA_SERVICE:
    "https://autenticacion.portaloas.udistrital.edu.co/apioas/firma_electronica_mid/v1/",

  PLANTILLA_CARGUE_MASIVO: "d3094258-3039-4990-9f5c-a3b1c41eb4d2",
  PLANTILLA_CARGUE_MASIVO_ACTIVIDADES: "4594d4ca-7315-4dc8-b471-959edd26e1ed",

  /** Name for the bulk download file of audits. Excludes file extension. */
  NOMBRE_ARCHIVO_DESCARGA_AUDITORIAS: "Auditorias_PAA",

  // ── Notificaciones ─────────────────────────────────────────────────────────────
  // Interruptores: el general (true = activas) apaga todo; el de prueba redirige todo envío a los correos indicados; el de por acción
  // apaga solo las notificaciones por acción.

  NOTIFICACIONES_HABILITADAS: true,
  /**
   * Correos de prueba (buzones públicos de yopmail). Mientras tenga al menos un correo, TODAS las notificaciones salen solo
   * hacia ellos (se reemplazan To, CC y BCC) y nadie más las recibe; si ninguno es un correo válido, no se envía nada.
   * Para enviar a los destinatarios reales, déjela vacía (`[]`).
   */
  NOTIFICACIONES_DESTINATARIOS_DE_PRUEBA: [
    "sisifo-pm-pruebas-959@yopmail.com",
    "pruebaspaa26@yopmail.com",
  ],

  /**
   * Desactivación rápida de las notificaciones del Plan de Mejoramiento que se disparan **por acción** (#959: NOT-003 apoyo
   * vinculado, NOT-009 y NOT-010 cargue bloqueado/habilitado y NOT-011 calificación). Pueden generar muchos correos: con
   * `false` no se envía ninguna de las cuatro. Solo aplica con `NOTIFICACIONES_HABILITADAS` en true; las demás
   * notificaciones del plan dependen solo de ese interruptor general.
   */
  NOTIFICACIONES_POR_ACCION_HABILITADAS: true,

  // Destinatarios fijos de cada notificación (se suman a los dinámicos)

  /**
   * Destination emails for audit plan notifications.
   * TODO: Add with dependency and chief emails.
   */
  NOTIFICACION_PLAN_AUDITORIA_DESTINATARIOS: {
    /** Direct recipient emails go here */
    ToAddresses: [
      "pruebaspaa266jefe@yopmail.com",
    ],
    /** Carbon copy recipient emails go here */
    CcAddresses: [
      // "copy.to@ejemplo.com"
      "pruebaspaa26@yopmail.com",
    ],
    /** Blind carbon copy recipient emails go here */
    BccAddresses: [
      // "blind.copy.to@ejemplo.com"
    ]
  },

  NOTIFICACION_PLAN_AUDITORIA_RECHAZO_DESTINATARIOS: {
    ToAddresses: [
      "pruebaspaa26auditor@yopmail.com",
    ],
    CcAddresses: [
      "pruebaspaa26@yopmail.com",
    ],
    BccAddresses: []
  },

  NOTIFICACION_PROGRAMA_TRABAJO_ENVIO_JEFE_DESTINATARIOS: {
    ToAddresses: [
      "pruebaspaa266jefe@yopmail.com",
    ],
    CcAddresses: [
      // "copy.to@ejemplo.com"
    ],
    BccAddresses: []
  },

  NOTIFICACION_PROGRAMA_TRABAJO_RECHAZO_JEFE_DESTINATARIOS: {
    ToAddresses: [
      "pruebaspaa26auditor@yopmail.com",
    ],
    CcAddresses: [
      // "copy.to@ejemplo.com"
    ],
    BccAddresses: []
  },

  NOTIFICACION_PROGRAMA_TRABAJO_ENVIO_AUDITADO_DESTINATARIOS: {
    ToAddresses: [
      "pruebaspaa26auditado@yopmail.com",
    ],
    CcAddresses: [
      // "copy.to@ejemplo.com"
    ],
    BccAddresses: []
  },

  NOTIFICACION_PROGRAMA_TRABAJO_RECHAZO_AUDITADO_DESTINATARIOS: {
    ToAddresses: ["pruebaspaa26auditor@yopmail.com",],
    CcAddresses: [
      // "copy.to@ejemplo.com"
    ],
    BccAddresses: []
  },

  NOTIFICACION_ACEPTACION_AUDITADO_DESTINATARIOS: {
    ToAddresses: [
      // correos fijos adicionales para pruebas
      "pruebaspaa26auditor@yopmail.com",
    ],
    CcAddresses: [
      // "copy.to@ejemplo.com"
    ],
    BccAddresses: []
  },

  NOTIFICACION_PREINFORME_ENVIO_AUDITADO_DESTINATARIOS: {
    ToAddresses: [
      "pruebaspaa26auditado@yopmail.com",
    ],
    CcAddresses: [],
    BccAddresses: []
  },

  /**
   * Destinatarios fijos de las notificaciones del flujo del Plan de Mejoramiento (#959).
   * Se suman a los dinámicos (dependencia, ejecutores, auditores). Vacío a propósito: sin buzones de prueba.
   */
  NOTIFICACION_PLAN_MEJORAMIENTO_DESTINATARIOS: {
    ToAddresses: [] as string[],
    CcAddresses: [] as string[],
    BccAddresses: [] as string[],
  },
  // ───────────────────────────────────────────────────────────────────────────────

  VIGENCIAS: {
    TIPO_PARAMETRO_ID: 121,
  },

  PLAN_ESTADO: {
    EN_BORRADOR_ID: 6790,
    EN_REVISION_JEFE_ID: 6791,
    APROBADO_JEFE_ID: 6792,
    EN_REVISION_SECRETARIO_ID: 6793,
    APROBADO_SECRETARIO_ID: 6794,
    RECHAZADO: 6806,
  },

  AUDITORIA_PADRE_ESTADO: {
    BORRADOR_ID: 7096,
    APROBADA_PAA_ID: 7097,
    CON_MODIFICACION_EXTEMPORANEA_ID: 7098,
    ELIMINADA_ID: 7133,
  },

  AUDITORIA_ESTADO: {
    TIPO_PARAMETRO_ID: 159,
    PROGRAMACION: {
      BORRADOR_ID: 7060,
      POR_ASIGNAR: 7061,
      AUDITOR_ASIGNADO: 7062,
    },
    PLANEACION: {
      CREANDO_PROGRAMA: 7063,
      REVISION_PROGRAMA_JEFE: 7064,
      APROBADO_PROGRAMA_JEFE: 7065,
      RECHAZADO_PROGRAMA_JEFE: 7066,
      REVISION_PROGRAMA_AUDITADO: 7067,
      APROBADO_PROGRAMA_AUDITADO: 7068,
    },
    EJECUCION: {
      POR_EJECUTAR: 7069,

      // INFORME PRELIMINAR
      CREANDO_PREINFORME: 7070,
      REVISION_PREINFORME_JEFE: 7071,
      APROBADO_PREINFORME_JEFE: 7072,
      RECHAZADO_PREINFORME_JEFE: 7073,
      REVISION_PREINFORME_AUDITADO: 7074,
      APROBADO_PREINFORME_AUDITADO: 7075,
      OBSERVACIONES_PREINFORME_AUDITADO: 7076,

      // INFORME FINAL
      CREANDO_INFORME_FINAL: 7077,
      REVISION_INFORME_FINAL_JEFE: 7078,
      APROBADO_INFORME_FINAL_JEFE: 7079,
      RECHAZADO_INFORME_FINAL_JEFE: 7080,
    },
    PLAN_MEJORAMIENTO: {
      SIN_PLAN_MEJORAMIENTO: 7081,
      CREANDO_PLAN_MEJORAMIENTO: 7082,
      REVISION_PLAN_MEJORAMIENTO_AUDITOR: 7083,
      APROBADO_PLAN_MEJORAMIENTO: 7084,
      RECHAZADO_PLAN_MEJORAMIENTO: 7085,
      FIN_PLAN_MEJORAMIENTO: 7086,
    },
  },

  ACCION_MEJORA_ESTADOS: {
    PENDIENTE_REVISION: 7160,
    APROBADA: 7161,
    RECHAZADA: 7163,
  },

  MESES: {
    TIPO_PARAMETRO_ID: 139,
  },

  PLAN_MEJORAMIENTO: {
    FUENTES_TIPO_PARAMETRO_ID: 170,
  },

  TIPO_EVALUACION: {
    TIPO_PARAMETRO_ID: 136,
    AUDITORIA_INTERNA_ID: 6770,
    // El Id de "Auditoría Externa" se resuelve en tiempo de ejecución desde Parámetros, igual que
    // el MID resuelve la fuente del plan (por CodigoAbreviacion dentro del TipoParametro). El código
    // y el nombre permiten localizar el parámetro; AUDITORIA_EXTERNA_ID solo es el respaldo si la
    // consulta falla. Ver ParametrosUtilsService.getTipoEvaluacionExternaId.
    AUDITORIA_EXTERNA_CODIGO: "Auditoría Externa",
    AUDITORIA_EXTERNA_NOMBRE: "Auditoría Externa",
    // Pruebas: mientras el parámetro "Auditoría Externa" no exista en Parámetros, su id es 0 (igual
    // que el respaldo del MID). Así el MF consulta con el mismo id con que se registran los planes.
    AUDITORIA_EXTERNA_ID: 0,
    SEGUIMIENTO_ID: 6771,
    INFORME_ID: 6772,
  },

  AUDITORIA_FASE: {
    PROGRAMACION: "PROGRAMACION",
    PLANEACION: "PLANEACION",
    EJECUCION_PRELIMINAR: "EJECUCION PRELIMINAR",
    EJECUCION_FINAL: "EJECUCION FINAL",
    PLAN_MEJORAMIENTO: "PLAN DE MEJORAMIENTO",
  },

  TIPO_DOCUMENTO: {
    ACTA_COMITE_COORDINADOR: 179,
    PROGRAMA_TRABAJO_AUDITORIA: 180,
    MATRIZ_FUNCION_PUBLICA: 181,
    PLANTILLAS: 182,
    PLANES_AUDITORIA: 178,
    ACTA_MODIFICACION: 194,
    INFORMES: 195,
    PLAN_MEJORAMIENTO: 201
  },

  TIPO_DOCUMENTO_PARAMETROS: {
    ACTA_COMITE_COORDINADOR: 6820,
    MATRIZ_FUNCION_PUBLICA: 6811,
    PLAN_ANUAL_AUDITORIA_ORIGINAL: 6810,
    PLAN_ANUAL_AUDITORIA_ACTUALIZADO: 7094,
    PROGRAMA_TRABAJO: 6812,
    SOLICITUD_INFORMACION: 6813,
    CARTA_PRESENTACION: 6814,
    COMPROMISO_ETICO: 6815,
    INFORME_PRELIMINAR: 7092,
    INFORME_FINAL: 7093,
    ACTA_MODIFICACION_PLAN: 7095,
    PLAN_MEJORAMIENTO: 7169,
    SOPORTE_AVANCE_ACCIONES: 7170,
  },

  INFO_AUDITORIA: {
    TIPOS_PROCESO: {
      ID: 140,
      VALORES: {
        MACROPROCESO: {
          PARAMETRO_ID: 6796,
          TIPO_PARAMETRO_ID: 148,
        },
        PROCESO: {
          PARAMETRO_ID: 6797,
          TIPO_PARAMETRO_ID: 149,
        },
        DEPENDENCIA: {
          PARAMETRO_ID: 6798,
        },
      },
    },
    CARGOS_LIDER_ID: 150,
    CARGOS_RESPONSABLE_ID: 151,
  },

  ROL: {
    ADMIN: "ADMIN_SISIFO",
    JEFE: "JEFE_CONTROL_INTERNO",
    SECRETARIO: "SECRETARIO_AUDITOR",
    AUDITOR_EXPERTO: "AUDITOR_EXPERTO",
    AUDITOR: "AUDITOR",
    AUDITOR_ASISTENTE: "AUDITOR_ASISTENTE",
    JEFE_DEPENDENCIA: "JEFE_DEPENDENCIA",
    ASISTENTE_DEPENDENCIA: "ASISTENTE_DEPENDENCIA",
    EJECUTOR: "EJECUTOR_AUDITADO",
  },
  ROLES_CREACION: {
    PROGRAMACION: ["ADMIN_SISIFO", "AUDITOR_EXPERTO"],
    PLANEACION: ["ADMIN_SISIFO", "AUDITOR_EXPERTO", "AUDITOR", "AUDITOR_ASISTENTE"],
  },

  CARGO: {
    JEFE_DEPENDENCIA_ID: 312,
    ASISTENTE_DEPENDENCIA_ID: 320,
  },

  DIAS_REVISION_PREINFORME: 3,
  DIAS_FORMULACION_PLAN: 5,
  // La fecha límite de ejecución de una acción no supera el inicio del plan más estos meses (#959)
  MESES_MAXIMOS_EJECUCION: 12,
  DIAS_REVISION_PLAN_AUDITOR: 5,
  DEPENDENCIA_OCI_ID: 32,
};
