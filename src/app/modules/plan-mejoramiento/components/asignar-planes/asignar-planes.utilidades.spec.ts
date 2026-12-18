import { environment } from 'src/environments/environment';
import { crearFila, filtrarFilas, opcionesFiltro, rolesAsignacion } from './asignar-planes.utilidades';

const ESTADO = environment.AUDITORIA_ESTADO.PLAN_MEJORAMIENTO;
const JEFE = environment.ROL.JEFE;

const auditoria = (no: string, estadoId: number, auditoresPlan: string[], extra: object = {}) => ({
  auditoria_id: `a${no}`, no_auditoria: no, vigencia_nombre: '2026', titulo: `Auditoría ${no}`,
  tipo_evaluacion_nombre: 'Auditoría Interna', auditores_auditoria: ['Ana Gómez'], auditores_plan: auditoresPlan,
  dependencia_nombre: 'Administración Ambiental', plan_mejoramiento_id: `p${no}`, estado_plan_id: estadoId,
  estado_plan_nombre: '', total_hallazgos: 0, total_observaciones: 0, fecha_inicio: null, fecha_fin: null,
  fecha_aprobacion_informe: null, fecha_limite: null, fecha_estado: null, total_acciones: 0, acciones_aprobadas: 0,
  asignada: true, ...extra,
}) as any;

const filas = [
  crearFila(auditoria('19', ESTADO.APROBADO_PLAN_MEJORAMIENTO, ['Luis Pérez']), JEFE),
  crearFila(auditoria('24', ESTADO.CREANDO_PLAN_MEJORAMIENTO, [], { dependencia_nombre: 'Facultad de Artes - ASAB' }), JEFE),
  crearFila(auditoria('31', ESTADO.FIN_PLAN_MEJORAMIENTO, ['Marta Ruiz']), JEFE),
];

describe('asignar-planes.utilidades (#978)', () => {
  it('rolesAsignacion son los roles con «Asignar Auditor(es)» en algún estado', () => {
    expect([...rolesAsignacion].sort()).toEqual([environment.ROL.JEFE, environment.ROL.AUDITOR_EXPERTO].sort());
  });

  it('crearFila marca el plan sin auditores, la clase del estado y si se puede asignar', () => {
    const [aprobado, enFormulacion, finalizado] = filas;
    expect(aprobado.sinAuditores).toBe(false);
    expect(enFormulacion.sinAuditores).toBe(true);
    expect(aprobado.claseEstado).toBe('estado-aprobado');
    expect(enFormulacion.puedeAsignar).toBe(true);
    // En FIN no está «Asignar Auditor(es)» para el Jefe (accionesPlanMejoramiento)
    expect(finalizado.puedeAsignar).toBe(false);
  });

  it('un rol sin la acción no puede asignar en ningún estado', () => {
    expect(crearFila(auditoria('1', ESTADO.CREANDO_PLAN_MEJORAMIENTO, []), environment.ROL.AUDITOR).puedeAsignar).toBe(false);
  });

  it('filtra por auditores del plan', () => {
    expect(filtrarFilas(filas, '', 'sin').map((f) => f.no_auditoria)).toEqual(['24']);
    expect(filtrarFilas(filas, '', 'con').map((f) => f.no_auditoria)).toEqual(['19', '31']);
    expect(filtrarFilas(filas, '', 'todos')).toHaveLength(3);
  });

  it('busca por número, dependencia o auditor, sin tildes ni mayúsculas', () => {
    expect(filtrarFilas(filas, 'asab', 'todos').map((f) => f.no_auditoria)).toEqual(['24']);
    expect(filtrarFilas(filas, 'PEREZ', 'todos').map((f) => f.no_auditoria)).toEqual(['19']);
    expect(filtrarFilas(filas, '31', 'todos').map((f) => f.no_auditoria)).toEqual(['31']);
    expect(filtrarFilas(filas, 'gomez', 'sin').map((f) => f.no_auditoria)).toEqual(['24']);
  });

  it('las cantidades de los chips siguen la búsqueda', () => {
    expect(opcionesFiltro(filas, '').map((o) => o.cantidad)).toEqual([3, 1, 2]);
    expect(opcionesFiltro(filas, 'ambiental').map((o) => o.cantidad)).toEqual([2, 0, 2]);
  });
});
