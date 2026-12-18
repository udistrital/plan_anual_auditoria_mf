import { NO_ERRORS_SCHEMA } from "@angular/core";
import { TestBed } from "@angular/core/testing";
import { ReactiveFormsModule } from "@angular/forms";
import { MatDialog } from "@angular/material/dialog";
import { ActivatedRoute, Router } from "@angular/router";
import { of, throwError } from "rxjs";
import { environment } from "src/environments/environment";
import { PlanAnualAuditoriaMid } from "src/app/core/services/plan-anual-auditoria-mid.service";
import { UserService } from "src/app/core/services/user.service";
import { AlertService } from "src/app/shared/services/alert.service";
import { DescargaService } from "src/app/shared/services/descarga.service";
import { ParametrosUtilsService } from "src/app/shared/services/parametros.service";
import { VistaAuditorAccionesComponent } from "./vista-auditor-acciones.component";

const accion = (id: string, grupo: string, asignado: boolean) => ({
  accion_id: id, plan_mejoramiento_id: "p1", auditoria_id: "a1", no_auditoria: "1",
  nombre_auditoria: "Sistemas", tipo_evaluacion_nombre: "Auditoría Interna", no_hallazgo: "1.1.1",
  descripcion_hallazgo: "Hallazgo", no_accion: `2025-${id}`, tipo_accion_nombre: "Correctiva",
  descripcion_accion: "Acción", dependencia_lider: "Oficina A", dependencias_apoyo: [],
  auditores_plan: [], fecha_inicio: null, fecha_fin: null, en_revision: grupo === "CARGUE_ABIERTO",
  total_soportes: 0, calificacion: null, fecha_calificacion: null, grupo, eficaz: false,
  en_riesgo: false, dias_para_vencer: null, auditor_plan_asignado: asignado,
});

const acciones = [
  accion("1", "PENDIENTE_HABILITAR", true),
  accion("2", "EN_REVISION", true),
  accion("3", "EN_REVISION", false),
];

let accionesRespuesta: any[] = acciones;

let estadoCargueRespuesta: any = { Data: { total: 23, habilitadas: 5 } };

const midGet = jest.fn((endpoint: string) => {
  if (endpoint === "gestion-accion/cargue-avances") return estadoCargueRespuesta instanceof Error ? throwError(() => estadoCargueRespuesta) : of(estadoCargueRespuesta);
  if (/\/resumen(\/\d+)?\?/.test(endpoint)) return of({ Data: null });
  return of({ Data: accionesRespuesta, MetaData: { Count: accionesRespuesta.length } });
});

const midPut = jest.fn((_endpoint: string, _cuerpo: unknown) => of({ Data: { total: 3, actualizadas: 2 } }));
const alertas = {
  showAlert: jest.fn(),
  showErrorAlert: jest.fn(),
  showSuccessAlert: jest.fn(),
  showConfirmAlert: jest.fn(() => Promise.resolve({ isConfirmed: true })),
};

const midPost = jest.fn((endpoint: string) => of({
  plan_mejoramiento_id: endpoint.split("/")[1],
  ya_numerado: false,
  acciones: [{ accionId: "4", no_accion: "2025-1-111-1" }, { accionId: "5", no_accion: "2025-1-111-2" }],
}));

describe("VistaAuditorAccionesComponent", () => {
  let component: VistaAuditorAccionesComponent;

  const crear = async (rol: string) => {
    component = TestBed.createComponent(VistaAuditorAccionesComponent).componentInstance;
    component.rol = rol;
    await component.ngOnInit();
  };

  const consultas = () => midGet.mock.calls.map(([e]) => e).filter((e) => e !== "gestion-accion/cargue-avances");

  beforeEach(async () => {
    midGet.mockClear();
    midPost.mockClear();
    midPut.mockClear();
    midPut.mockImplementation(() => of({ Data: { total: 3, actualizadas: 2 } }));
    Object.values(alertas).forEach((f) => f.mockClear());
    accionesRespuesta = acciones;
    estadoCargueRespuesta = { Data: { total: 23, habilitadas: 5 } };

    await TestBed.configureTestingModule({
      declarations: [VistaAuditorAccionesComponent],
      imports: [ReactiveFormsModule],
      providers: [
        { provide: Router, useValue: { navigate: jest.fn() } },
        { provide: ActivatedRoute, useValue: {} },
        { provide: MatDialog, useValue: { open: jest.fn() } },
        { provide: PlanAnualAuditoriaMid, useValue: { get: midGet, post: midPost, put: midPut } },
        { provide: ParametrosUtilsService, useValue: { getVigencias: () => of([{ Id: 1, Nombre: "2025" }]) } },
        { provide: UserService, useValue: { getPersonaId: () => Promise.resolve(10) } },
        { provide: AlertService, useValue: alertas },
        { provide: DescargaService, useValue: { descargarArchivoBuffer: jest.fn() } },
      ],
      schemas: [NO_ERRORS_SCHEMA],
    }).compileComponents();
  });

  afterEach(() => component.ngOnDestroy());

  it.each([environment.ROL.JEFE, environment.ROL.AUDITOR_EXPERTO])("%s consulta con alcance=todas", async (rol) => {
    await crear(rol);

    expect(consultas().every((e) => e.includes("alcance=todas"))).toBe(true);
    expect(consultas().every((e) => e.startsWith("gestion-accion/auditor/10") || e.startsWith("gestion-accion/auditor/resumen/10"))).toBe(true);
  });

  it.each([environment.ROL.AUDITOR, environment.ROL.AUDITOR_ASISTENTE])("%s consulta con alcance=asignadas", async (rol) => {
    await crear(rol);

    expect(consultas().every((e) => e.includes("alcance=asignadas"))).toBe(true);
  });

  it("solo ofrece habilitar y calificar en los planes donde es auditor", async () => {
    await crear(environment.ROL.AUDITOR);

    const etiquetas = component.dataSource.data.map((f) => f.boton.etiqueta);
    expect(etiquetas).toEqual(["Habilitar Cargue", "Calificar", "Ver Acción"]);
  });

  it("no pide numerar cuando todas las acciones tienen número", async () => {
    await crear(environment.ROL.AUDITOR);

    expect(midPost).not.toHaveBeenCalled();
  });

  it("numera una vez por plan las acciones sin número y actualiza las filas", async () => {
    accionesRespuesta = [
      ...acciones,
      { ...accion("4", "EN_REVISION", true), plan_mejoramiento_id: "p2", no_accion: "" },
      { ...accion("5", "EN_REVISION", true), plan_mejoramiento_id: "p2", no_accion: "" },
    ];
    await crear(environment.ROL.AUDITOR);

    expect(midPost.mock.calls.map(([e]) => e)).toEqual(["plan-mejoramiento/numeracion-acciones/p2"]);
    expect(component.dataSource.data.map((f) => f.no_accion)).toEqual([
      "2025-1", "2025-2", "2025-3", "2025-1-111-1", "2025-1-111-2",
    ]);

    component.aplicarFiltros();
    expect(midPost).toHaveBeenCalledTimes(1);
  });

  it("consulta el resumen con la acción antes del id de la persona (WSO2)", async () => {
    await crear(environment.ROL.AUDITOR);

    const endpoints = midGet.mock.calls.map(([e]) => e as string);
    expect(endpoints.some((e) => e.startsWith("gestion-accion/auditor/resumen/10?"))).toBe(true);
    expect(endpoints.every((e) => !e.includes("/10/resumen"))).toBe(true);
  });

  it("sin resumen las tarjetas quedan en cero", async () => {
    await crear(environment.ROL.AUDITOR);

    expect(component.resumen).toBeNull();
  });

  describe("bloqueo y habilitación masivos del cargue de todas las acciones (#980)", () => {
    const esperarAsync = () => new Promise((r) => setTimeout(r, 0));

    it.each([environment.ROL.JEFE, environment.ROL.AUDITOR_EXPERTO])("%s puede cambiar el cargue de todas las acciones", async (rol) => {
      await crear(rol);
      expect(component.puedeCambiarCargueMasivo).toBe(true);
    });

    it.each([environment.ROL.AUDITOR, environment.ROL.AUDITOR_ASISTENTE])("%s no puede y el método no llama al MID", async (rol) => {
      await crear(rol);
      expect(component.puedeCambiarCargueMasivo).toBe(false);

      component.cambiarCargueMasivo(false);
      await esperarAsync();

      expect(alertas.showConfirmAlert).not.toHaveBeenCalled();
      expect(midPut).not.toHaveBeenCalled();
    });

    it("bloquea todas con el rol y la persona, sin id de plan, avisa y recarga", async () => {
      await crear(environment.ROL.JEFE);
      const consultasAntes = midGet.mock.calls.length;

      component.cambiarCargueMasivo(false);
      await esperarAsync();

      expect(midPut).toHaveBeenCalledWith("gestion-accion/cargue-avances", {
        habilitar: false,
        usuario_id: 10,
        usuario_rol: environment.ROL.JEFE,
      });
      expect(alertas.showSuccessAlert).toHaveBeenCalledWith("Se ha bloqueado el cargue de 2 de 3 acción(es).");
      expect(midGet.mock.calls.length).toBeGreaterThan(consultasAntes);
    });

    it("habilita todas cuando el Auditor Experto lo pide", async () => {
      await crear(environment.ROL.AUDITOR_EXPERTO);

      component.cambiarCargueMasivo(true);
      await esperarAsync();

      expect(midPut).toHaveBeenCalledWith("gestion-accion/cargue-avances", expect.objectContaining({ habilitar: true }));
    });

    it("si cancela la confirmación no cambia nada", async () => {
      await crear(environment.ROL.JEFE);
      alertas.showConfirmAlert.mockResolvedValueOnce({ isConfirmed: false });

      component.cambiarCargueMasivo(false);
      await esperarAsync();

      expect(midPut).not.toHaveBeenCalled();
      expect(alertas.showSuccessAlert).not.toHaveBeenCalled();
    });

    it("muestra un error claro si el MID rechaza por rol (403)", async () => {
      await crear(environment.ROL.JEFE);
      midPut.mockImplementationOnce(() => throwError(() => ({ status: 403 })));

      component.cambiarCargueMasivo(false);
      await esperarAsync();

      expect(alertas.showErrorAlert).toHaveBeenCalledWith(expect.stringContaining("no tiene permiso"));
      expect(alertas.showSuccessAlert).not.toHaveBeenCalled();
    });
    describe("visibilidad de los botones según el estado global", () => {
      const botones = () => component.botonesCargue;

      it("mezcladas: muestra los dos", async () => {
        await crear(environment.ROL.JEFE);
        expect(midGet).toHaveBeenCalledWith("gestion-accion/cargue-avances");
        expect(botones()).toEqual({ bloquear: true, habilitar: true });
      });

      it("todas bloqueadas: solo «Habilitar»", async () => {
        estadoCargueRespuesta = { Data: { total: 23, habilitadas: 0 } };
        await crear(environment.ROL.AUDITOR_EXPERTO);
        expect(botones()).toEqual({ bloquear: false, habilitar: true });
      });

      it("todas habilitadas: solo «Bloquear»", async () => {
        estadoCargueRespuesta = { Data: { total: 23, habilitadas: 23 } };
        await crear(environment.ROL.JEFE);
        expect(botones()).toEqual({ bloquear: true, habilitar: false });
      });

      it("sin acciones: ninguno", async () => {
        estadoCargueRespuesta = { Data: { total: 0, habilitadas: 0 } };
        await crear(environment.ROL.JEFE);
        expect(botones()).toEqual({ bloquear: false, habilitar: false });
      });

      it("si la consulta falla muestra los dos", async () => {
        estadoCargueRespuesta = new Error("falló");
        await crear(environment.ROL.JEFE);
        expect(botones()).toEqual({ bloquear: true, habilitar: true });
      });

      it("el auditor no consulta el estado", async () => {
        await crear(environment.ROL.AUDITOR);
        expect(midGet).not.toHaveBeenCalledWith("gestion-accion/cargue-avances");
      });

      it("tras bloquear vuelve a consultarlo y cambia los botones", async () => {
        await crear(environment.ROL.JEFE);
        estadoCargueRespuesta = { Data: { total: 23, habilitadas: 0 } };

        component.cambiarCargueMasivo(false);
        await esperarAsync();

        expect(botones()).toEqual({ bloquear: false, habilitar: true });
      });
    });
  });
});
