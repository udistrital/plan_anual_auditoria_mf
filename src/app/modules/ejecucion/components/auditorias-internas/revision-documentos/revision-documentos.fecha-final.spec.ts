import { of } from "rxjs";
import { environment } from "src/environments/environment";
import { RevisionDocumentosEjecucionComponent } from "./revision-documentos.component";

describe("RevisionDocumentosEjecucionComponent - informe final con fecha confirmada", () => {
  const crearComponente = (pdfBase64: string) => {
    const referenciaActual = {
      _id: "referencia-1",
      nuxeo_id: 10,
      nuxeo_enlace: "uuid-anterior",
      tipo_id: environment.TIPO_DOCUMENTO_PARAMETROS.INFORME_FINAL,
      metadatos: {
        auditoria_id: "auditoria-1",
        firmado: true,
        tipo_firma: "manual",
        nuxeo_enlace_sin_firma: "uuid-anterior",
      },
    };
    const planAuditoriaMid = {
      get: jest.fn().mockReturnValue(of({ Data: pdfBase64 })),
    };
    const planAuditoriaService = {
      get: jest.fn().mockReturnValue(
        of({
          Data: [
            {
              _id: "informe-1",
              fecha_emision: "2025-03-01T05:00:00.000Z",
              fecha_emision_final: "2026-03-20T05:00:00.000Z",
            },
          ],
        }),
      ),
    };
    const referenciaPdfService = {
      consultarDocumentos: jest.fn().mockReturnValue(of([referenciaActual])),
      filtrarValidos: jest.fn().mockReturnValue([referenciaActual]),
      guardarReferencia: jest.fn().mockReturnValue(of({ ok: true })),
    };
    const nuxeoService = {
      guardarArchivos: jest.fn().mockReturnValue(
        of([{ Id: "documento-nuevo", Enlace: "uuid-nuevo" }]),
      ),
    };
    const alertService = { showErrorAlert: jest.fn() };
    const notificacionesPlan = { notificar: jest.fn().mockResolvedValue(undefined) };
    const auditoresPlan = { heredarAuditoresAuditoria: jest.fn().mockResolvedValue(2) };
    const component = new RevisionDocumentosEjecucionComponent(
      {} as any,
      alertService as any,
      {} as any,
      planAuditoriaService as any,
      planAuditoriaMid as any,
      {} as any,
      {} as any,
      {} as any,
      referenciaPdfService as any,
      nuxeoService as any,
      {} as any,
      {} as any,
      {} as any,
      notificacionesPlan as any,
      {} as any,
      {} as any,
      {} as any,
      auditoresPlan as any,
    );
    component.auditoriaId = "auditoria-1";
    return {
      component,
      planAuditoriaService,
      planAuditoriaMid,
      referenciaPdfService,
      nuxeoService,
      alertService,
      notificacionesPlan,
      auditoresPlan,
    };
  };

  it("regenera el informe y reemplaza la referencia existente antes de firmar", async () => {
    const { component, planAuditoriaMid, referenciaPdfService, nuxeoService } =
      crearComponente("pdf-con-fecha-confirmada");

    await (component as any).actualizarDocumentoInformeFinal();

    expect(planAuditoriaMid.get).toHaveBeenCalledWith(
      "plantilla/informe-auditoria/auditoria-1",
    );
    expect(nuxeoService.guardarArchivos).toHaveBeenCalledWith([
      expect.objectContaining({ file: "pdf-con-fecha-confirmada" }),
    ]);
    expect(referenciaPdfService.guardarReferencia).toHaveBeenCalledWith(
      { Id: "documento-nuevo", Enlace: "uuid-nuevo" },
      "Auditoria",
      "auditoria-1",
      environment.TIPO_DOCUMENTO_PARAMETROS.INFORME_FINAL,
      { auditoria_id: "auditoria-1" },
      false,
      "referencia-1",
    );
  });

  it("no continúa si el MID no entrega el PDF actualizado", async () => {
    const { component, referenciaPdfService, nuxeoService } = crearComponente("");

    await expect(
      (component as any).actualizarDocumentoInformeFinal(),
    ).rejects.toThrow("El MID no devolvió el informe final generado.");

    expect(nuxeoService.guardarArchivos).not.toHaveBeenCalled();
    expect(referenciaPdfService.guardarReferencia).not.toHaveBeenCalled();
  });

  it("no aprueba ni firma si falla la regeneración del PDF", async () => {
    const { component, alertService } = crearComponente("pdf");
    const estadoAprobado = environment.AUDITORIA_ESTADO.EJECUCION.APROBADO_INFORME_FINAL_JEFE;
    component.role = environment.ROL.JEFE;
    const informarError = jest.spyOn(console, "error").mockImplementation(() => undefined);
    const aprobar = jest.spyOn(component, "aprobarAuditoria").mockResolvedValue(undefined);
    (component as any).dialog = {
      open: jest.fn().mockReturnValue({
        afterClosed: () =>
          of({ fecha_emision_final: new Date("2026-11-28T00:00:00.000Z") }),
      }),
    };
    jest.spyOn(component as any, "guardarFechaEmisionFinal").mockResolvedValue(true);
    jest
      .spyOn(component as any, "actualizarDocumentoInformeFinal")
      .mockRejectedValue(new Error("Fallo al regenerar"));

    await (component as any).aprobarInformeFinalConFecha([estadoAprobado], "Aprobado");
    await new Promise((resolve) => setTimeout(resolve, 0));

    expect(aprobar).not.toHaveBeenCalled();
    expect(alertService.showErrorAlert).toHaveBeenCalledWith(
      expect.stringContaining("No se aprobó ni firmó."),
    );
    informarError.mockRestore();
  });

  it("carga la fecha propuesta del informe antes de abrir el modal al Jefe", async () => {
    const { component, planAuditoriaService } = crearComponente("pdf");
    const fechaPropuesta = "2026-03-20T05:00:00.000Z";
    const abrirModal = jest.fn().mockReturnValue({
      afterClosed: () => of(null),
    });
    component.role = environment.ROL.JEFE;
    (component as any).dialog = { open: abrirModal };
    planAuditoriaService.get.mockReturnValue(
      of({
        Data: [
          {
            _id: "informe-1",
            fecha_emision: "2025-03-01T05:00:00.000Z",
            fecha_emision_final: fechaPropuesta,
          },
        ],
      }),
    );

    await (component as any).aprobarInformeFinalConFecha(
      [environment.AUDITORIA_ESTADO.EJECUCION.APROBADO_INFORME_FINAL_JEFE],
      "Aprobado",
    );

    expect(planAuditoriaService.get).toHaveBeenCalledWith(
      "informe?query=auditoria_id:auditoria-1",
    );
    expect(abrirModal).toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({
        data: expect.objectContaining({
          fechaEmisionFinal: fechaPropuesta,
          fechaEmisionPreliminar: "2025-03-01T05:00:00.000Z",
        }),
      }),
    );
  });

  describe("plan de mejoramiento inicial al aprobar el informe final (#978)", () => {
    const prepararCascaron = (heredar: jest.Mock) => {
      const ctx = crearComponente("pdf");
      ctx.auditoresPlan.heredarAuditoresAuditoria = heredar;
      ctx.component.usuarioId = 99;
      ctx.planAuditoriaService.get.mockReturnValue(of({ Data: [] }));
      ctx.planAuditoriaMid.get.mockReturnValue(of({ Data: { vigencia_id: 1, tipo_evaluacion_id: 2 } }));
      (ctx.planAuditoriaService as any).post = jest.fn((endpoint: string) =>
        of({ Data: { _id: endpoint === "plan-mejoramiento" ? "plan-nuevo" : "estado-1" } }),
      );
      return ctx;
    };

    it("hereda al plan nuevo los auditores de la auditoría antes de avisar", async () => {
      const heredar = jest.fn().mockResolvedValue(2);
      const { component, notificacionesPlan } = prepararCascaron(heredar);

      await expect((component as any).crearCascaronPlanMejoramiento(new Date("2026-11-27T15:00:00.000Z"))).resolves.toBe(true);

      expect(heredar).toHaveBeenCalledWith("plan-nuevo", "auditoria-1", 99);
      expect(heredar.mock.invocationCallOrder[0]).toBeLessThan(notificacionesPlan.notificar.mock.invocationCallOrder[0]);
    });

    it("si la herencia falla no bloquea la aprobación ni el aviso", async () => {
      const heredar = jest.fn().mockRejectedValue(new Error("caído"));
      const { component, notificacionesPlan } = prepararCascaron(heredar);
      const aviso = jest.spyOn(console, "warn").mockImplementation(() => undefined);

      await expect((component as any).crearCascaronPlanMejoramiento(new Date("2026-11-27T15:00:00.000Z"))).resolves.toBe(true);

      expect(notificacionesPlan.notificar).toHaveBeenCalled();
      aviso.mockRestore();
    });

    it("si el plan ya existía no hereda nada", async () => {
      const heredar = jest.fn().mockResolvedValue(0);
      const { component, planAuditoriaService } = prepararCascaron(heredar);
      planAuditoriaService.get.mockReturnValue(of({ Data: [{ _id: "plan-previo" }] }));

      await (component as any).crearCascaronPlanMejoramiento(new Date());

      expect(heredar).not.toHaveBeenCalled();
    });
  });
});
