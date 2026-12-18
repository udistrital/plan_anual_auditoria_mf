import { FormBuilder, FormControl, FormGroup } from "@angular/forms";
import { of } from "rxjs";
import { environment } from "src/environments/environment";
import { EditarInformeComponent } from "./editar-informe.component";

describe("EditarInformeComponent - fecha final propuesta", () => {
  const crearComponente = (roles: string[]) => {
    const alertService = {
      showAlert: jest.fn(),
      showConfirmAlert: jest.fn().mockResolvedValue({ value: true }),
    };
    const planService = { put: jest.fn(() => of({})) };
    const component = new EditarInformeComponent(
      alertService as any,
      {} as any,
      {} as any,
      {} as any,
      {} as any,
      new FormBuilder(),
      {} as any,
      {} as any,
      planService as any,
      {} as any,
      { getRoles: jest.fn(() => roles) } as any,
      {} as any,
      {} as any,
      {} as any,
      { detectChanges: jest.fn() } as any,
    );
    component.estadoId = environment.AUDITORIA_ESTADO.EJECUCION.CREANDO_INFORME_FINAL;
    component.informeId = "informe-1";
    component.informeData = {
      auditoria_id: "auditoria-1",
      fecha_emision: "2025-03-01T05:00:00.000Z",
      muestra: "Muestra previa",
    };
    component.stepper = { next: jest.fn() } as any;
    component.formularioInformacionComponent = {
      form: new FormGroup({
        fecha_emision_final: new FormControl({ value: null, disabled: true }),
      }),
    } as any;
    component.formularioDependenciasComponent = [] as any;

    return { component, alertService, planService };
  };

  it("habilita la propuesta al auditor al editar el informe final", () => {
    const auditor = crearComponente([environment.ROL.AUDITOR]);
    (auditor.component as any).aplicarModoSoloLecturaPasosIniciales();
    expect(
      auditor.component.formularioInformacionComponent.form.get("fecha_emision_final")?.enabled,
    ).toBe(true);

    const jefe = crearComponente([environment.ROL.JEFE]);
    (jefe.component as any).aplicarModoSoloLecturaPasosIniciales();
    expect(
      jefe.component.formularioInformacionComponent.form.get("fecha_emision_final")?.disabled,
    ).toBe(true);
  });

  it("guarda la fecha propuesta como fecha_emision_final", async () => {
    const { component, planService } = crearComponente([environment.ROL.AUDITOR]);
    const fechaPropuesta = new Date("2026-03-20T05:00:00.000Z");
    const controlFechaFinal =
      component.formularioInformacionComponent.form.get("fecha_emision_final")!;
    controlFechaFinal.setValue(fechaPropuesta);
    controlFechaFinal.disable();

    component.guardarInformacion(component.formularioInformacionComponent.form.value);
    await new Promise((resolve) => setTimeout(resolve, 0));

    expect(planService.put).toHaveBeenCalledWith(
      "informe/informe-1",
      expect.objectContaining({
        fecha_emision_final: fechaPropuesta.toISOString(),
        fecha_emision: "2025-03-01T05:00:00.000Z",
        muestra: "Muestra previa",
      }),
    );
  });

  it("exige la fecha de emisión final al auditor antes de registrar el informe", async () => {
    const { component, alertService, planService } = crearComponente([environment.ROL.AUDITOR]);

    component.guardarInformacion({ fecha_emision_final: null });
    await new Promise((resolve) => setTimeout(resolve, 0));

    expect(alertService.showAlert).toHaveBeenCalledWith(
      "Fecha requerida",
      "Debe diligenciar la Fecha de Emisión Final para registrar el informe.",
    );
    expect(planService.put).not.toHaveBeenCalled();
  });

  it("rechaza una fecha final anterior a la fecha preliminar", async () => {
    const { component, alertService, planService } = crearComponente([environment.ROL.AUDITOR]);

    component.guardarInformacion({
      fecha_emision_final: new Date("2025-02-28T05:00:00.000Z"),
    });
    await new Promise((resolve) => setTimeout(resolve, 0));

    expect(alertService.showAlert).toHaveBeenCalledWith(
      "Fecha inválida",
      "La fecha de emisión final no puede ser anterior a la Fecha de Emisión Preliminar.",
    );
    expect(planService.put).not.toHaveBeenCalled();
  });

  it("carga la fecha guardada en el formulario al abrir el informe", () => {
    const { component } = crearComponente([environment.ROL.AUDITOR]);
    const fechaFinal = "2026-03-20T05:00:00.000Z";
    component.informeData = {
      ...component.informeData,
      fecha_emision_final: fechaFinal,
    };

    component.ngAfterViewInit();

    expect(
      component.formularioInformacionComponent.form.get("fecha_emision_final")?.value,
    ).toEqual(new Date(fechaFinal));
  });

  it("no permite al auditor cambiar la fecha cuando el informe está en revisión del Jefe OCI", async () => {
    const { component, planService } = crearComponente([environment.ROL.AUDITOR]);
    component.estadoId =
      environment.AUDITORIA_ESTADO.EJECUCION.REVISION_INFORME_FINAL_JEFE;

    component.guardarInformacion({
      fecha_emision_final: new Date("2026-03-20T05:00:00.000Z"),
    });
    await new Promise((resolve) => setTimeout(resolve, 0));

    expect(planService.put).toHaveBeenCalledWith(
      "informe/informe-1",
      expect.not.objectContaining({ fecha_emision_final: expect.anything() }),
    );
  });
});
