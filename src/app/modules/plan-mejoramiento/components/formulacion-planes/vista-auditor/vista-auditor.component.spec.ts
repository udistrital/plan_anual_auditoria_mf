import { NO_ERRORS_SCHEMA, TemplateRef } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { ReactiveFormsModule } from '@angular/forms';
import { MatDialog } from '@angular/material/dialog';
import { Router } from '@angular/router';
import { Subject, of } from 'rxjs';
import { environment } from 'src/environments/environment';
import { PlanAnualAuditoriaMid } from 'src/app/core/services/plan-anual-auditoria-mid.service';
import { UserService } from 'src/app/core/services/user.service';
import { AlertService } from 'src/app/shared/services/alert.service';
import { DescargaService } from 'src/app/shared/services/descarga.service';
import { ParametrosUtilsService } from 'src/app/shared/services/parametros.service';
import { ModalAsignacionAuditoresComponent } from './modal-asignacion-auditores/modal-asignacion-auditores.component';
import { VistaAuditorComponent } from './vista-auditor.component';
import { DocumentosAuditoriaPlanService } from "../../../services/documentos-auditoria-plan.service";

const ESTADO = environment.AUDITORIA_ESTADO.PLAN_MEJORAMIENTO;
const RUTA = 'plan-mejoramiento/formulacion/auditor/10';
const RUTA_RESUMEN = 'plan-mejoramiento/formulacion/auditor/resumen/10';

const fila = (no: string, estadoId: number, extra: object = {}) => ({
  auditoria_id: `a${no}`, no_auditoria: no, vigencia_nombre: '2025', titulo: `Auditoría ${no}`,
  tipo_evaluacion_nombre: 'Auditoría Interna', auditores_auditoria: ['Pepito Pérez'], auditores_plan: [],
  dependencia_nombre: 'Dependencia', plan_mejoramiento_id: `p${no}`, estado_plan_id: estadoId,
  estado_plan_nombre: '', total_hallazgos: 0, total_observaciones: 0,
  fecha_inicio: '2025-01-10', fecha_fin: '2025-01-30', fecha_aprobacion_informe: '2025-01-31T10:00:00',
  fecha_limite: null, fecha_estado: null,
  total_acciones: 0, acciones_aprobadas: 0, asignada: true, ...extra,
});

const auditorias = [
  fila('1', ESTADO.REVISION_PLAN_MEJORAMIENTO_AUDITOR, { fecha_estado: '2025-02-12T10:00:00', total_acciones: 4, acciones_aprobadas: 1 }),
  fila('2', ESTADO.RECHAZADO_PLAN_MEJORAMIENTO, { total_observaciones: 2, fecha_estado: '2025-02-10T10:00:00' }),
  fila('3', ESTADO.APROBADO_PLAN_MEJORAMIENTO, { asignada: false }),
];

/** Simula el MID: filtra por alcance y estado_ids como lo hace el endpoint real. */
const midGet = jest.fn((endpoint: string) => {
  const params = new URLSearchParams(endpoint.split('?')[1]);
  const visibles = auditorias.filter((a) => params.get('alcance') === 'todas' || a.asignada);
  if (endpoint.includes('/resumen/10?')) {
    return of({ Data: {
      total_auditorias: visibles.length, sin_formular: 0, en_formulacion: 0, en_revision: 1,
      con_observaciones: 1, aprobados: visibles.length - 2,
    } });
  }
  const estados = (params.get('estado_ids') ?? '').split(',').filter(Boolean).map(Number);
  const data = visibles.filter((a) => !estados.length || estados.includes(a.estado_plan_id));
  return of({ Data: data, MetaData: { Count: data.length } });
});

describe('VistaAuditorComponent', () => {
  let component: VistaAuditorComponent;
  const router = { navigate: jest.fn() };
  const dialog = { open: jest.fn(() => ({ afterClosed: () => of(true) })) };
  const documentos = { verDocumentosAuditoria: jest.fn() };

  async function crear(rol: string, get: jest.Mock = midGet): Promise<void> {
    await TestBed.configureTestingModule({
      declarations: [VistaAuditorComponent],
      imports: [ReactiveFormsModule],
      providers: [
        { provide: Router, useValue: router },
        { provide: MatDialog, useValue: dialog },
        { provide: PlanAnualAuditoriaMid, useValue: { get } },
        { provide: ParametrosUtilsService, useValue: {
          getVigencias: () => of([{ Id: 1, Nombre: '2025' }, { Id: 2, Nombre: '2024' }]),
          getTipoEvaluacionExternaId: () => of(environment.TIPO_EVALUACION.AUDITORIA_EXTERNA_ID),
        } },
        { provide: UserService, useValue: { getPersonaId: () => Promise.resolve(10) } },
        { provide: AlertService, useValue: { showAlert: jest.fn(), showErrorAlert: jest.fn() } },
        { provide: DescargaService, useValue: { descargarArchivoBuffer: jest.fn() } },
        { provide: DocumentosAuditoriaPlanService, useValue: documentos },
      ],
      schemas: [NO_ERRORS_SCHEMA],
    }).compileComponents();

    component = TestBed.createComponent(VistaAuditorComponent).componentInstance;
    component.rol = rol;
    await component.ngOnInit();
  }

  const llamadas = () => midGet.mock.calls.map(([e]) => e);

  beforeEach(() => jest.clearAllMocks());
  afterEach(() => component?.ngOnDestroy());

  describe('como JEFE_CONTROL_INTERNO', () => {
    beforeEach(() => crear(environment.ROL.JEFE));

    it('consulta resumen y tabla con todas las auditorías de la vigencia', () => {
      expect(llamadas()).toContain(`${RUTA_RESUMEN}?vigencia_id=1&tipo_evaluacion_id=${environment.TIPO_EVALUACION.AUDITORIA_INTERNA_ID}&alcance=todas`);
      expect(llamadas().some((e) => e.startsWith(`${RUTA}?`) && e.includes('limit=10&offset=0') && e.includes('alcance=todas'))).toBe(true);
      expect(component.dataSource.data.map((f) => f.auditoria_id)).toEqual(['a1', 'a2', 'a3']);
      expect(component.resumen?.total_auditorias).toBe(3);
    });

    it('al cambiar la vigencia recarga indicadores y tabla desde la primera página', () => {
      component.pageIndex = 2;
      midGet.mockClear();
      component.filtrosForm.patchValue({ vigencia: 2 });
      component.recargar();

      expect(component.pageIndex).toBe(0);
      expect(llamadas()).toEqual([
        expect.stringContaining(`${RUTA_RESUMEN}?vigencia_id=2`),
        expect.stringMatching(new RegExp(`^${RUTA}\\?vigencia_id=2.*offset=0`)),
      ]);
    });

    it('los chips de estado solo recargan la tabla', () => {
      midGet.mockClear();
      component.seleccionarGrupo('CON_OBSERVACIONES');

      expect(llamadas().some((e) => e.includes('/resumen/10?'))).toBe(false);
      expect(component.dataSource.data.map((f) => f.estado_plan_id)).toEqual([ESTADO.RECHAZADO_PLAN_MEJORAMIENTO]);
    });

    it('ofrece dictaminar el plan en revisión y marca el chip de rechazado', () => {
      const [enRevision, rechazado] = component.dataSource.data;

      expect(enRevision.acciones).toEqual(['Asignar Auditor(es)', 'Dictaminar causas y acciones', 'Ver Observaciones']);
      expect(rechazado.claseEstado).toBe('estado-rechazado');
      expect(rechazado.mostrarObservaciones).toBe(true);
    });

    it('mantiene Dictaminar causas y acciones en planes externos rechazados', () => {
      component.filtrosForm.patchValue(
        { tipoEvaluacion: environment.TIPO_EVALUACION.AUDITORIA_EXTERNA_ID },
        { emitEvent: false },
      );
      component.rol = environment.ROL.AUDITOR;

      const rechazado = (component as any).mapearFila(auditorias[1]);

      expect(rechazado.acciones[1]).toBe('Dictaminar causas y acciones');
      expect(rechazado.acciones).toContain('Ver Observaciones');
    });

    it('ubica Dictaminar causas y acciones en segunda posición en revisión externa', () => {
      component.filtrosForm.patchValue(
        { tipoEvaluacion: environment.TIPO_EVALUACION.AUDITORIA_EXTERNA_ID },
        { emitEvent: false },
      );
      component.rol = environment.ROL.AUDITOR;

      const enRevision = (component as any).mapearFila(auditorias[0]);

      expect(enRevision.acciones[1]).toBe('Dictaminar causas y acciones');
    });

    it('calcula la fecha y el plazo de cada fila', () => {
      const [enRevision, rechazado] = component.dataSource.data as any[];

      expect(enRevision.plazo.fecha).toBe('Rad: 31/01/2025');
      expect(enRevision.plazo.detalle).toMatch(/^Revisión: /);
      expect(rechazado.plazo.detalle).toMatch(/^Ajustes: /);
    });

    it('Dictaminar causas y acciones abre ver-plan', () => {
      const fila = component.dataSource.data[0];
      component.realizarAccion(fila as any, 'Dictaminar causas y acciones');

      expect(router.navigate).toHaveBeenCalledWith([`/plan-mejoramiento/ver-plan/${fila.auditoria_id}`]);
    });

    it('Asignar Auditor(es) reutiliza el modal de asignación y recarga al guardar', () => {
      const fila = component.dataSource.data[0];
      midGet.mockClear();
      component.realizarAccion(fila as any, 'Asignar Auditor(es)');

      expect(dialog.open).toHaveBeenCalledWith(ModalAsignacionAuditoresComponent, expect.objectContaining({
        data: {
          auditoria: expect.objectContaining({
            titulo: 'Auditoría 1',
            tipo_evaluacion_nombre: 'Auditoría Interna',
            planMejoramientoId: 'p1',
            auditores: [{ auditor_nombre: 'Pepito Pérez' }],
          }),
          usuarioId: 10,
          role: environment.ROL.JEFE,
        },
      }));
      expect(llamadas().some((e) => e.includes('/resumen/10?'))).toBe(true);
    });

    it('abre el flujo metodológico en un modal', () => {
      const plantilla = {} as TemplateRef<unknown>;
      component.abrirFlujo(plantilla);

      expect(dialog.open).toHaveBeenCalledWith(plantilla, expect.objectContaining({ ariaLabel: 'Flujo Metodológico de Evaluación y Dictamen OCI' }));
    });
  });

  describe('como AUDITOR_EXPERTO', () => {
    beforeEach(() => crear(environment.ROL.AUDITOR_EXPERTO));

    it('consulta todas las auditorías de la vigencia', () => {
      expect(llamadas().every((e) => e.includes('alcance=todas'))).toBe(true);
      expect(component.dataSource.data).toHaveLength(3);
    });
  });

  describe('como AUDITOR', () => {
    beforeEach(() => crear(environment.ROL.AUDITOR));

    it('dictamina el plan en revisión pero no asigna auditores', () => {
      expect(component.dataSource.data[0].acciones).toEqual(['Dictaminar causas y acciones', 'Ver Observaciones']);
      expect(component.dataSource.data.every((f) => !f.acciones.includes('Asignar Auditor(es)'))).toBe(true);
    });
  });

  describe('como AUDITOR_ASISTENTE', () => {
    beforeEach(() => crear(environment.ROL.AUDITOR_ASISTENTE));

    it('consulta solo sus auditorías asignadas', () => {
      expect(llamadas().every((e) => e.includes('alcance=asignadas'))).toBe(true);
      expect(component.dataSource.data.map((f) => f.auditoria_id)).toEqual(['a1', 'a2']);
    });

    it('solo puede ver el plan en revisión, sin dictaminarlo ni asignar auditores', () => {
      expect(component.dataSource.data[0].acciones).toEqual(['Ver Plan', 'Ver Observaciones']);
    });
  });

  it('descarta la respuesta de una consulta anterior si los filtros cambiaron', async () => {
    const respuestas = new Map<string, Subject<any>>();
    const getControlado = jest.fn((endpoint: string) => {
      const respuesta = new Subject<any>();
      respuestas.set(endpoint, respuesta);
      return respuesta;
    });
    await crear(environment.ROL.JEFE, getControlado);

    const primera = [...respuestas.keys()].find((e) => !e.includes('/resumen/10?'))!;
    component.seleccionarGrupo('APROBADOS');
    const segunda = [...respuestas.keys()].find((e) => e.includes('estado_ids'))!;

    respuestas.get(segunda)!.next({ Data: [auditorias[2]], MetaData: { Count: 1 } });
    respuestas.get(primera)!.next({ Data: auditorias, MetaData: { Count: 3 } });

    expect(component.dataSource.data.map((f) => f.auditoria_id)).toEqual(['a3']);
    expect(component.totalRegistros).toBe(1);
  });
});
