import Holidays from 'date-holidays';

const hd = new Holidays('CO');
const festivosCache: Record<number, Set<string>> = {};

function getFestivosDelAnio(anio: number): Set<string> {
  if (!festivosCache[anio]) {
    festivosCache[anio] = new Set(
      hd.getHolidays(anio)
        .filter(h => h.type === 'public')
        .map(h => h.date.substring(0, 10))
    );
  }
  return festivosCache[anio];
}

function toKey(fecha: Date): string {
  return `${fecha.getFullYear()}-${String(fecha.getMonth() + 1).padStart(2, '0')}-${String(fecha.getDate()).padStart(2, '0')}`;
}

/** Devuelve true si la fecha es día hábil (no fin de semana ni festivo público colombiano). */
export function esDiaHabil(fecha: Date): boolean {
  const dia = fecha.getDay();
  if (dia === 0 || dia === 6) return false;
  return !getFestivosDelAnio(fecha.getFullYear()).has(toKey(fecha));
}

/**
 * Suma N días hábiles a una fecha base, excluyendo fines de semana
 * y festivos públicos colombianos. El día base NO cuenta — el conteo
 * empieza desde el día siguiente.
 * Usada para calcular fecha_limite de plan_mejoramiento (+8 días hábiles)
 * y fechaInicio de acciones de mejora.
 */
export function sumarDiasHabiles(fechaBase: Date, dias: number): Date {
  const resultado = new Date(fechaBase.getFullYear(), fechaBase.getMonth(), fechaBase.getDate());
  let contados = 0;
  while (contados < dias) {
    resultado.setDate(resultado.getDate() + 1);
    if (esDiaHabil(resultado)) contados++;
  }
  return resultado;
}

/**
 * Suma N días hábiles a una fecha base donde el día base SÍ cuenta como día 1
 * (salvo que sea festivo). Misma lógica que revision-documentos en ejecución.
 * Usada para calcular plazos de revisión de informes.
 */
export function calcularFechaFinHabiles(desde: Date, dias: number): Date {
  const result = new Date(desde.getFullYear(), desde.getMonth(), desde.getDate());
  const startYear = result.getFullYear();
  let count = getFestivosDelAnio(startYear).has(toKey(result)) ? 0 : 1;

  while (count < dias + 1) {
    result.setDate(result.getDate() + 1);
    const dow = result.getDay();
    if (dow === 0 || dow === 6) continue;
    if (!getFestivosDelAnio(result.getFullYear()).has(toKey(result))) count++;
  }

  return result;
}

/**
 * Cuenta los días hábiles después de `desde` hasta `hasta` inclusive (el día `desde` NO cuenta).
 * Devuelve un número negativo si `hasta` es anterior a `desde`.
 */
export function contarDiasHabiles(desde: Date, hasta: Date): number {
  const inicio = new Date(desde.getFullYear(), desde.getMonth(), desde.getDate());
  const fin = new Date(hasta.getFullYear(), hasta.getMonth(), hasta.getDate());
  const signo = fin < inicio ? -1 : 1;
  const [menor, mayor] = signo === 1 ? [inicio, fin] : [fin, inicio];

  let dias = 0;
  const actual = new Date(menor);
  while (actual < mayor) {
    actual.setDate(actual.getDate() + 1);
    if (esDiaHabil(actual)) dias++;
  }
  return signo * dias;
}

/**
 * Fechas del plan de mejoramiento a partir de la aprobación del informe final (#959):
 * - inicio (apertura): primer día hábil posterior a la aprobación. El día del evento no cuenta, así una
 *   aprobación en la noche no corre el plazo por la hora.
 * - límite de formulación: `diasFormulacion` días hábiles contados desde el día siguiente a la aprobación
 *   (el primer día hábil posterior es el día 1).
 * Misma regla que el MID (`dias-habiles.util.ts` de plan_anual_auditoria_mid).
 */
export function fechasPlanDesdeAprobacion(
  aprobacion: Date,
  diasFormulacion: number,
): { fechaApertura: Date; fechaLimite: Date } {
  return {
    fechaApertura: sumarDiasHabiles(aprobacion, 1),
    fechaLimite: sumarDiasHabiles(aprobacion, diasFormulacion),
  };
}

/**
 * Suma `meses` meses calendario a una fecha (hora local, sin la hora del día). Si el día no existe en el
 * mes resultante se usa el último (31/01 + 1 mes = 28/02; 29/02/2028 + 12 meses = 28/02/2029).
 * Misma regla que `sumarMeses` del MID.
 */
export function sumarMeses(fecha: Date, meses: number): Date {
  const dia = fecha.getDate();
  const resultado = new Date(fecha.getFullYear(), fecha.getMonth(), 1);
  resultado.setMonth(resultado.getMonth() + meses);
  const ultimoDia = new Date(resultado.getFullYear(), resultado.getMonth() + 1, 0).getDate();
  resultado.setDate(Math.min(dia, ultimoDia));
  return resultado;
}
