import { calcularFechaFinHabiles, contarDiasHabiles, fechasPlanDesdeAprobacion, sumarMeses } from './dias-habiles.util';

describe('dias-habiles.util', () => {
  describe('contarDiasHabiles', () => {
    it('no cuenta el día inicial ni los fines de semana', () => {
      // Viernes 7 de febrero de 2025 → lunes 10 de febrero de 2025
      expect(contarDiasHabiles(new Date(2025, 1, 7), new Date(2025, 1, 10))).toBe(1);
    });

    it('excluye festivos colombianos', () => {
      // Viernes 14 de marzo → martes 25 de marzo de 2025 (lunes 24 es festivo de San José)
      expect(contarDiasHabiles(new Date(2025, 2, 14), new Date(2025, 2, 25))).toBe(6);
    });

    it('devuelve 0 para la misma fecha y negativo si la fecha final es anterior', () => {
      const lunes = new Date(2025, 1, 10);
      expect(contarDiasHabiles(lunes, lunes)).toBe(0);
      expect(contarDiasHabiles(new Date(2025, 1, 12), lunes)).toBe(-2);
    });

    it('es consistente con calcularFechaFinHabiles', () => {
      const desde = new Date(2025, 1, 12);
      expect(contarDiasHabiles(desde, calcularFechaFinHabiles(desde, 3))).toBe(3);
    });
  });

  describe('fechasPlanDesdeAprobacion (#959)', () => {
    const dia = (f: Date) => `${f.getFullYear()}-${String(f.getMonth() + 1).padStart(2, '0')}-${String(f.getDate()).padStart(2, '0')}`;

    it('aprobado un martes: inicia el miércoles y la formulación vence 5 días hábiles después', () => {
      const { fechaApertura, fechaLimite } = fechasPlanDesdeAprobacion(new Date(2026, 10, 24, 15, 0), 5);
      expect(dia(fechaApertura)).toBe('2026-11-25');
      expect(dia(fechaLimite)).toBe('2026-12-01');
    });

    it('aprobado un viernes (incluso a las 23:30): inicia el lunes', () => {
      const { fechaApertura, fechaLimite } = fechasPlanDesdeAprobacion(new Date(2026, 10, 20, 23, 30), 5);
      expect(dia(fechaApertura)).toBe('2026-11-23');
      expect(dia(fechaLimite)).toBe('2026-11-27');
    });

    it('salta festivos: aprobado el jueves 24/12/2026 inicia el lunes 28/12', () => {
      const { fechaApertura } = fechasPlanDesdeAprobacion(new Date(2026, 11, 24, 10, 0), 5);
      expect(dia(fechaApertura)).toBe('2026-12-28');
    });

    it('el día 1 del plazo es el primer día hábil posterior', () => {
      const { fechaApertura, fechaLimite } = fechasPlanDesdeAprobacion(new Date(2026, 10, 24), 1);
      expect(dia(fechaLimite)).toBe(dia(fechaApertura));
    });
  });

  describe('sumarMeses (#959)', () => {
    const dia = (f: Date) => `${f.getFullYear()}-${String(f.getMonth() + 1).padStart(2, '0')}-${String(f.getDate()).padStart(2, '0')}`;

    it('12 meses exactos y cruce de año', () => {
      expect(dia(sumarMeses(new Date(2026, 10, 25), 12))).toBe('2027-11-25');
      expect(dia(sumarMeses(new Date(2026, 10, 25), 3))).toBe('2027-02-25');
    });

    it('usa el último día del mes si el día no existe', () => {
      expect(dia(sumarMeses(new Date(2028, 1, 29), 12))).toBe('2029-02-28');
      expect(dia(sumarMeses(new Date(2027, 0, 31), 1))).toBe('2027-02-28');
      expect(dia(sumarMeses(new Date(2028, 0, 31), 1))).toBe('2028-02-29');
    });

    it('no modifica la fecha recibida', () => {
      const base = new Date(2026, 10, 25);
      sumarMeses(base, 12);
      expect(dia(base)).toBe('2026-11-25');
    });
  });
});
