import { NO_ERRORS_SCHEMA } from "@angular/core";
import { TestBed } from "@angular/core/testing";
import { MAT_DIALOG_DATA, MatDialogRef } from "@angular/material/dialog";
import { Router } from "@angular/router";
import { of, throwError } from "rxjs";
import { environment } from "src/environments/environment";
import { ExportacionTableroService } from "../../../services/exportacion-tablero.service";
import { TableroPlanMejoramientoService } from "../../../services/tablero-plan-mejoramiento.service";
import { vistaTableroPorRol } from "../tablero-control.utilidades";
import { PanelTableroComponent } from "./panel-tablero.component";

describe("PanelTableroComponent", () => {
  let component: PanelTableroComponent;
  const tablero = { getAcciones: jest.fn(), getPlanes: jest.fn(), getDetallePlan: jest.fn() };
  const exportacion = { exportar: jest.fn() };
  const dialogRef = { close: jest.fn() };
  const router = { navigate: jest.fn() };
  const alcance = { rol: "general", ids: [] };
  const params = { "vigencia-id": "2", semaforo: "VENCIDA" };

  const crear = (datos: object) => {
    TestBed.configureTestingModule({
      declarations: [PanelTableroComponent],
      schemas: [NO_ERRORS_SCHEMA],
      providers: [
        {
          provide: MAT_DIALOG_DATA,
          useValue: { titulo: "Avance: año 60 %", vista: vistaTableroPorRol[environment.ROL.JEFE], alcance, params, nombreVigencia: "2025", ...datos },
        },
        { provide: MatDialogRef, useValue: dialogRef },
        { provide: Router, useValue: router },
        { provide: TableroPlanMejoramientoService, useValue: tablero },
        { provide: ExportacionTableroService, useValue: exportacion },
      ],
    });
    component = TestBed.createComponent(PanelTableroComponent).componentInstance;
    component.ngOnInit();
  };

  beforeEach(() => {
    jest.clearAllMocks();
    tablero.getAcciones.mockImplementation((_a, _p, limit: number, offset: number) =>
      of({ items: Array.from({ length: Math.min(limit, 12 - offset) }, (_, i) => ({ accion_id: String(offset + i) })), total: 12 }),
    );
    tablero.getDetallePlan.mockReturnValue(of({ plan_id: "p1", grupo: "APROBADO", auditores: [] }));
  });

  it("«Cargar más» agrega la página siguiente sin repetir", () => {
    crear({ lista: "acciones" });
    component.cargarMas();
    expect(tablero.getAcciones.mock.calls.map((c) => c[3])).toEqual([0, 10]);
    expect(new Set(component.acciones.map((a) => a.accion_id)).size).toBe(12);
  });

  it("vuelve del detalle a la lista sin pedirla otra vez", () => {
    crear({ lista: "acciones" });
    component.verDetalle("p1");
    expect(component.detalle?.plan_id).toBe("p1");
    component.volverALista();
    expect(component.planId).toBeNull();
    expect(component.mostrados).toBe(10);
    expect(tablero.getAcciones).toHaveBeenCalledTimes(1);
  });

  it("abre el detalle directamente y permite reintentar si falla", () => {
    tablero.getDetallePlan.mockReturnValueOnce(throwError(() => new Error("500")));
    crear({ planId: "p1" });
    expect(component.error).toBe(true);
    component.reintentar();
    expect(component.error).toBe(false);
    expect(component.pasoActual).toBe(3);
    expect(tablero.getAcciones).not.toHaveBeenCalled();
  });

  it("exporta con los mismos filtros y un nombre de archivo sin tildes ni símbolos", () => {
    crear({ lista: "acciones" });
    component.exportar();
    expect(exportacion.exportar).toHaveBeenCalledWith(alcance, "acciones", params, "Avance_ano_60__2025");
  });

  it("al navegar cierra el panel", () => {
    crear({ lista: "acciones" });
    component.ir(component.accesoPlan(component.datos.vista, { auditoria_id: "a", origen: "EXTERNA" }));
    expect(dialogRef.close).toHaveBeenCalled();
    expect(router.navigate).toHaveBeenCalledWith(["/plan-mejoramiento", "ver-plan", "a"], { state: { revisionExterna: true } });
  });
});
