import { FormBuilder } from "@angular/forms";
import { ComponentFixture, TestBed } from "@angular/core/testing";
import { MAT_DIALOG_DATA, MatDialogRef } from "@angular/material/dialog";
import { of } from "rxjs";
import { OikosService } from "src/app/core/services/oikos.service";
import { ParametrosService } from "src/app/core/services/parametros.service";
import { PlanAnualAuditoriaService } from "src/app/core/services/plan-anual-auditoria.service";
import { AlertService } from "src/app/shared/services/alert.service";
import { AddAuditoriaModalComponent } from "./add-auditoria-modal.component";

describe("AddAuditoriaModalComponent", () => {
  let component: AddAuditoriaModalComponent;
  let fixture: ComponentFixture<AddAuditoriaModalComponent>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      declarations: [AddAuditoriaModalComponent],
      providers: [
        { provide: AlertService, useValue: { showErrorAlert: jest.fn() } },
        { provide: FormBuilder, useValue: new FormBuilder() },
        { provide: ParametrosService, useValue: { get: jest.fn(() => of({ Data: [] })) } },
        { provide: OikosService, useValue: { get: jest.fn(() => of([])) } },
        { provide: PlanAnualAuditoriaService, useValue: { get: jest.fn(), put: jest.fn(), post: jest.fn() } },
        { provide: MatDialogRef, useValue: { close: jest.fn() } },
        {
          provide: MAT_DIALOG_DATA,
          useValue: {
            usuario_id: 1,
            usuario_rol: "AUDITOR_EXPERTO",
            planAuditoriaId: "plan-1",
            vigenciaId: 2026,
            isEditExtraordinario: false,
            esAuditoriaEspecial: true,
            soloCronograma: true,
          },
        },
      ],
    })
      .overrideComponent(AddAuditoriaModalComponent, { set: { template: "" } })
      .compileComponents();

    fixture = TestBed.createComponent(AddAuditoriaModalComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it("allows the schedule and audit quantity to be edited after planning starts", () => {
    expect(component.auditoriaForm.get("cronogramaActividades")?.enabled).toBe(true);
    expect(component.auditoriaForm.get("cantidadAuditorias")?.enabled).toBe(true);
    expect(component.auditoriaForm.get("tituloActividad")?.disabled).toBe(true);
    expect(component.auditoriaForm.get("tipoEvaluacion")?.disabled).toBe(true);
    expect(component.auditoriaForm.get("macroprocesos")?.disabled).toBe(true);
    expect(component.auditoriaForm.get("procesos")?.disabled).toBe(true);
    expect(component.auditoriaForm.get("dependencias")?.disabled).toBe(true);
  });
});
