import { Formulario } from "src/app/shared/data/models/formulario.model";

export const formularioInformacionAuditoria: Formulario = {
  campos: [
    {
      nombre: "consecutivo_no_auditoria",
      descripcion: "No Auditoría y/o seguimiento",
      etiqueta: "No Auditoría y/o seguimiento",
      icono: "format_list_numbered",
      tipo: "number",
      placeholder: "Escriba aquí el número de la auditoría",
      deshabilitado: true,
      validaciones: [{ tipo: "requerido", valor: "" }],
      claseGrid: "col-lg-6 col-md-6 col-sm-12 col-xs-12",
    },
    {
      nombre: "fecha_emision",
      etiqueta: "Fecha de Emisión Preliminar",
      icono: "event",
      parametros: {
        vista: "year",
        fecha_inicio: "2024-01-01T05:00:00.000Z",
      },
      validaciones: [{ tipo: "requerido", valor: "" }],
      deshabilitado: false,
      tipo: "date",
      claseGrid: "col-lg-6 col-md-6 col-sm-12 col-xs-12",
    },
    {
      // La fecha final no puede ser anterior a la fecha de emisión preliminar.
      nombre: "fecha_emision_final",
      etiqueta: "Fecha de Emisión Final",
      icono: "event_available",
      tooltip: "La fecha no puede ser anterior a la Fecha de Emisión Preliminar.",
      parametros: {
        vista: "year",
        fecha_minima_dependiente: "fecha_emision",
        solo_validar_minimo_dependiente: true,
      },
      // Obligatoria al registrar el informe.
      validaciones: [{ tipo: "requerido", valor: "" }],
      deshabilitado: true,
      tipo: "date",
      claseGrid: "col-lg-6 col-md-6 col-sm-12 col-xs-12",
    },
    {
      nombre: "macroproceso",
      etiqueta: "Macroproceso",
      icono: "account_tree",
      tipo: "text",
      deshabilitado: true,
      claseGrid: "col-lg-6 col-md-6 col-sm-12 col-xs-12",
    },
    {
      nombre: "proceso",
      etiqueta: "Proceso",
      icono: "account_tree",
      tipo: "text",
      deshabilitado: true,
      claseGrid: "col-lg-6 col-md-6 col-sm-12 col-xs-12",
    },
    {
      nombre: "objetivo_auditoria",
      etiqueta: "Objetivo de la Auditoría",
      icono: "flag",
      tipo: "quill",
      validaciones: [{ tipo: "requerido", valor: "" }],
      deshabilitado: true,
      claseGrid: "col-lg-12 col-md-12 col-sm-12 col-xs-12",
      placeholder: "",
      quillConfig: {
        toolbar: [
          ["bold", "italic"],
          [{ list: "ordered" }, { list: "bullet" }]
        ],
      },
    },
    {
      nombre: "alcance_auditoria",
      etiqueta: "Alcance de la Auditoría",
      icono: "visibility",
      tipo: "quill",
      validaciones: [{ tipo: "requerido", valor: "" }],
      deshabilitado: true,
      claseGrid: "col-lg-12 col-md-12 col-sm-12 col-xs-12",
      placeholder: "",
      quillConfig: {
        toolbar: [
          ["bold", "italic"],
          [{ list: "ordered" }, { list: "bullet" }]
        ],
      },
    },
    {
      nombre: "criterios",
      etiqueta: "Criterios",
      icono: "check_circle",
      tipo: "quill",
      validaciones: [{ tipo: "requerido", valor: "" }],
      deshabilitado: true,
      claseGrid: "col-lg-12 col-md-12 col-sm-12 col-xs-12 mb-4",
      placeholder: "",
      quillConfig: {
        toolbar: [
          ["bold", "italic"],
          [{ list: "ordered" }, { list: "bullet" }]
        ],
      },
    },
    {
      nombre: "muestra",
      etiqueta: "Muestra",
      icono: "assignment",
      descripcion: "En caso de no aplicr se debe indicar (N/A)",
      tipo: "textarea",
      validaciones: [{ valor: "" }],
      placeholder: "En caso de no aplicar se debe indicar (N/A)",
      deshabilitado: false,
      claseGrid: "col-lg-12 col-md-12 col-sm-12 col-xs-12",
    },
  ],
};

export const formularioDependencias: Formulario = {
  campos: [
    {
      nombre: "dependencia_id",
      etiqueta: "Dependencia",
      tipo: "text",
      deshabilitado: true,
      claseGrid: "d-none",
    },
    {
      nombre: "jefe_nombre",
      etiqueta: "Jefe dependencia",
      icono: "person",
      tipo: "text",
      deshabilitado: true,
      claseGrid: "col-lg-6 col-md-6 col-sm-12 col-xs-12",
    },
    {
      nombre: "asistente_nombre",
      etiqueta: "Asistente dependencia",
      icono: "supervisor_account",
      tipo: "text",
      deshabilitado: true,
      claseGrid: "col-lg-6 col-md-6 col-sm-12 col-xs-12",
    },
    {
      nombre: "jefe_correo",
      etiqueta: "Correo Jefe dependencia",
      icono: "email",
      tipo: "email",
      deshabilitado: true,
      claseGrid: "col-lg-6 col-md-6 col-sm-12 col-xs-12",
    },
    {
      nombre: "asistente_correo",
      etiqueta: "Correo Asistente dependencia",
      icono: "email",
      tipo: "email",
      deshabilitado: true,
      claseGrid: "col-lg-6 col-md-6 col-sm-12 col-xs-12",
    },
    {
      nombre: "correo_dependencia",
      etiqueta: "Correo Dependencia",
      icono: "email",
      tipo: "email",
      deshabilitado: true,
      claseGrid: "col-lg-6 col-md-6 col-sm-12 col-xs-12",
    },
    {
      nombre: "correo_complementario",
      etiqueta: "Correo Complementario",
      icono: "email",
      tipo: "email",
      validaciones: [{ tipo: "email", valor: "" }],
      deshabilitado: true,
      claseGrid: "col-lg-6 col-md-6 col-sm-12 col-xs-12",
    },
  ]
};

export function fechaCalendarioLocal(valor: unknown): Date | null {
  if (valor instanceof Date) {
    if (!Number.isFinite(valor.getTime())) return null;
    return new Date(valor.getFullYear(), valor.getMonth(), valor.getDate());
  }

  if (typeof valor !== "string") return null;
  const coincidencia = /^(\d{4})-(\d{2})-(\d{2})/.exec(valor);
  if (!coincidencia) return null;

  const anio = Number(coincidencia[1]);
  const mes = Number(coincidencia[2]);
  const dia = Number(coincidencia[3]);
  const fecha = new Date(anio, mes - 1, dia);
  if (
    fecha.getFullYear() !== anio ||
    fecha.getMonth() !== mes - 1 ||
    fecha.getDate() !== dia
  ) {
    return null;
  }
  return fecha;
}

export function fechaMinimaEmisionFinal(fechaEmisionPreliminar: unknown): Date | null {
  return fechaCalendarioLocal(fechaEmisionPreliminar);
}
