import { NO_ERRORS_SCHEMA, TemplateRef } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { ReactiveFormsModule } from '@angular/forms';
import { MatDialog } from '@angular/material/dialog';
import { Router } from '@angular/router';
import { of } from 'rxjs';
import { environment } from 'src/environments/environment';
import { PlanAnualAuditoriaMid } from 'src/app/core/services/plan-anual-auditoria-mid.service';
import { UserService } from 'src/app/core/services/user.service';
import { AlertService } from 'src/app/shared/services/alert.service';
import { DescargaService } from 'src/app/shared/services/descarga.service';
import { ParametrosUtilsService } from 'src/app/shared/services/parametros.service';
import { VistaAuditadoComponent } from './vista-auditado.component';
import { DocumentosAuditoriaPlanService } from "../../../services/documentos-auditoria-plan.service";

const ESTADO = environment.AUDITORIA_ESTADO.PLAN_MEJORAMIENTO;

const fila = (no: string, estadoId: number, extra: object = {}) => ({
  auditoria_id: `a${no}`, no_auditoria: no, vigencia_nombre: '2025', titulo: `Auditoría ${no}`,
  tipo_evaluacion_nombre: 'Auditoría Interna', auditores_auditoria: [], auditores_plan: [],
  dependencia_nombre: 'Dependencia', plan_mejoramiento_id: null, estado_plan_id: estadoId,
  estado_plan_nombre: '', total_hallazgos: 0, total_observaciones: 0, ...extra,
});

const auditorias = [
  fila('1', ESTADO.SIN_PLAN_MEJORAMIENTO),
  fila('2', ESTADO.CREANDO_PLAN_MEJORAMIENTO, { plan_mejoramiento_id: 'p2' }),
  fila('3', ESTADO.RECHAZADO_PLAN_MEJORAMIENTO, { plan_mejoramiento_id: 'p3', total_observaciones: 2 }),
  // #987: auditoría de otra dependencia que la persona ve solo por un hallazgo remitido
  fila('4', ESTADO.CREANDO_PLAN_MEJORAMIENTO, { plan_mejoramiento_id: 'p4', solo_remitidos: true, hallazgos_remitidos: 1 }),
];

// Resumen del auditado: `.../resumen/{persona}/{cargo}?...`; del ejecutor: `.../resumen/{id}?...`.
const esResumen = (endpoint: string) => /\/resumen(\/\d+){1,2}\?/.test(endpoint);

/** Simula el MID: filtra por estado_ids como lo hace el endpoint real. */
const midGet = jest.fn((endpoint: string) => {
  if (esResumen(endpoint)) {
    return of({ Data: { auditorias_finalizadas: 3, sin_formular: 1, en_formulacion: 2, en_revision: 0, aprobados: 0, solo_remitidos: 1 } });
  }
  const params = new URLSearchParams(endpoint.split('?')[1]);
  const estados = (params.get('estado_ids') ?? '').split(',').filter(Boolean).map(Number);
  const data = auditorias.filter((a) => (!estados.length || estados.includes(a.estado_plan_id))
    && (params.get('solo_remitidos') !== 'true' || (a as any).solo_remitidos));
  return of({ Data: data, MetaData: { Count: data.length } });
});

describe('VistaAuditadoComponent', () => {
  let component: VistaAuditadoComponent;
  const router = { navigate: jest.fn() };
  const dialog = { open: jest.fn() };
  const documentos = { verDocumentosAuditoria: jest.fn() };

  async function crear(rol: string): Promise<void> {
    await TestBed.configureTestingModule({
      declarations: [VistaAuditadoComponent],
      imports: [ReactiveFormsModule],
      providers: [
        { provide: Router, useValue: router },
        { provide: MatDialog, useValue: dialog },
        { provide: PlanAnualAuditoriaMid, useValue: { get: midGet } },
        { provide: ParametrosUtilsService, useValue: {
          getVigencias: () => of([{ Id: 1, Nombre: '2025' }]),
          getTipoEvaluacionExternaId: () => of(environment.TIPO_EVALUACION.AUDITORIA_EXTERNA_ID),
        } },
        { provide: UserService, useValue: { getPersonaId: () => Promise.resolve(10) } },
        { provide: AlertService, useValue: { showAlert: jest.fn(), showErrorAlert: jest.fn() } },
        { provide: DescargaService, useValue: { descargarArchivoBuffer: jest.fn() } },
        { provide: DocumentosAuditoriaPlanService, useValue: documentos },
      ],
      schemas: [NO_ERRORS_SCHEMA],
    }).compileComponents();

    component = TestBed.createComponent(VistaAuditadoComponent).componentInstance;
    component.rol = rol;
    await component.ngOnInit();
  }

  const endpoints = () => midGet.mock.calls.map(([e]) => e);

  beforeEach(() => jest.clearAllMocks());
  afterEach(() => component?.ngOnDestroy());

  describe('como JEFE_DEPENDENCIA', () => {
    beforeEach(() => crear(environment.ROL.JEFE_DEPENDENCIA));

  it('consulta los endpoints del auditado con persona, cargo y filtros', () => {
    expect(endpoints()).toContain(`plan-mejoramiento/formulacion/auditado/resumen/10/${environment.CARGO.JEFE_DEPENDENCIA_ID}?vigencia_id=1&tipo_evaluacion_id=${environment.TIPO_EVALUACION.AUDITORIA_INTERNA_ID}`);
    expect(endpoints().some((e) => e.startsWith(`plan-mejoramiento/formulacion/auditado/10/${environment.CARGO.JEFE_DEPENDENCIA_ID}?`) && e.includes('limit=10&offset=0'))).toBe(true);
  });

  it('muestra observaciones del auditor solo en planes rechazados con observaciones', () => {
    const porNumero = (no: string) => component.dataSource.data.find((f) => f.no_auditoria === no);
    expect(porNumero('3')?.mostrarObservaciones).toBe(true);
    expect(porNumero('2')?.mostrarObservaciones).toBe(false);
  });

  it('preselecciona la vigencia más reciente y carga indicadores y tabla', () => {
    expect(component.filtrosForm.value.vigencia).toBe(1);
    expect(component.resumen).not.toBeNull();
    expect(component.dataSource.data.length).toBe(component.totalRegistros);
  });

  it('filtra la tabla con los chips de acceso rápido', () => {
    component.seleccionarGrupo('EN_FORMULACION');

    const estados = component.dataSource.data.map((f) => f.estado_plan_id);
    expect(estados.length).toBeGreaterThan(0);
    expect(estados.every((e) => [ESTADO.CREANDO_PLAN_MEJORAMIENTO, ESTADO.RECHAZADO_PLAN_MEJORAMIENTO].includes(e))).toBe(true);
  });

  it('el chip «Hallazgos remitidos» muestra su conteo y filtra en el MID con solo_remitidos=true (#987)', () => {
    expect(component.mostrarChipRemitidos).toBe(true);
    expect(component.totalSoloRemitidos).toBe(1);

    component.alternarRemitidos();

    expect(endpoints().some((e) => e.includes('solo_remitidos=true'))).toBe(true);
    expect(component.dataSource.data.map((f) => f.auditoria_id)).toEqual(['a4']);

    component.alternarRemitidos();
    expect(component.dataSource.data.length).toBe(auditorias.length);
  });

  it('limpiar filtros quita también el chip «Hallazgos remitidos»', () => {
    component.alternarRemitidos();
    component.limpiarFiltros();

    expect(component.soloRemitidos).toBe(false);
    expect(component.dataSource.data.length).toBe(auditorias.length);
  });

  it('limpiar filtros vuelve a todos los estados', () => {
    component.seleccionarGrupo('APROBADOS');
    component.limpiarFiltros();

    expect(component.filtrosForm.value.grupoEstado).toBe('TODOS');
    expect(component.dataSource.data.length).toBe(component.totalRegistros);
  });

  it('solo ofrece las acciones habilitadas para el auditado (sin Enviar a Revisión)', () => {
    const accionesDe = (estadoId: number) =>
      component.dataSource.data.find((f) => f.estado_plan_id === estadoId)?.acciones;

    expect(accionesDe(ESTADO.SIN_PLAN_MEJORAMIENTO)).toEqual(['Registrar Plan', 'Ver Documentos Auditoría']);
    expect(accionesDe(ESTADO.CREANDO_PLAN_MEJORAMIENTO)).toEqual(['Registrar Plan', 'Ver Documentos Auditoría']);
    expect(accionesDe(ESTADO.RECHAZADO_PLAN_MEJORAMIENTO)).toEqual(['Registrar Plan', 'Ver Documentos Auditoría', 'Ver Observaciones']);
  });

  it('solo ofrece editar el plan externo cuando está rechazado y no agrega edición individual', () => {
    component.filtrosForm.patchValue(
      { tipoEvaluacion: environment.TIPO_EVALUACION.AUDITORIA_EXTERNA_ID },
      { emitEvent: false },
    );
    const accionesDe = (estadoPlanId: number) =>
      (component as any).mapearFila(fila('4', estadoPlanId)).acciones as string[];

    expect(accionesDe(ESTADO.RECHAZADO_PLAN_MEJORAMIENTO)).toContain('Registrar Plan');
    expect(accionesDe(ESTADO.RECHAZADO_PLAN_MEJORAMIENTO)).not.toContain('Editar acciones rechazadas');
    expect(accionesDe(ESTADO.REVISION_PLAN_MEJORAMIENTO_AUDITOR)).not.toContain('Registrar Plan');
    expect(accionesDe(ESTADO.APROBADO_PLAN_MEJORAMIENTO)).not.toContain('Registrar Plan');
  });

  it('Registrar Plan navega a la ruta existente', () => {
    const fila = component.dataSource.data[0];
    component.realizarAccion(fila, 'Registrar Plan');

    expect(router.navigate).toHaveBeenCalledWith([`/plan-mejoramiento/registrar-plan/${fila.auditoria_id}`]);
  });

  it('Ver Documentos Auditoría abre el modal con la auditoría completa', () => {
    const fila = component.dataSource.data[0];
    const auditoria = { _id: fila.auditoria_id, consecutivo_OCI: 'OCI-1' };
    midGet.mockReturnValueOnce(of({ Data: auditoria }) as never);

    component.realizarAccion(fila, 'Ver Documentos Auditoría');

    expect(midGet).toHaveBeenCalledWith(`auditoria/${fila.auditoria_id}`);
    expect(documentos.verDocumentosAuditoria).toHaveBeenCalledWith(auditoria);
  });

  it('abre el flujo institucional en un modal', () => {
    const plantilla = {} as TemplateRef<unknown>;
    component.abrirFlujo(plantilla);

    expect(dialog.open).toHaveBeenCalledWith(plantilla, expect.objectContaining({ ariaLabel: 'Flujo Institucional del Plan de Mejoramiento' }));
  });
  });

  describe('como EJECUTOR', () => {
    beforeEach(() => crear(environment.ROL.EJECUTOR));

    // El MID expone la lista como `ejecutor/:usuarioId` y el resumen como
    // `ejecutor/resumen/:usuarioId` (usuarioId al final por restricción de WSO2),
    // que no sigue la convención `${rutaBase}/resumen`. Si el MF armara la ruta
    // del resumen como `ejecutor/{id}/resumen`, el MID respondería 404.
    it('consulta la tabla y el resumen del ejecutor con usuarioId al final', () => {
      const tipo = environment.TIPO_EVALUACION.AUDITORIA_INTERNA_ID;
      expect(endpoints()).toContain(`plan-mejoramiento/formulacion/ejecutor/resumen/10?vigencia_id=1&tipo_evaluacion_id=${tipo}`);
      expect(endpoints().some((e) => e.startsWith('plan-mejoramiento/formulacion/ejecutor/10?') && e.includes('limit=10&offset=0'))).toBe(true);
    });

    it('no muestra el chip «Hallazgos remitidos» (#987, decisión 11)', () => {
      expect(component.mostrarChipRemitidos).toBe(false);
      component.alternarRemitidos();
      expect(endpoints().every((e) => !e.includes('solo_remitidos'))).toBe(true);
    });

    it('no consulta la ruta del resumen con la convención ${rutaBase}/resumen', () => {
      expect(endpoints().every((e) => !e.startsWith('plan-mejoramiento/formulacion/ejecutor/10/resumen'))).toBe(true);
    });

    it('carga los indicadores desde la ruta del resumen, no desde la de la tabla', () => {
      // El resumen trae conteos (no un arreglo de filas): comprueba que el mock
      // reconoció la ruta `ejecutor/resumen/10` y no devolvió la lista.
      expect(component.resumen).toEqual(
        expect.objectContaining({ auditorias_finalizadas: 3, sin_formular: 1 }),
      );
      expect(Array.isArray(component.resumen as unknown)).toBe(false);
      expect(component.dataSource.data.length).toBe(component.totalRegistros);
      expect(component.dataSource.data.length).toBeGreaterThan(0);
    });
  });
});
