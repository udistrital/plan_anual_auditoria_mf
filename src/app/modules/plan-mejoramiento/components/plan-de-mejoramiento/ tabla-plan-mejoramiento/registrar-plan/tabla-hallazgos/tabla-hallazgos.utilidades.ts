import { descripcionATexto } from 'src/app/shared/utils/html.util';

export const hallazgosConstructorTabla = [
  {
    columnDef: 'noHallazgo',
    header: 'No Hallazgo',
    sortable: false,
    cell: (fila: any) => fila.hallazgoIndice,
  },
  {
    columnDef: 'descripcion',
    header: 'Descripción del Hallazgo',
    sortable: false,
    // Texto corto del hallazgo; la descripción completa es el respaldo si no tiene título
    cell: (fila: any) => fila.hallazgoTitulo || descripcionATexto(fila.hallazgoDescripcion),
  },
  {
    columnDef: 'causa',
    header: 'Causa del Hallazgo',
    sortable: false,
    // La causa es de cada acción (#947); la fila del hallazgo no la muestra
    cell: (fila: any) => (fila.accion ? fila.accion.causa || 'Sin causa registrada' : ''),
  },
  {
    columnDef: 'numero',
    header: 'No. Acción',
    sortable: false,
    cell: (fila: any) => fila.accion?.numero,
  },
  {
    columnDef: 'tipoAccion',
    header: 'Tipo de Acción',
    sortable: false,
    cell: (fila: any) => fila.accion?.tipoAccion,
  },
  {
    columnDef: 'accionPlanteada',
    header: 'Acción Planteada',
    sortable: false,
    cell: (fila: any) => fila.accion?.accionPlanteada,
  },
  {
    columnDef: 'nombreIndicador',
    header: 'Nombre de Indicador',
    sortable: false,
    cell: (fila: any) => fila.accion?.nombreIndicador,
  },
  {
    columnDef: 'formulaIndicador',
    header: 'Formula de Indicador',
    sortable: false,
    cell: (fila: any) => fila.accion?.formulaIndicador,
  },
  {
    columnDef: 'meta',
    header: 'Meta',
    sortable: false,
    cell: (fila: any) => fila.accion?.meta,
  },
  {
    columnDef: 'responsable',
    header: 'Responsable de la Acción',
    sortable: false,
    cell: (fila: any) => fila.accion?.responsable,
  },
  {
    columnDef: 'fechaInicio',
    header: 'Fecha Inicio',
    sortable: false,
    cell: (fila: any) => fila.accion?.fechaInicio,
  },
  {
    columnDef: 'fechaFin',
    header: 'Fecha Fin',
    sortable: false,
    cell: (fila: any) => fila.accion?.fechaFin,
  },
  {
    columnDef: 'estado',
    header: 'Estado',
    sortable: false,
    cell: () => '',
  },
  {
    columnDef: 'acciones',
    header: 'Acciones',
    sortable: false,
    cell: () => '',
  },
];

// Columnas de la matriz en Ver Plan (vista de dictamen del auditor); fórmula y fechas se consultan en el modal
export const columnasVistaDictamen = [
  'noHallazgo',
  'descripcion',
  'causa',
  'numero',
  'tipoAccion',
  'accionPlanteada',
  'nombreIndicador',
  'meta',
  'responsable',
];

export const iconosAccionHallazgo = new Map<string, string>([
  ['Editar Acción', 'edit'],
  ['Eliminar Acción', 'delete'],
]);

export const iconosUtilidadHallazgo = new Map<string, string>([
  ['Agregar Acción', 'add'],
  ['Remitir Hallazgo', 'send'],
  ['Histórico de Remisiones', 'history'],
  // Dependencia destino de un hallazgo remitido (#987)
  ['Revisar remisión', 'fact_check'],
  ['Marcar formulación terminada', 'task_alt'],
  ['Reabrir formulación', 'lock_open'],
]);
