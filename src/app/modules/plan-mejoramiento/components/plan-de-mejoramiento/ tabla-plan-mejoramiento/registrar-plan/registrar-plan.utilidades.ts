type IdHallazgoAccion = string | { _id?: string } | null | undefined;

export interface AccionResumenPlan {
  hallazgo_id: IdHallazgoAccion;
  estado_id?: number | null;
}

export function planExternoListoParaEnviar(
  hallazgos: readonly { _id: string }[],
  acciones: readonly AccionResumenPlan[],
  estadosPermitidos: { pendiente: number; conforme: number },
): boolean {
  if (!hallazgos.length || !acciones.length) return false;

  const idsHallazgos = new Set(hallazgos.map(hallazgo => hallazgo._id));
  const idsConAcciones = new Set<string>();

  for (const accion of acciones) {
    const hallazgoId = typeof accion.hallazgo_id === 'string'
      ? accion.hallazgo_id
      : accion.hallazgo_id?._id;
    if (!hallazgoId || !idsHallazgos.has(hallazgoId)) return false;

    const estadoId = accion.estado_id ?? estadosPermitidos.pendiente;
    if (estadoId !== estadosPermitidos.pendiente && estadoId !== estadosPermitidos.conforme) {
      return false;
    }
    idsConAcciones.add(hallazgoId);
  }

  return hallazgos.every(hallazgo => idsConAcciones.has(hallazgo._id));
}
