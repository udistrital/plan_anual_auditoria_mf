import { TestBed } from "@angular/core/testing";
import { firstValueFrom, of } from "rxjs";
import { PlanAnualAuditoriaMid } from "src/app/core/services/plan-anual-auditoria-mid.service";
import { TableroPlanMejoramientoService } from "./tablero-plan-mejoramiento.service";

describe("TableroPlanMejoramientoService", () => {
  const get = jest.fn();
  let servicio: TableroPlanMejoramientoService;

  beforeEach(() => {
    get.mockReset();
    TestBed.configureTestingModule({ providers: [{ provide: PlanAnualAuditoriaMid, useValue: { get } }] });
    servicio = TestBed.inject(TableroPlanMejoramientoService);
  });

  it("arma la ruta con los ids al final y los filtros en la consulta", async () => {
    get.mockReturnValue(of({ Data: { ok: 1 } }));
    const datos = await firstValueFrom(servicio.getResumen({ rol: "auditado", ids: [7, 312] }, { "vigencia-id": "5" }));
    expect(datos).toEqual({ ok: 1 });
    expect(get).toHaveBeenCalledWith("tablero-plan-mejoramiento/auditado/resumen/7/312?vigencia-id=5");

    await firstValueFrom(servicio.getDetallePlan({ rol: "auditor", ids: [7] }, "p1"));
    expect(get).toHaveBeenLastCalledWith("tablero-plan-mejoramiento/auditor/detalle-plan/7/p1");
  });

  it("para exportar pide todas las páginas en orden", async () => {
    const registros = Array.from({ length: 230 }, (_, i) => i);
    get.mockImplementation((ruta: string) => {
      const offset = Number(new URLSearchParams(ruta.split("?")[1]).get("offset"));
      return of({ Data: { items: registros.slice(offset, offset + 100), total: 230 } });
    });
    const todas = await firstValueFrom(servicio.getTodas({ rol: "general", ids: [] }, "acciones", {}));
    expect(todas).toEqual(registros);
    expect(get).toHaveBeenCalledTimes(3);
  });

  it("no queda en bucle si una página llega vacía", async () => {
    get.mockReturnValue(of({ Data: { items: [], total: 10 } }));
    expect(await firstValueFrom(servicio.getTodas({ rol: "general", ids: [] }, "planes", {}))).toEqual([]);
    expect(get).toHaveBeenCalledTimes(1);
  });
});
