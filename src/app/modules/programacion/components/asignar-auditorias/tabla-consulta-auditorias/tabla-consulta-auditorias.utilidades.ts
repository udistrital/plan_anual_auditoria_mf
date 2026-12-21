import { tituloYSubtituloAuditoria } from "src/app/shared/data/models/auditoria";

/** Posición (1, 2, …) de la auditoría entre las concretas de su padre; `undefined` si no aparece. */
export function posicionEnAuditoriaPadre(hermanas: { _id?: string }[], auditoriaId: string): number | undefined {
  const indice = hermanas.findIndex((hermana) => hermana._id === auditoriaId);
  return indice >= 0 ? indice + 1 : undefined;
}

export const colocacionesContructorTabla = [
  {
    columnDef: "numero",
    header: "No.",
    cell: (auditoria: any) => "",
    sortable: false,
  },
  {
    columnDef: "auditoria",
    header: "Auditoría",
    cell: (auditoria: any) => tituloYSubtituloAuditoria(auditoria),
    sortable: false,
  },
  {
    columnDef: "tipoEvaluacion",
    header: "Tipo de Evaluación",
    cell: (auditoria: any) => auditoria.tipo_evaluacion_nombre,
    sortable: false,
  },
  {
    columnDef: "auditores",
    header: "Auditor(es)",
    cell: (auditoria: any) =>
      auditoria.auditores?.map((a: any) => a.auditor_nombre).join(", ") ||
      "Sin Auditor(es)",
    sortable: false,
  },
  {
    columnDef: "estado",
    header: "Estado",
    cell: (auditoria: any) => auditoria.estado_nombre,
    sortable: false,
  },
  {
    columnDef: "acciones",
    header: "Acciones",
    cell: (auditoria: any) => "",
    sortable: false,
  },
];
