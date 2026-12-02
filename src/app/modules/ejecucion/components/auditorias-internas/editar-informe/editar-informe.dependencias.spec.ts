import { EditarInformeComponent } from "./editar-informe.component";

describe("EditarInformeComponent - dependencias de respuestas", () => {
  it("normaliza IDs de dependencia antes de cruzarlos con los de la auditoría", () => {
    const component = Object.create(
      EditarInformeComponent.prototype,
    ) as EditarInformeComponent;
    component.dependenciaIds = ["121" as any];
    (component as any).auditoria = {
      datos_dependencias: [{ dependencia_id: 121 }],
    };

    expect(component.dependenciaIdsEnAuditoria).toEqual([121]);
  });
});
