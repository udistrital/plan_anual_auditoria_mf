import { Auditoria, etiquetaSinSubtitulo, subtituloReal } from "src/app/shared/data/models/auditoria";
import { environment } from "src/environments/environment";

export interface AuditoriaEspecialTablaRow extends Partial<Auditoria> {
  numero: string;
  auditores_id?: number[];
  auditores_nombre?: string[];
  esAuditoriaConcreta: boolean;
  /** Posición de la auditoría concreta dentro de su padre (1, 2, …); da el #N de la guía «Sin Subtítulo (#N)». */
  numeroConcreto?: number;
  cantidadConcretasCargadas?: number;
  expandido?: boolean;
  filaOculta: boolean;
}

function prepararCadenaAuditores(auditoria: AuditoriaEspecialTablaRow): string {
  if (!auditoria?.auditores_nombre || auditoria.auditores_nombre.length === 0)
    return "Sin Auditores";

  const auditores: string[] = auditoria.auditores_nombre.map(nombre =>
      nombre.trim().toLowerCase().split(" ")
        .map(palabra => palabra.charAt(0).toUpperCase() + palabra.slice(1))
        .join(" ")
    );
  
  return auditores.join(", ");
}

export interface ColumnaTablaAuditoriaEspecial {
  columnDef: string;
  header: string;
  cell: (auditoria: AuditoriaEspecialTablaRow) => string;
  sortable: boolean;
}

export const planeacionAuditoriaEspecialIniciada = (
  auditorias: Array<{ estado_id?: number | null }>,
): boolean =>
  auditorias.some(
    (auditoria) =>
      typeof auditoria.estado_id !== "number" ||
      auditoria.estado_id >= environment.AUDITORIA_ESTADO.PLANEACION.CREANDO_PROGRAMA,
  );

export const tituloAuditoriaEspecial = (
  auditoria: AuditoriaEspecialTablaRow,
): string => {
  if (auditoria.esAuditoriaConcreta) {
    // Etiqueta solo de pantalla: nunca se guarda como subtítulo (#974)
    return subtituloReal(auditoria) || etiquetaSinSubtitulo(auditoria.numeroConcreto ?? 1);
  }

  return auditoria.titulo ?? "Sin Titulo";
};

export const cronogramaAuditoriaEspecial = (
  auditoria: AuditoriaEspecialTablaRow,
): string => {
  if (auditoria.esAuditoriaConcreta) {
    return "";
  }

  if (Array.isArray(auditoria.cronograma_nombre) && auditoria.cronograma_nombre.length > 0) {
    return auditoria.cronograma_nombre.join(", ");
  }

  return "Sin Cronograma";
};

export const colocacionesContructorTablaEspeciales: ColumnaTablaAuditoriaEspecial[] = [
  {
    columnDef: "expandir",
    header: "",
    cell: (_auditoria: AuditoriaEspecialTablaRow) => "",
    sortable: false,
  },
  {
    columnDef: "numero",
    header: "No.",
    cell: (_auditoria: AuditoriaEspecialTablaRow) => "",
    sortable: false,
  },
  {
    columnDef: "auditoria",
    header: "Auditoría",
    cell: (auditoria: AuditoriaEspecialTablaRow) =>
      tituloAuditoriaEspecial(auditoria),
    sortable: false,
  },
  {
    columnDef: "tipoEvaluacion",
    header: "Tipo de Evaluación",
    cell: (auditoria: AuditoriaEspecialTablaRow) =>
      auditoria.esAuditoriaConcreta ? ""
        : auditoria.tipo_evaluacion_nombre ?? "Sin Asignar",
    sortable: false,
  },
  {
    columnDef: "auditor",
    header: "Auditor(es)",
    cell: (_auditoria: AuditoriaEspecialTablaRow) =>
      !_auditoria.esAuditoriaConcreta ? "" : prepararCadenaAuditores(_auditoria),
    sortable: false,
  },
  {
    columnDef: "cronograma",
    header: "Cronograma de Actividades",
    cell: (auditoria: AuditoriaEspecialTablaRow) =>
      cronogramaAuditoriaEspecial(auditoria),
    sortable: false,
  },
  {
    columnDef: "estado",
    header: "Estado",
    cell: (auditoria: AuditoriaEspecialTablaRow) =>
      auditoria.estado_nombre ?? "Sin estado",
    sortable: false,
  },
  {
    columnDef: "acciones",
    header: "Acciones",
    cell: (_auditoria: AuditoriaEspecialTablaRow) => "",
    sortable: false,
  },
];
