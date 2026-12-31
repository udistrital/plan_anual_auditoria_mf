import { environment } from "src/environments/environment";
import type { FilaAvance } from "src/app/shared/data/models/plan-mejoramiento/tablero-plan.models";
import {
  accesoEvidencias,
  accesoPlan,
  agruparOtras,
  alcanceDe,
  chipsFiltros,
  filtrosAParams,
  filtrosVacios,
  nombreAccion,
  paramsAFiltros,
  textoMes,
  textoPorcentaje,
  textoVencimiento,
  vistaTableroPorRol,
} from "./tablero-control.utilidades";

const { ROL, CARGO } = environment;

const fila = (id: string, total: number, cumplidas: number): FilaAvance => ({
  id, nombre: id, total, cumplidas, en_curso: total - cumplidas, vencidas: 0,
  avance_pct: Math.round((cumplidas / total) * 100),
});

describe("tablero-control.utilidades", () => {
  describe("alcance por rol", () => {
    it.each([
      [ROL.JEFE, "general", []],
      [ROL.SECRETARIO, "general", []],
      [ROL.AUDITOR, "auditor", [7]],
      [ROL.EJECUTOR, "ejecutor", [7]],
      [ROL.JEFE_DEPENDENCIA, "auditado", [7, CARGO.JEFE_DEPENDENCIA_ID]],
      [ROL.ASISTENTE_DEPENDENCIA, "auditado", [7, CARGO.ASISTENTE_DEPENDENCIA_ID]],
    ])("%s consulta la ruta %s", (rol, ruta, ids) => {
      expect(alcanceDe(rol, 7)).toEqual({ rol: ruta, ids });
    });
  });

  describe("filtros en la URL", () => {
    const leer = (params: Record<string, string>) => paramsAFiltros((clave) => params[clave] ?? null);

    it("ida y vuelta conserva todos los filtros", () => {
      const filtros = {
        vigencia: 5, fuentes: [1, 2], tipos: [3], dependencias: [9], incluirApoyo: true,
        estadosPlan: ["APROBADO" as const], estadosAccion: ["VENCIDA" as const], auditor: 4,
        desde: new Date(2025, 0, 31), hasta: new Date(2025, 1, 28),
      };
      expect(filtrosAParams(filtros)["vence-desde"]).toBe("2025-01-31");
      expect(leer(filtrosAParams(filtros))).toEqual(filtros);
    });

    it("no envía los filtros vacíos", () => {
      expect(filtrosAParams(filtrosVacios(5))).toEqual({ "vigencia-id": "5" });
    });

    it("descarta lo que no reconoce de un enlace editado a mano", () => {
      expect(
        leer({ "vigencia-id": "abc", "fuente-id": "1,x,-2", "estado-plan": "OTRO,toString", "vence-desde": "2025-02-31" }),
      ).toEqual({ ...filtrosVacios(), fuentes: [1] });
    });

    it("descarta la fecha final anterior a la inicial", () => {
      expect(leer({ "vence-desde": "2025-05-02", "vence-hasta": "2025-05-01" }).hasta).toBeNull();
    });
  });

  it("los chips nombran un solo valor y cuentan varios; quitar la dependencia quita el apoyo", () => {
    const opciones = { fuentes: [{ id: 1, nombre: "Contraloría" }], tipos: [], dependencias: [], auditores: [] };
    const chips = chipsFiltros({ ...filtrosVacios(5), fuentes: [1], dependencias: [8, 9], incluirApoyo: true }, opciones);
    expect(chips.map((c) => c.texto)).toEqual(["Fuente: Contraloría", "Dependencia: 2 seleccionadas", "Incluye apoyo"]);
    expect(chips[1].quitar).toEqual({ dependencias: [], incluirApoyo: false });
  });

  it("agrupa las filas sobrantes y recalcula su avance sobre el total", () => {
    const filas = [fila("a", 2, 0), fila("b", 4, 1), fila("c", 10, 5)];
    const { visibles, otras } = agruparOtras(filas, 1);
    expect(visibles.map((f) => f.id)).toEqual(["a"]);
    expect(otras).toMatchObject({ nombre: "Otras 2", total: 14, cumplidas: 6, avance_pct: 43 });
    expect(agruparOtras(filas, 2)).toEqual({ visibles: filas, otras: null });
  });

  it("textos de vencimiento, avance, mes y nombre de la acción", () => {
    expect(textoVencimiento({ semaforo: "VENCIDA", dias_para_vencer: -1 }).texto).toBe("Vencida hace 1 día");
    expect(textoVencimiento({ semaforo: "POR_VENCER", dias_para_vencer: 0 }).texto).toBe("Vence hoy");
    expect(textoVencimiento({ semaforo: "SIN_FECHA", dias_para_vencer: null }).texto).toBe("Sin fecha fin");
    expect(textoVencimiento({ semaforo: null, dias_para_vencer: -9 }).texto).toBe("Cumplida");
    expect(textoPorcentaje(null)).toBe("—");
    expect(textoPorcentaje(0)).toBe("0 %");
    expect(textoMes("2025-12")).toBe("Dic 25");
    expect(nombreAccion({ codigo_plan: "", no_accion: "" })).toBe("Acción sin número");
  });

  describe("accesos", () => {
    const accion = { accion_id: "x", grupo: "CARGUE_ABIERTO" as const, auditor_plan_asignado: false };

    it("el auditor solo revisa evidencias de los planes que tiene asignados", () => {
      const vista = vistaTableroPorRol[ROL.AUDITOR];
      expect(accesoEvidencias(vista, accion)).toBeNull();
      expect(accesoEvidencias(vista, { ...accion, auditor_plan_asignado: true })?.ruta).toEqual([
        "/plan-mejoramiento", "gestion-acciones", "revisar", "x",
      ]);
    });

    it("la dependencia registra avances solo con el cargue abierto", () => {
      const vista = vistaTableroPorRol[ROL.JEFE_DEPENDENCIA];
      expect(accesoEvidencias(vista, accion)?.texto).toBe("Registrar avances");
      expect(accesoEvidencias(vista, { ...accion, grupo: "EN_REVISION" })?.texto).toBe("Ver acción");
      expect(accesoEvidencias(vistaTableroPorRol[ROL.JEFE], accion)).toBeNull();
    });

    it("solo Control Interno abre los planes externos para dictaminar", () => {
      const externo = { auditoria_id: "a", origen: "EXTERNA" as const };
      expect(accesoPlan(vistaTableroPorRol[ROL.JEFE], externo).extras).toEqual({ state: { revisionExterna: true } });
      for (const rol of [ROL.SECRETARIO, ROL.JEFE_DEPENDENCIA, ROL.EJECUTOR]) {
        expect(accesoPlan(vistaTableroPorRol[rol], externo).extras).toBeUndefined();
      }
    });
  });
});
