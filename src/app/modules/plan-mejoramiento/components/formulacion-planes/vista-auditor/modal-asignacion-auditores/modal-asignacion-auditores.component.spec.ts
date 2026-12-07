import { of } from 'rxjs';
import { ModalAsignacionAuditoresComponent } from './modal-asignacion-auditores.component';
import type { AuditorDeAuditoria } from 'src/app/shared/services/auditores-plan-mejoramiento.service';

const PLAN = 'plan-1';

/** Usuarios con rol vigente en rol/periods: Ana (5) y Luis (6) son auditores; Marta (7) ya no. */
const ROLES = [
  { id_tercero: 5, nombre: 'Ana Pérez', rol_usuario: 'AUDITOR', finalizado: false },
  { id_tercero: 6, nombre: 'Luis Gómez', rol_usuario: 'AUDITOR EXPERTO', finalizado: false },
  { id_tercero: 7, nombre: 'Marta Ruiz', rol_usuario: 'AUDITOR', finalizado: true },
  { id_tercero: 9, nombre: 'Otro Auditor', rol_usuario: 'AUDITOR', finalizado: false },
];

const DE_AUDITORIA: AuditorDeAuditoria[] = [
  { auditor_id: 5, auditor_nombre: 'Ana Pérez', auditor_lider: true },
  { auditor_id: 6, auditor_nombre: 'Luis Gómez', auditor_lider: false },
];

function crear(opciones: { delPlan?: any[] | null; deAuditoria?: AuditorDeAuditoria[]; planId?: string | null } = {}) {
  const planId = opciones.planId === undefined ? PLAN : opciones.planId;
  const data = {
    auditoria: { _id: 'aud-1', titulo: 'Auditoría X', auditores: [], planMejoramientoId: planId },
    usuarioId: 99,
    role: 'JEFE',
  };
  const dialogRef = { close: jest.fn() };
  const planAuditoriaService = {
    post: jest.fn((_e: string, body: any) => of({ Data: { _id: `reg-${body.auditor_id}` } })),
    delete: jest.fn(() => of({})),
  };
  const planAuditoriaMid = {
    get: jest.fn(() => of(opciones.delPlan === null ? null : { Data: opciones.delPlan ?? [] })),
  };
  const alertService = {
    showAlert: jest.fn(),
    showSuccessAlert: jest.fn(),
    showErrorAlert: jest.fn(),
    showConfirmAlert: jest.fn(() => Promise.resolve({ value: true })),
  };
  const autenticacionMid = { get: jest.fn(() => of({ Data: ROLES })) };
  const notificaciones = { notificar: jest.fn(() => Promise.resolve()) };
  const auditoresPlanService = {
    auditoresDeLaAuditoria: jest.fn(() => Promise.resolve(opciones.deAuditoria ?? DE_AUDITORIA)),
  };

  const componente = new ModalAsignacionAuditoresComponent(
    data as any,
    dialogRef as any,
    planAuditoriaService as any,
    planAuditoriaMid as any,
    alertService as any,
    autenticacionMid as any,
    notificaciones as any,
    auditoresPlanService as any,
  );
  return { componente, planAuditoriaService, alertService, dialogRef, notificaciones };
}

/** Carga los datos del modal y espera a que se resuelva la consulta de la auditoría (promesa). */
async function cargar(componente: ModalAsignacionAuditoresComponent): Promise<void> {
  (componente as any).cargarDatosEnParalelo();
  await new Promise((r) => setTimeout(r, 0));
}

describe('ModalAsignacionAuditoresComponent — herencia de auditores (#978)', () => {
  it('con el plan sin auditores propone por defecto los de la auditoría', async () => {
    const { componente } = crear();
    await cargar(componente);

    expect(componente.auditoresPlan).toEqual([
      { id: '5', nombre: 'Ana Pérez' },
      { id: '6', nombre: 'Luis Gómez' },
    ]);
    expect(componente.precargadosDesdeAuditoria).toBe(true);
    // Los propuestos no se repiten en el selector; la reasignación sigue con el resto
    expect(componente.auditoresDisponibles.map((a) => a.id)).toEqual(['9']);
    expect(componente.cargando).toBe(false);
  });

  it('no propone a quien ya no tiene rol de auditor vigente y lo informa', async () => {
    const { componente } = crear({
      deAuditoria: [...DE_AUDITORIA, { auditor_id: 7, auditor_nombre: 'Marta Ruiz', auditor_lider: false }],
    });
    await cargar(componente);

    expect(componente.auditoresPlan.map((a) => a.id)).toEqual(['5', '6']);
    expect(componente.omitidosEnPrecarga).toEqual(['Marta Ruiz']);
  });

  it('si el plan ya tiene auditores los respeta y no propone los de la auditoría', async () => {
    const { componente } = crear({ delPlan: [{ _id: 'r1', auditor_id: 9, auditor_nombre: 'Otro Auditor' }] });
    await cargar(componente);

    expect(componente.auditoresPlan).toEqual([{ id: '9', nombre: 'Otro Auditor' }]);
    expect(componente.precargadosDesdeAuditoria).toBe(false);
    expect(componente.omitidosEnPrecarga).toEqual([]);
  });

  it('si no se pudo consultar el plan no propone nada (evita duplicar)', async () => {
    const { componente } = crear({ delPlan: null });
    await cargar(componente);

    expect(componente.auditoresPlan).toEqual([]);
    expect(componente.precargadosDesdeAuditoria).toBe(false);
  });

  it('al guardar asigna los propuestos conservando el líder y sin avisarles como nuevos', async () => {
    const { componente, planAuditoriaService, notificaciones, dialogRef } = crear();
    await cargar(componente);

    componente.guardarYCerrar();
    await new Promise((r) => setTimeout(r, 0));

    expect(planAuditoriaService.post).toHaveBeenCalledTimes(2);
    expect(planAuditoriaService.post).toHaveBeenCalledWith('plan-mejoramiento-auditor', {
      plan_mejoramiento_id: PLAN,
      auditor_id: 5,
      asignado: true,
      asignado_por_id: 99,
      auditor_lider: true,
      activo: true,
    });
    expect(planAuditoriaService.post).toHaveBeenCalledWith('plan-mejoramiento-auditor', expect.objectContaining({ auditor_id: 6, auditor_lider: false }));
    // NOT-002 excluye a los que ya estaban en la auditoría
    expect(notificaciones.notificar).toHaveBeenCalledWith(expect.objectContaining({ excluirAuditoresDeLaAuditoria: true }));
    expect(dialogRef.close).toHaveBeenCalledWith(true);
  });

  it('permite reasignar: quitar un propuesto y agregar otro antes de guardar', async () => {
    const { componente, planAuditoriaService } = crear();
    await cargar(componente);

    componente.eliminarAuditorPlan(1);
    componente.auditorSeleccionado.setValue({ id: '9', nombre: 'Otro Auditor' });
    componente.agregarAuditorPlan();
    componente.guardarYCerrar();
    await new Promise((r) => setTimeout(r, 0));

    const ids = planAuditoriaService.post.mock.calls.map((c: any[]) => c[1].auditor_id);
    expect(ids).toEqual([5, 9]);
    expect(planAuditoriaService.delete).not.toHaveBeenCalled();
  });
});
