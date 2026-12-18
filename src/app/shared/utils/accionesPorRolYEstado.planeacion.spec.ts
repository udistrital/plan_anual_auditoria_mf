import { environment } from 'src/environments/environment';
import { accionesPlaneacion } from './accionesPorRolYEstado';

const { PLANEACION } = environment.AUDITORIA_ESTADO;

describe('accionesPlaneacion - Jefe OCI', () => {
  const accionesJefe = accionesPlaneacion[environment.ROL.JEFE];

  it.each([
    ['Revisión programa por Jefe', PLANEACION.REVISION_PROGRAMA_JEFE],
    ['Rechazado por Jefe', PLANEACION.RECHAZADO_PROGRAMA_JEFE],
  ])('puede editar la auditoría en %s', (_nombre, estado) => {
    expect(accionesJefe[estado]).toContain('Editar Auditoría');
  });

  it.each([
    ['Creando programa', PLANEACION.CREANDO_PROGRAMA],
    ['Revisión programa por auditado', PLANEACION.REVISION_PROGRAMA_AUDITADO],
    ['Aprobado por auditado', PLANEACION.APROBADO_PROGRAMA_AUDITADO],
  ])('no puede editar la auditoría en %s', (_nombre, estado) => {
    expect(accionesJefe[estado]).not.toContain('Editar Auditoría');
  });
});
