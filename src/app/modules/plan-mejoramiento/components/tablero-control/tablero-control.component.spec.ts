import { NO_ERRORS_SCHEMA } from "@angular/core";
import { TestBed } from "@angular/core/testing";
import { ReactiveFormsModule } from "@angular/forms";
import { MatDialog } from "@angular/material/dialog";
import { ActivatedRoute, Router, convertToParamMap } from "@angular/router";
import { BehaviorSubject, Subject, of, throwError } from "rxjs";
import { environment } from "src/environments/environment";
import { RolService } from "src/app/core/services/rol.service";
import { UserService } from "src/app/core/services/user.service";
import { AlertService } from "src/app/shared/services/alert.service";
import { ParametrosUtilsService } from "src/app/shared/services/parametros.service";
import { ExportacionTableroService } from "../../services/exportacion-tablero.service";
import { TableroPlanMejoramientoService } from "../../services/tablero-plan-mejoramiento.service";
import { TableroControlComponent } from "./tablero-control.component";

const { ROL } = environment;
const anio = String(new Date().getFullYear());
const resumen = {
  planes: { total: 1, por_estado: [], por_origen: [] },
  acciones: { total: 3, eficaces: 1, semaforo: [{ semaforo: "POR_VENCER", total: 2 }] },
  opciones: { fuentes: [], tipos: [], dependencias: [], auditores: [] },
};

describe("TableroControlComponent", () => {
  let component: TableroControlComponent;
  let rol: string | null;
  let url: BehaviorSubject<any>;
  const tablero = { getResumen: jest.fn(), getSeguimiento: jest.fn(), getAcciones: jest.fn() };
  // Navegar cambia la URL, y el tablero reacciona a ella: igual que en la aplicación
  const router = { navigate: jest.fn((_: unknown, extras: any) => url.next(convertToParamMap(extras.queryParams))) };
  const dialog = { open: jest.fn() };
  const alerta = { showAlert: jest.fn() };
  const exportacion = { exportar: jest.fn() };

  const crear = async (params: Record<string, string> = { "vigencia-id": "2" }) => {
    url = new BehaviorSubject(convertToParamMap(params));
    TestBed.configureTestingModule({
      declarations: [TableroControlComponent],
      imports: [ReactiveFormsModule],
      schemas: [NO_ERRORS_SCHEMA],
      providers: [
        { provide: ActivatedRoute, useValue: { queryParamMap: url } },
        { provide: Router, useValue: router },
        { provide: MatDialog, useValue: dialog },
        { provide: RolService, useValue: { cargarRoles: async () => undefined, getRolPrioritario: () => rol } },
        { provide: UserService, useValue: { getPersonaId: async () => 7 } },
        { provide: ParametrosUtilsService, useValue: { getVigencias: () => of([{ Id: 3, Nombre: "2999" }, { Id: 2, Nombre: anio }]) } },
        { provide: TableroPlanMejoramientoService, useValue: tablero },
        { provide: ExportacionTableroService, useValue: exportacion },
        { provide: AlertService, useValue: alerta },
      ],
    });
    component = TestBed.createComponent(TableroControlComponent).componentInstance;
    await component.ngOnInit();
  };

  beforeEach(() => {
    jest.clearAllMocks();
    rol = ROL.JEFE;
    tablero.getResumen.mockReturnValue(of(resumen));
    tablero.getSeguimiento.mockReturnValue(of({ avance: [], avance_por: "DEPENDENCIA" }));
    tablero.getAcciones.mockReturnValue(of({ items: [], total: 0 }));
  });

  it("sin vigencia en la URL usa la del año en curso y carga una sola vez", async () => {
    await crear({});
    expect(router.navigate).toHaveBeenCalledWith([], expect.objectContaining({ queryParams: { "vigencia-id": "2" }, replaceUrl: true }));
    expect(tablero.getResumen).toHaveBeenCalledTimes(1);
  });

  it("todos los bloques consultan con los mismos filtros", async () => {
    await crear({ "vigencia-id": "2", "fuente-id": "4" });
    const esperado = { "vigencia-id": "2", "fuente-id": "4" };
    expect(tablero.getResumen).toHaveBeenCalledWith({ rol: "general", ids: [] }, esperado);
    expect(tablero.getSeguimiento).toHaveBeenCalledWith({ rol: "general", ids: [] }, esperado);
    expect(tablero.getAcciones).toHaveBeenCalledWith({ rol: "general", ids: [] }, { ...esperado, semaforo: "VENCIDA,POR_VENCER" }, 5, 0);
  });

  it("ignora los filtros de la URL que la vista del rol no ofrece", async () => {
    rol = ROL.JEFE_DEPENDENCIA;
    await crear({ "vigencia-id": "2", "dependencia-id": "9", "auditor-id": "4" });
    expect(tablero.getResumen.mock.calls[0][1]).toEqual({ "vigencia-id": "2", "auditor-id": "4" });
  });

  it("sin rol válido no consulta", async () => {
    rol = null;
    await crear();
    expect(component.errorInicial).toContain("no tiene acceso");
    expect(tablero.getResumen).not.toHaveBeenCalled();
  });

  it("si un bloque falla, los demás se conservan y se puede reintentar solo ese", async () => {
    tablero.getSeguimiento.mockReturnValueOnce(throwError(() => new Error("500")));
    await crear();
    expect(component.seguimiento.error).toBe(true);
    expect(component.resumen.datos).toEqual(resumen);

    component.cargarSeguimiento();
    expect(component.seguimiento.error).toBe(false);
    expect(tablero.getResumen).toHaveBeenCalledTimes(1);
  });

  it("descarta la respuesta de unos filtros que ya cambiaron", async () => {
    const lenta = new Subject<any>();
    tablero.getResumen.mockReturnValueOnce(lenta);
    await crear();
    component.control("fuentes").setValue([4]);
    component.aplicarFiltros();
    lenta.next({ ...resumen, acciones: { ...resumen.acciones, total: 999 } });
    expect(component.resumen.datos?.acciones.total).toBe(3);
  });

  it("aplicar valida el rango de fechas; limpiar conserva la vigencia por defecto", async () => {
    await crear({ "vigencia-id": "3", "fuente-id": "4" });
    component.form.patchValue({ desde: new Date(2025, 5, 2), hasta: new Date(2025, 5, 1) });
    component.aplicarFiltros();
    expect(alerta.showAlert).toHaveBeenCalled();
    expect(router.navigate).not.toHaveBeenCalled();

    component.limpiarFiltros();
    expect(component.filtros).toMatchObject({ vigencia: 2, fuentes: [], desde: null });
  });

  it("el panel recibe los filtros del tablero más el segmento", async () => {
    await crear({ "vigencia-id": "2", "fuente-id": "4" });
    component.abrirSemaforo("POR_VENCER");
    expect(dialog.open.mock.calls[0][1].data).toMatchObject({
      lista: "acciones", params: { "vigencia-id": "2", "fuente-id": "4", semaforo: "POR_VENCER" },
    });
  });

  it("al imprimir marca el body y lo limpia al terminar", async () => {
    await crear();
    window.print = jest.fn();
    component.imprimir();
    expect(document.body.classList).toContain("imprimiendo-tablero");
    window.dispatchEvent(new Event("afterprint"));
    expect(document.body.classList).not.toContain("imprimiendo-tablero");
  });
});
