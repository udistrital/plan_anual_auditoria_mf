import { NO_ERRORS_SCHEMA } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { ReactiveFormsModule } from '@angular/forms';
import { MatDialog } from '@angular/material/dialog';
import { ActivatedRoute, Router } from '@angular/router';
import { of, throwError } from 'rxjs';
import { environment } from 'src/environments/environment';
import { PlanAnualAuditoriaMid } from 'src/app/core/services/plan-anual-auditoria-mid.service';
import { RolService } from 'src/app/core/services/rol.service';
import { UserService } from 'src/app/core/services/user.service';
import { AlertService } from 'src/app/shared/services/alert.service';
import { ParametrosUtilsService } from 'src/app/shared/services/parametros.service';
import { ModalAsignacionAuditoresComponent } from '../formulacion-planes/vista-auditor/modal-asignacion-auditores/modal-asignacion-auditores.component';
import { AsignarPlanesComponent } from './asignar-planes.component';

const ESTADO = environment.AUDITORIA_ESTADO.PLAN_MEJORAMIENTO;

const auditoria = (no: string, auditoresPlan: string[]) => ({
  auditoria_id: `a${no}`, no_auditoria: no, vigencia_nombre: '2026', titulo: `Auditoría ${no}`,
  tipo_evaluacion_nombre: 'Auditoría Interna', auditores_auditoria: ['Ana Gómez'], auditores_plan: auditoresPlan,
  dependencia_nombre: 'Dependencia', plan_mejoramiento_id: `p${no}`, estado_plan_id: ESTADO.CREANDO_PLAN_MEJORAMIENTO,
  estado_plan_nombre: 'Creando Plan', total_hallazgos: 0, total_observaciones: 0, fecha_inicio: '2026-04-01', fecha_fin: '2026-04-30',
  fecha_aprobacion_informe: null, fecha_limite: null, fecha_estado: null, total_acciones: 0, acciones_aprobadas: 0, asignada: true,
});

describe('AsignarPlanesComponent (#978)', () => {
  let component: AsignarPlanesComponent;
  let rolesUsuario: string[];
  let midGet: jest.Mock;
  const router = { navigate: jest.fn().mockResolvedValue(true) };
  const dialog = { open: jest.fn(() => ({ afterClosed: () => of(true) })) };
  const alertas = { showErrorAlert: jest.fn() };

  async function crear(roles: string[], get?: jest.Mock): Promise<void> {
    rolesUsuario = roles;
    midGet = get ?? jest.fn(() => of({ Data: [auditoria('19', ['Luis Pérez']), auditoria('24', [])] }));
    await TestBed.configureTestingModule({
      declarations: [AsignarPlanesComponent],
      imports: [ReactiveFormsModule],
      providers: [
        { provide: Router, useValue: router },
        { provide: ActivatedRoute, useValue: {} },
        { provide: MatDialog, useValue: dialog },
        { provide: RolService, useValue: {
          cargarRoles: jest.fn().mockResolvedValue(undefined),
          getRolPrioritario: (prioridad: string[]) => prioridad.find((r) => rolesUsuario.includes(r)) ?? null,
        } },
        { provide: UserService, useValue: { getPersonaId: () => Promise.resolve(10) } },
        { provide: PlanAnualAuditoriaMid, useValue: { get: (url: string) => midGet(url) } },
        { provide: ParametrosUtilsService, useValue: { getVigencias: () => of([{ Id: 7, Nombre: '2026' }, { Id: 6, Nombre: '2025' }]) } },
        { provide: AlertService, useValue: alertas },
      ],
      schemas: [NO_ERRORS_SCHEMA],
    }).compileComponents();
    component = TestBed.createComponent(AsignarPlanesComponent).componentInstance;
    await component.ngOnInit();
  }

  beforeEach(() => jest.clearAllMocks());
  afterEach(() => { component?.ngOnDestroy(); TestBed.resetTestingModule(); });

  it.each([environment.ROL.JEFE, environment.ROL.AUDITOR_EXPERTO])('%s carga todas las auditorías de la vigencia más reciente en una consulta', async (rol) => {
    await crear([rol]);

    expect(component.habilitado).toBe(true);
    expect(router.navigate).not.toHaveBeenCalled();
    expect(midGet).toHaveBeenCalledTimes(1);
    const url = midGet.mock.calls[0][0] as string;
    expect(url.startsWith('plan-mejoramiento/formulacion/auditor/10?')).toBe(true);
    expect(url).toContain('vigencia_id=7');
    expect(url).toContain('limit=0');
    expect(url).toContain('alcance=todas');
    expect(component.dataSource.data.map((f) => f.no_auditoria)).toEqual(['19', '24']);
  });

  it.each([
    environment.ROL.AUDITOR,
    environment.ROL.AUDITOR_ASISTENTE,
    environment.ROL.JEFE_DEPENDENCIA,
    environment.ROL.EJECUTOR,
  ])('redirige a Formulación de Planes a %s, que no asigna auditores', async (rol) => {
    await crear([rol]);

    expect(router.navigate).toHaveBeenCalledWith(['../formulacion-planes'], expect.objectContaining({ replaceUrl: true }));
    expect(component.habilitado).toBe(false);
    expect(midGet).not.toHaveBeenCalled();
  });

  it('el filtro «Auditores del plan» y la búsqueda se aplican sin volver a consultar', async () => {
    await crear([environment.ROL.JEFE]);

    component.seleccionarFiltro('sin');
    expect(component.dataSource.data.map((f) => f.no_auditoria)).toEqual(['24']);
    expect(component.opciones.map((o) => o.cantidad)).toEqual([2, 1, 1]);

    component.seleccionarFiltro('todos');
    component.filtrosForm.patchValue({ busqueda: 'perez' }, { emitEvent: false });
    component.aplicarFiltros();
    expect(component.dataSource.data.map((f) => f.no_auditoria)).toEqual(['19']);

    component.limpiarFiltros();
    expect(component.dataSource.data).toHaveLength(2);
    expect(midGet).toHaveBeenCalledTimes(1);
  });

  it('«Asignar» abre el modal con los datos del plan y recarga al guardar', async () => {
    await crear([environment.ROL.JEFE]);
    const fila = component.dataSource.data[1];

    component.asignar(fila);

    expect(dialog.open).toHaveBeenCalledWith(ModalAsignacionAuditoresComponent, expect.objectContaining({
      data: expect.objectContaining({
        usuarioId: 10,
        role: environment.ROL.JEFE,
        auditoria: expect.objectContaining({ _id: 'a24', planMejoramientoId: 'p24', auditores: [{ auditor_nombre: 'Ana Gómez' }] }),
      }),
    }));
    expect(midGet).toHaveBeenCalledTimes(2);
  });

  it('si la consulta falla deja la tabla vacía y avisa', async () => {
    await crear([environment.ROL.JEFE], jest.fn(() => throwError(() => new Error('caído'))));

    expect(component.dataSource.data).toEqual([]);
    expect(component.cargando).toBe(false);
    expect(alertas.showErrorAlert).toHaveBeenCalled();
  });
});
