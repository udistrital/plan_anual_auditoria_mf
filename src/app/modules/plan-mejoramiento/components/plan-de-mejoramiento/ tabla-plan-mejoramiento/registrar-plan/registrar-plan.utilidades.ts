type IdHallazgoAccion = string | { _id?: string } | null | undefined;

export interface AccionResumenPlan {
  hallazgo_id: IdHallazgoAccion;
  estado_id?: number | null;
}
