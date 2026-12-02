import { FormBuilder } from "@angular/forms";
import { ModalAprobacionInformeFinalComponent } from "./modal-aprobacion-informe-final.component";

describe("ModalAprobacionInformeFinalComponent", () => {
  const crearComponente = (
    fechaEmisionFinal: string | null = null,
    fechaEmisionPreliminar: string | null = "2025-03-01T05:00:00.000Z",
  ) => {
    const dialogRef = { close: jest.fn() };
    const component = new ModalAprobacionInformeFinalComponent(
      { fechaEmisionFinal, fechaEmisionPreliminar },
      dialogRef as any,
      new FormBuilder(),
    );
    component.ngOnInit();
    return { component, dialogRef };
  };

  it("no cierra ni permite aprobar cuando falta la fecha", () => {
    const { component, dialogRef } = crearComponente();

    component.confirmar();

    expect(component.formAprobacion.invalid).toBe(true);
    expect(component.formAprobacion.get("fecha_emision_final")?.touched).toBe(true);
    expect(dialogRef.close).not.toHaveBeenCalled();
  });

  it("mantiene la fecha existente y la devuelve al confirmar", () => {
    const fechaExistente = "2025-05-10T00:00:00.000Z";
    const { component, dialogRef } = crearComponente(fechaExistente);

    component.confirmar();

    expect(component.formAprobacion.valid).toBe(true);
    expect(dialogRef.close).toHaveBeenCalledWith({
      fecha_emision_final: new Date(2025, 4, 10).toISOString(),
    });
  });

  it("rechaza fechas inválidas o anteriores a la emisión preliminar", () => {
    const { component, dialogRef } = crearComponente();
    const control = component.formAprobacion.get("fecha_emision_final")!;

    control.setValue(new Date("fecha inválida"));
    component.confirmar();
    expect(dialogRef.close).not.toHaveBeenCalled();

    control.setValue(new Date("2025-02-28T05:00:00.000Z"));
    component.confirmar();
    expect(dialogRef.close).not.toHaveBeenCalled();
  });

  it("permite una fecha anterior a 2024 si coincide con la fecha preliminar", () => {
    const preliminar = new Date(2023, 11, 15);
    const { component, dialogRef } = crearComponente(null, "2023-12-15T05:00:00.000Z");
    const fechaFinal = component.formAprobacion.get("fecha_emision_final")!;

    expect(component.fechaMinima).toEqual(preliminar);
    fechaFinal.setValue(preliminar);
    component.confirmar();

    expect(component.formAprobacion.valid).toBe(true);
    expect(dialogRef.close).toHaveBeenCalledWith({
      fecha_emision_final: preliminar.toISOString(),
    });
  });

  it("no permite confirmar si no se recibió la fecha preliminar", () => {
    const { component, dialogRef } = crearComponente(
      "2025-05-10T05:00:00.000Z",
      null,
    );

    component.confirmar();

    expect(component.formAprobacion.invalid).toBe(true);
    expect(dialogRef.close).not.toHaveBeenCalled();
  });
});
