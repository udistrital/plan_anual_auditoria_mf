import { environment } from "src/environments/environment";
import { planeacionAuditoriaEspecialIniciada } from "./tabla-auditorias-especiales.utilidades";

describe("planeacionAuditoriaEspecialIniciada", () => {
  it("returns false while all concrete audits remain in programming", () => {
    expect(
      planeacionAuditoriaEspecialIniciada([
        { estado_id: environment.AUDITORIA_ESTADO.PROGRAMACION.BORRADOR_ID },
        { estado_id: environment.AUDITORIA_ESTADO.PROGRAMACION.AUDITOR_ASIGNADO },
      ]),
    ).toBe(false);
  });

  it("returns true when any concrete audit has started planning", () => {
    expect(
      planeacionAuditoriaEspecialIniciada([
        { estado_id: environment.AUDITORIA_ESTADO.PROGRAMACION.AUDITOR_ASIGNADO },
        { estado_id: environment.AUDITORIA_ESTADO.PLANEACION.CREANDO_PROGRAMA },
      ]),
    ).toBe(true);
  });

  it("treats a concrete audit without a valid state as restricted", () => {
    expect(planeacionAuditoriaEspecialIniciada([{}])).toBe(true);
  });
});
