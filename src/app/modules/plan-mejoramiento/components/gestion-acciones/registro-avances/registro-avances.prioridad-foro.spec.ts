import { environment } from 'src/environments/environment';
import { PRIORIDAD_ROL_FORO } from './registro-avances.component';

/** Replica de RolService.getRolPrioritario: primer rol de la prioridad que el usuario tenga. */
const rolPrioritario = (roles: string[]) =>
  PRIORIDAD_ROL_FORO.find((r) => roles.includes(r)) ?? null;

describe('PRIORIDAD_ROL_FORO', () => {
  it('el Ejecutor va antes que los roles de dependencia', () => {
    const idxEjecutor = PRIORIDAD_ROL_FORO.indexOf(environment.ROL.EJECUTOR);
    const idxJefeDep = PRIORIDAD_ROL_FORO.indexOf(environment.ROL.JEFE_DEPENDENCIA);
    const idxAsisDep = PRIORIDAD_ROL_FORO.indexOf(environment.ROL.ASISTENTE_DEPENDENCIA);

    expect(idxEjecutor).toBeGreaterThan(-1);
    expect(idxEjecutor).toBeLessThan(idxJefeDep);
    expect(idxEjecutor).toBeLessThan(idxAsisDep);
  });

  it('un usuario Ejecutor + Jefe de Dependencia consulta el foro como Ejecutor', () => {
    expect(rolPrioritario([environment.ROL.JEFE_DEPENDENCIA, environment.ROL.EJECUTOR]))
      .toBe(environment.ROL.EJECUTOR);
  });

  it('Control Interno mantiene la prioridad más alta sobre el Ejecutor', () => {
    expect(rolPrioritario([environment.ROL.EJECUTOR, environment.ROL.AUDITOR]))
      .toBe(environment.ROL.AUDITOR);
  });

  it('un usuario solo de dependencia consulta como ese rol', () => {
    expect(rolPrioritario([environment.ROL.JEFE_DEPENDENCIA]))
      .toBe(environment.ROL.JEFE_DEPENDENCIA);
  });
});
