/**
 * Numeración de hallazgos en tres niveles: 2.{tema}.{hallazgo}.
 *
 * El "2" es la sección "Desarrollo de la auditoría" del informe. El consecutivo del hallazgo
 * no se reinicia por eje temático, y los hallazgos rechazados no se numeran (issue #994).
 * Debe mantenerse en sync con `reestructurarTemas` de la plantilla del informe en el MID.
 */
export interface HallazgoNumerado {
  hallazgoId: string;
  numero: string;
  hallazgo: any;
}

const SECCION_DESARROLLO = 2;

export function numeroTema(indiceTema: number): string {
  return `${SECCION_DESARROLLO}.${indiceTema + 1}`;
}

export function numerarHallazgos(
  temas: any[],
  hallazgos: any[],
): HallazgoNumerado[] {
  const temasActivos = (temas ?? []).filter((tema) => tema.activo !== false);

  return temasActivos.flatMap((tema, indiceTema) =>
    (tema.subtema ?? [])
      .filter((subtema: any) => subtema.activo !== false)
      .flatMap((subtema: any) =>
        (hallazgos ?? []).filter(
          (h) =>
            h.subtema_id?.toString() === subtema._id?.toString() &&
            h.activo !== false &&
            !h.rechazado,
        ),
      )
      .map((hallazgo: any, indice: number) => ({
        hallazgoId: hallazgo._id?.toString(),
        numero: `${numeroTema(indiceTema)}.${indice + 1}`,
        hallazgo,
      })),
  );
}
