import { RevisionPreinformeComponent } from "./revision-preinforme.component";
import { of } from "rxjs";

const base64 = (texto: string) =>
  btoa(String.fromCharCode(...new TextEncoder().encode(texto)));

describe("RevisionPreinformeComponent - recuperación de observaciones", () => {
  const crearComponente = (obtenerPorUUID: jest.Mock) => {
    const planService = { put: jest.fn(), post: jest.fn() };
    const alertService = {
      showErrorAlert: jest.fn(),
      showAlert: jest.fn(),
      showSuccessAlert: jest.fn(),
    };
    const component = new RevisionPreinformeComponent(
      planService as any,
      { obtenerPorUUID } as any,
      alertService as any,
    );
    return { component, planService, alertService };
  };

  it("bloquea el guardado si no se pudo recuperar el contenido desde Nuxeo", async () => {
    const { component, planService, alertService } = crearComponente(jest.fn());
    const observacion = { _id: "obs-1", observacion: "NuxeoEnlace:uuid-1" };
    (component as any).estadoRecuperacionObservaciones.set("obs-1", "error");
    component.textoInline.set("hallazgo-1", "<p>Texto editado</p>");

    await component.guardarObservacion(
      { hallazgo: { _id: "hallazgo-1" } } as any,
      observacion,
    );

    expect(planService.put).not.toHaveBeenCalled();
    expect(planService.post).not.toHaveBeenCalled();
    expect(alertService.showErrorAlert).toHaveBeenCalled();
  });

  it("no guarda una respuesta de dependencia sin un ID de dependencia", async () => {
    const { component, planService, alertService } = crearComponente(jest.fn());
    component.puedeEscribirObservacionAuditado = true;
    component.textoInline.set("hallazgo-1", "<p>Respuesta</p>");

    await component.guardarObservacion(
      { hallazgo: { _id: "hallazgo-1" } } as any,
      null,
    );

    expect(planService.post).not.toHaveBeenCalled();
    expect(planService.put).not.toHaveBeenCalled();
    expect(alertService.showErrorAlert).toHaveBeenCalledWith(
      expect.stringContaining("No se pudo identificar la dependencia"),
    );
  });

  it("repone la dependencia faltante al actualizar una respuesta existente", async () => {
    const { component, planService } = crearComponente(jest.fn());
    component.puedeEscribirObservacionAuditado = true;
    component.dependenciaIds = ["121" as any];
    component.textoInline.set("hallazgo-1", "<p>Respuesta revisada</p>");
    planService.put.mockReturnValue(of({}));

    await component.guardarObservacion(
      { hallazgo: { _id: "hallazgo-1" } } as any,
      { _id: "observacion-1", observacion: "NuxeoEnlace:uuid-1" },
    );

    expect(planService.put).toHaveBeenCalledWith("observacion/observacion-1", {
      observacion: "<p>Respuesta revisada</p>",
      dependencia_id: [121],
    });
  });

  it("permite reintentar y habilita la observación solo tras recuperar el HTML", async () => {
    const nuxeo = jest.fn().mockResolvedValue(base64("<p>Contenido recuperado</p>"));
    const { component, alertService } = crearComponente(nuxeo);
    const observacion = { _id: "obs-1", observacion: "NuxeoEnlace:uuid-1" };
    const item = { hallazgo: { _id: "hallazgo-1" } } as any;
    (component as any).estadoRecuperacionObservaciones.set("obs-1", "error");

    await component.reintentarObservacion(item, observacion);

    expect(nuxeo).toHaveBeenCalledWith("uuid-1");
    expect(component.textoInline.get("hallazgo-1")).toBe("<p>Contenido recuperado</p>");
    expect(component.estadoRecuperacionObservacion(observacion)).toBeNull();
    expect(alertService.showErrorAlert).not.toHaveBeenCalled();
  });

  it("expone el estado de reintento mientras se recupera el contenido", async () => {
    let completarRecuperacion!: (contenido: string) => void;
    const nuxeo = jest.fn().mockReturnValue(
      new Promise<string>((resolve) => {
        completarRecuperacion = resolve;
      }),
    );
    const { component } = crearComponente(nuxeo);
    const observacion = { _id: "obs-1", observacion: "NuxeoEnlace:uuid-1" };
    const item = { hallazgo: { _id: "hallazgo-1" } } as any;

    const recuperacion = component.reintentarObservacion(item, observacion);
    expect(component.estadoRecuperacionObservacion(observacion)).toBe("reintentando");

    completarRecuperacion(base64("<p>Recuperada</p>"));
    await recuperacion;

    expect(component.estadoRecuperacionObservacion(observacion)).toBeNull();
  });
});
