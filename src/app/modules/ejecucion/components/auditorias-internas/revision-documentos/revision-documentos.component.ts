import Holidays from 'date-holidays';
import { Component, OnInit } from "@angular/core";
import { ActivatedRoute, Router } from "@angular/router";
import { firstValueFrom } from "rxjs";
import { ModalRechazoAuditoriaEjecucionComponent } from "./modal-rechazo-auditoria/modal-rechazo-auditoria.component";
import { ModalAprobacionInformeFinalComponent } from "./modal-aprobacion-informe-final/modal-aprobacion-informe-final.component";
import { MatDialog } from "@angular/material/dialog";
import { environment } from "src/environments/environment";
import { fechasPlanDesdeAprobacion } from "src/app/shared/utils/dias-habiles.util";
import {
  fechaCalendarioLocal,
  fechaMinimaEmisionFinal,
} from "../editar-informe/editar-informe.utilidades";

//Servicios
import { RolService } from "src/app/core/services/rol.service";
import { PlanAnualAuditoriaService } from "src/app/core/services/plan-anual-auditoria.service";
import { PlanAnualAuditoriaMid } from "src/app/core/services/plan-anual-auditoria-mid.service";
import { UserService } from "src/app/core/services/user.service";
import { AlertService } from "src/app/shared/services/alert.service";
import { ReferenciaPdfService } from "src/app/core/services/referencia-pdf.service";
import { NuxeoService } from "src/app/core/services/nuxeo.service";
import { DescargaService } from "src/app/shared/services/descarga.service";
import { NotificacionesService, DestinatariosEmail, VariablesSolicitud } from "src/app/shared/services/notificaciones.service";
import { NotificacionRegistroCrudService } from "src/app/core/services/notificacion-registro-crud.service";
import { NotificacionesPlanMejoramientoService } from "src/app/shared/services/notificaciones-plan-mejoramiento.service";
import { AuditoresPlanMejoramientoService } from "src/app/shared/services/auditores-plan-mejoramiento.service";
import { PLANTILLA_SOLICITUD_NOMBRE } from "src/app/core/services/notificaciones-mid.service";
import { TercerosService } from "src/app/shared/services/terceros.service";
import { TercerosCrudService } from "src/app/core/services/terceros-crud.service";
import { CARGO_JEFE_OCI, DOCUMENTOS_AUDITORIA_FIRMA, FirmaDocumentoService } from "src/app/shared/services/firma-documento.service";
import rolRemitentePorRol from "src/app/shared/utils/rolRemitentePorRol";
import { nombreTercero } from "src/app/shared/utils/nombre-completo.util";

const configAuditado = {
  estadoAprobacion: [
    environment.AUDITORIA_ESTADO.EJECUCION.APROBADO_PREINFORME_AUDITADO,
    environment.AUDITORIA_ESTADO.EJECUCION.CREANDO_INFORME_FINAL
  ],
  estadoRechazo: environment.AUDITORIA_ESTADO.EJECUCION.OBSERVACIONES_PREINFORME_AUDITADO,
  preguntaAprobacion: "¿Está seguro(a) de aprobar la respuesta preliminar?",
  mensajeAprobacion: "El informe pasó a etapa de informe final",
  botonAprobacion: "Aceptar informe",
  botonRechazo: "Revisar hallazgos",
  esRedireccionHallazgos: true,
};

const configJefeFinal = {
  estadoAprobacion: [environment.AUDITORIA_ESTADO.EJECUCION.APROBADO_INFORME_FINAL_JEFE],
  estadoRechazo: environment.AUDITORIA_ESTADO.EJECUCION.RECHAZADO_INFORME_FINAL_JEFE,
  preguntaAprobacion: "Al aprobar, el Informe final será firmado electrónicamente. ¿Está seguro(a) de aprobar el informe final?",
  mensajeAprobacion: "El informe final fue aprobado",
  botonAprobacion: "Aprobar Informe Final",
  botonRechazo: "Rechazar Informe Final",
  modalRechazo: {
    faseId: environment.AUDITORIA_FASE.EJECUCION_FINAL,
    titulo: "Rechazo de Informe Final",
    descripcion: "Descripción del rechazo del informe final",
    labelTextarea: "Descripción del rechazo del informe final",
    botonConfirmar: "Guardar",
    mensajeConfirmacion: "¿Está seguro(a) de rechazar el informe final?",
    mensajeExito: "Informe final rechazado",
    descripcionExito: "El informe final fue rechazado",
  },
};

const configJefe = {
  estadoAprobacion: [
    environment.AUDITORIA_ESTADO.EJECUCION.APROBADO_PREINFORME_JEFE,
    environment.AUDITORIA_ESTADO.EJECUCION.REVISION_PREINFORME_AUDITADO,
  ],
  estadoRechazo: environment.AUDITORIA_ESTADO.EJECUCION.RECHAZADO_PREINFORME_JEFE,
  preguntaAprobacion: "Al aprobar, el Informe preliminar será firmado electrónicamente. ¿Está seguro(a) de enviar el informe preliminar al auditado?",
  mensajeAprobacion: "El informe fue enviado al auditado",
  botonAprobacion: "Aprobar y Enviar a Auditado",
  botonRechazo: "Rechazar Informe",
};

@Component({
    selector: "app-revision-documentos-ejecucion",
    templateUrl: "./revision-documentos.component.html",
    styleUrl: "./revision-documentos.component.css",
    standalone: false
})
export class RevisionDocumentosEjecucionComponent implements OnInit {
  auditoriaId: string = "";
  estadoAuditoriaId!: number;
  selectedTab: number = 0;
  role: string | null = null;
  usuarioId: any;
  documentos: { base64: string; tipo_id: number }[] = [];
  opcionesDocumentos: { nombre: string; base64: string }[] = [];
  dependenciasPorId: Map<number, string> = new Map<number, string>();
  dependenciaIds: number[] = [];
  informeId: string | null = null;
  informeData: any = null;
  datosDependencias: any[] = [];
  dependenciaYaDecidio = false;
  dependenciaTieneObservaciones: boolean | null = null;
  rolesAprobacion: { [key: string]: any } = {
    [environment.ROL.JEFE]: configJefe,
    [environment.ROL.JEFE_DEPENDENCIA]: configAuditado,
    [environment.ROL.ASISTENTE_DEPENDENCIA]: configAuditado,
  };

  constructor(
    public readonly dialog: MatDialog,
    private readonly alertService: AlertService,
    private readonly rolService: RolService,
    private readonly planAuditoriaService: PlanAnualAuditoriaService,
    private readonly planAuditoriaMid: PlanAnualAuditoriaMid,
    private readonly route: ActivatedRoute,
    private readonly router: Router,
    private readonly userService: UserService,
    private readonly referenciaPdfService: ReferenciaPdfService,
    private readonly nuxeoService: NuxeoService,
    private readonly descargaService: DescargaService,
    private readonly notificacionesService: NotificacionesService,
    private readonly notificacionRegistroCrudService: NotificacionRegistroCrudService,
    private readonly notificacionesPlan: NotificacionesPlanMejoramientoService,
    private readonly tercerosService: TercerosService,
    private readonly tercerosCrudService: TercerosCrudService,
    private readonly firmaDocumentoService: FirmaDocumentoService,
    private readonly auditoresPlan: AuditoresPlanMejoramientoService,
  ) { }

  ngOnInit(): void {
    this.inicializarDatos();
    this.cargarEstadoInforme();
  }

  inicializarDatos() {
    this.auditoriaId = this.route.snapshot.paramMap.get("id")!;
    this.obtenerRolPrioritario();
    this.userService.getPersonaId().then((usuarioId) => { this.usuarioId = usuarioId; });
  }

  obtenerRolPrioritario() {
    this.role = this.rolService.getRolPrioritario([
      environment.ROL.SECRETARIO,
      environment.ROL.AUDITOR_EXPERTO,
      environment.ROL.AUDITOR,
      environment.ROL.AUDITOR_ASISTENTE,
      environment.ROL.JEFE,
      environment.ROL.JEFE_DEPENDENCIA,
      environment.ROL.ASISTENTE_DEPENDENCIA,
    ]);
  }

  cargarDocumentos() {
    this.documentos = [];
    this.opcionesDocumentos = [];

    const tieneInformeFinal = this.estadoAuditoriaId >= environment.AUDITORIA_ESTADO.EJECUCION.CREANDO_INFORME_FINAL;

    let docInformePreliminar = '';
    let docInformeFinal = '';
    let docProgramaTrabajo = '';
    let docSolicitudInformacion = '';
    const cartasRepresentacion: { base64: string; documento: any }[] = [];
    let docCompromisoEtico = '';

    this.referenciaPdfService
      .consultarDocumentos(this.auditoriaId, { deduplicarPorTipo: false })
      .subscribe(async (res) => {
        await this.cargarDependenciasPorAuditoria();

        const promesas = res.map(async (documento) => {
          const base64 = await this.nuxeoService.obtenerPorUUID(documento.nuxeo_enlace);
          this.documentos.push({ base64, tipo_id: documento.tipo_id });

          switch (documento.tipo_id) {
            case environment.TIPO_DOCUMENTO_PARAMETROS.INFORME_PRELIMINAR:
              docInformePreliminar = base64;
              break;
            case environment.TIPO_DOCUMENTO_PARAMETROS.INFORME_FINAL:
              docInformeFinal = base64;
              break;
            case environment.TIPO_DOCUMENTO_PARAMETROS.PROGRAMA_TRABAJO:
              docProgramaTrabajo = base64;
              break;
            case environment.TIPO_DOCUMENTO_PARAMETROS.SOLICITUD_INFORMACION:
              docSolicitudInformacion = base64;
              break;
            case environment.TIPO_DOCUMENTO_PARAMETROS.CARTA_PRESENTACION:
              cartasRepresentacion.push({ base64, documento });
              break;
            case environment.TIPO_DOCUMENTO_PARAMETROS.COMPROMISO_ETICO:
              docCompromisoEtico = base64;
              break;
          }
        });

        await Promise.all(promesas);

        const opciones: { nombre: string; base64: string }[] = [
          // Fase 3: el informe final se muestra antes que el preliminar
          ...(tieneInformeFinal ? [{ nombre: 'Informe Final', base64: docInformeFinal }] : []),
          { nombre: 'Informe Preliminar', base64: docInformePreliminar },
          { nombre: 'Programa de Trabajo', base64: docProgramaTrabajo },
          { nombre: 'Oficio Anuncio Solicitud Información', base64: docSolicitudInformacion },
          ...cartasRepresentacion.map(({ base64, documento }, i) => ({
            nombre: `Carta de Representación ${this.resolverNombreDependencia(documento, i)}`,
            base64,
          })),
          { nombre: 'Compromiso Ético del Auditor Interno', base64: docCompromisoEtico },
        ];

        this.opcionesDocumentos = opciones.filter(doc => !!doc.base64);

        if (this.selectedTab >= this.opcionesDocumentos.length) {
          this.selectedTab = 0;
        }
      });
  }

  private async cargarDependenciasPorAuditoria(): Promise<void> {
    this.dependenciasPorId = new Map<number, string>();
    try {
      const res: any = await new Promise((resolve, reject) => {
        this.planAuditoriaMid.get(`auditoria/${this.auditoriaId}`).subscribe({ next: resolve, error: reject });
      });
      const datosDependencias: any[] = res?.Data?.datos_dependencias ?? [];
      datosDependencias.forEach((dep) => {
        if (typeof dep.dependencia_id === 'number' && typeof dep.dependencia_nombre === 'string' && dep.dependencia_nombre.trim()) {
          this.dependenciasPorId.set(dep.dependencia_id, this.formatearNombreDependencia(dep.dependencia_nombre));
        }
      });
    } catch {
      // no bloquear la carga de documentos
    }
  }

  private resolverNombreDependencia(documento: any, index: number): string {
    const depId = documento?.metadatos?.['dependencia_id'];
    if (typeof depId === 'number') {
      const nombre = this.dependenciasPorId.get(depId);
      if (nombre) return nombre;
    }
    return `Dependencia ${index + 1}`;
  }

  private formatearNombreDependencia(nombre: string): string {
    return nombre.toLowerCase().split(/\s+/).filter(Boolean)
      .map(p => p.charAt(0).toUpperCase() + p.slice(1)).join(' ');
  }

  preguntarAprobacion() {
    const esAuditado = this.role === environment.ROL.JEFE_DEPENDENCIA || this.role === environment.ROL.ASISTENTE_DEPENDENCIA;
    if (esAuditado && this.estadoAuditoriaId === environment.AUDITORIA_ESTADO.EJECUCION.REVISION_PREINFORME_AUDITADO) {
      this.aceptarInformeAuditado();
      return;
    }

    const rolAprobacion = this.rolesAprobacion[this.role!];
    if (!rolAprobacion) return;

    const estados = Array.isArray(rolAprobacion.estadoAprobacion)
      ? rolAprobacion.estadoAprobacion
      : [rolAprobacion.estadoAprobacion];

    // Aprobación del informe final por el Jefe OCI: usa el modal con la fecha de emisión final (issue #958)
    if (estados.includes(environment.AUDITORIA_ESTADO.EJECUCION.APROBADO_INFORME_FINAL_JEFE)) {
      this.aprobarInformeFinalConFecha(estados, rolAprobacion.mensajeAprobacion);
      return;
    }

    this.alertService
      .showConfirmAlert(rolAprobacion.preguntaAprobacion)
      .then(confirmado => {
        if (!confirmado.value) return;
        this.aprobarAuditoria(estados, rolAprobacion.mensajeAprobacion);
      });
  }

  /**
   * Carga la propuesta persistida, abre el modal para confirmarla/modificarla y continúa con la
   * aprobación del informe final si el Jefe OCI confirma (issue #958).
   * La autorización por rol se garantiza en el front: solo el rol Jefe (OCI) llega aquí porque
   * configJefeFinal está asociado a environment.ROL.JEFE en rolesAprobacion.
   */
  private async aprobarInformeFinalConFecha(
    estados: number[],
    mensajeAprobacion: string,
  ): Promise<void> {
    if (this.role !== environment.ROL.JEFE) {
      this.alertService.showErrorAlert("No está autorizado para aprobar el informe final.");
      return;
    }

    try {
      const informeRes: any = await firstValueFrom(
        this.planAuditoriaService.get(`informe?query=auditoria_id:${this.auditoriaId}`)
      );
      this.informeData = informeRes?.Data?.[0] ?? null;
      this.informeId = this.informeData?._id ?? null;
      if (!this.informeData) {
        this.alertService.showErrorAlert("No se encontró el informe para consultar la fecha propuesta.");
        return;
      }
    } catch (error) {
      console.error("No se pudo cargar el informe antes de abrir la aprobación:", error);
      this.alertService.showErrorAlert("No se pudo cargar la fecha de emisión final propuesta.");
      return;
    }

    const dialogRef = this.dialog.open(ModalAprobacionInformeFinalComponent, {
      width: "600px",
      autoFocus: false,
      data: {
        auditoriaId: this.auditoriaId,
        fechaEmisionFinal: this.informeData?.fecha_emision_final ?? null,
        fechaEmisionPreliminar: this.informeData?.fecha_emision ?? null,
      },
    });

    dialogRef.afterClosed().subscribe(async (resultado) => {
      // Sin resultado = el Jefe canceló el modal; no se aprueba.
      if (!resultado) return;

      if (!this.esFechaEmisionFinalValida(resultado.fecha_emision_final)) {
        this.alertService.showErrorAlert("Seleccione una fecha de emisión final válida antes de aprobar.");
        return;
      }

      const fechaGuardada = await this.guardarFechaEmisionFinal(
        new Date(resultado.fecha_emision_final).toISOString()
      );
      if (!fechaGuardada) {
        this.alertService.showErrorAlert("No se pudo guardar la fecha de emisión final.");
        return;
      }

      try {
        await this.actualizarDocumentoInformeFinal();
      } catch (error) {
        console.error("No se pudo actualizar el PDF con la fecha final:", error);
        const detalle = error instanceof Error ? ` ${error.message}` : "";
        this.alertService.showErrorAlert(
          `La fecha se guardó, pero no se pudo actualizar el PDF del informe final. No se aprobó ni firmó.${detalle}`
        );
        return;
      }

      await this.aprobarAuditoria(estados, mensajeAprobacion);
    });
  }

  private esFechaEmisionFinalValida(fecha: string | Date | null | undefined): boolean {
    const fechaFinal = fechaCalendarioLocal(fecha);
    const fechaMinima = fechaMinimaEmisionFinal(this.informeData?.fecha_emision);
    return !!fechaFinal && !!fechaMinima && fechaFinal >= fechaMinima;
  }

  /** Persiste la fecha de emisión final en el informe. Devuelve true si se guardó. */
  private async guardarFechaEmisionFinal(fechaIso: string): Promise<boolean> {
    try {
      let informeId = this.informeId;
      if (!informeId) {
        const res: any = await firstValueFrom(
          this.planAuditoriaService.get(`informe?query=auditoria_id:${this.auditoriaId}`)
        );
        informeId = res?.Data?.[0]?._id ?? null;
      }
      if (!informeId) return false;

      await firstValueFrom(
        this.planAuditoriaService.put(`informe/${informeId}`, { fecha_emision_final: fechaIso })
      );
      this.informeData = { ...this.informeData, fecha_emision_final: fechaIso };
      return true;
    } catch {
      return false;
    }
  }

  private async actualizarDocumentoInformeFinal(): Promise<void> {
    if (!this.auditoriaId) {
      throw new Error("No se identificó la auditoría asociada.");
    }

    const tipoInformeFinal = environment.TIPO_DOCUMENTO_PARAMETROS.INFORME_FINAL;
    const renderizado: any = await firstValueFrom(
      this.planAuditoriaMid.get(`plantilla/informe-auditoria/${this.auditoriaId}`)
    );
    const pdfBase64 = renderizado?.Data;
    if (typeof pdfBase64 !== "string" || !pdfBase64.trim()) {
      throw new Error("El MID no devolvió el informe final generado.");
    }

    const referencias = await firstValueFrom(
      this.referenciaPdfService.consultarDocumentos(this.auditoriaId, {
        tipo_id: tipoInformeFinal,
        deduplicarPorTipo: false,
      })
    );
    const referenciaActual = this.referenciaPdfService.filtrarValidos(referencias)[0];
    if (!referenciaActual?._id) {
      throw new Error("No se encontró la referencia del informe final que se debe actualizar.");
    }

    const respuestaNuxeo: any = await firstValueFrom(
      this.nuxeoService.guardarArchivos([
        {
          IdTipoDocumento: environment.TIPO_DOCUMENTO.INFORMES,
          nombre: "Informe Final",
          descripcion: "Documento pdf (informe-auditoria) de auditoría de plan de auditoría",
          metadatos: {},
          file: pdfBase64,
        },
      ])
    );
    const documentoCargado = Array.isArray(respuestaNuxeo) ? respuestaNuxeo[0] : null;
    const documentoNuxeo = documentoCargado?.res?.Id
      ? documentoCargado.res
      : documentoCargado;
    if (!documentoNuxeo?.Id || !documentoNuxeo?.Enlace) {
      throw new Error("Nuxeo no devolvió el identificador y enlace del nuevo PDF.");
    }

    const metadatos = { ...(referenciaActual.metadatos ?? {}) };
    delete metadatos["firmado"];
    delete metadatos["tipo_firma"];
    delete metadatos["nuxeo_enlace_sin_firma"];

    await firstValueFrom(
      this.referenciaPdfService.guardarReferencia(
        documentoNuxeo,
        "Auditoria",
        this.auditoriaId,
        tipoInformeFinal,
        metadatos,
        false,
        referenciaActual._id
      )
    );
  }

  /**
   * Regenera el PDF del informe preliminar desde el MID y deja su referencia al día antes de firmar,
   * de modo que el Jefe OCI firme la versión vigente. Si aún no existe la referencia del preliminar
   * (el auditor no la guardó manualmente), se crea; `guardarReferencia` hace upsert por tipo.
   */
  private async prepararDocumentoInformePreliminar(): Promise<void> {
    if (!this.auditoriaId) {
      throw new Error("No se identificó la auditoría asociada.");
    }

    const tipoInformePreliminar = environment.TIPO_DOCUMENTO_PARAMETROS.INFORME_PRELIMINAR;
    const renderizado: any = await firstValueFrom(
      this.planAuditoriaMid.get(`plantilla/informe-auditoria/${this.auditoriaId}`)
    );
    const pdfBase64 = renderizado?.Data;
    if (typeof pdfBase64 !== "string" || !pdfBase64.trim()) {
      throw new Error("El MID no devolvió el informe preliminar generado.");
    }

    const referencias = await firstValueFrom(
      this.referenciaPdfService.consultarDocumentos(this.auditoriaId, {
        tipo_id: tipoInformePreliminar,
        deduplicarPorTipo: false,
      })
    );
    const referenciaActual = this.referenciaPdfService.filtrarValidos(referencias)[0];

    const respuestaNuxeo: any = await firstValueFrom(
      this.nuxeoService.guardarArchivos([
        {
          IdTipoDocumento: environment.TIPO_DOCUMENTO.INFORMES,
          nombre: "Informe Preliminar",
          descripcion: "Documento pdf (informe-auditoria) de auditoría de plan de auditoría",
          metadatos: {},
          file: pdfBase64,
        },
      ])
    );
    const documentoCargado = Array.isArray(respuestaNuxeo) ? respuestaNuxeo[0] : null;
    const documentoNuxeo = documentoCargado?.res?.Id ? documentoCargado.res : documentoCargado;
    if (!documentoNuxeo?.Id || !documentoNuxeo?.Enlace) {
      throw new Error("Nuxeo no devolvió el identificador y enlace del nuevo PDF.");
    }

    // Se parte de una referencia sin firma para que la firma se aplique sobre el PDF vigente.
    const metadatos = { ...(referenciaActual?.metadatos ?? {}) };
    delete metadatos["firmado"];
    delete metadatos["tipo_firma"];
    delete metadatos["nuxeo_enlace_sin_firma"];

    await firstValueFrom(
      this.referenciaPdfService.guardarReferencia(
        documentoNuxeo,
        "Auditoria",
        this.auditoriaId,
        tipoInformePreliminar,
        metadatos,
        false,
        referenciaActual?._id
      )
    );
  }

  async aprobarAuditoria(estados: number[], mensajeAprobacion: string) {
    if (
      estados.includes(environment.AUDITORIA_ESTADO.EJECUCION.APROBADO_INFORME_FINAL_JEFE) &&
      !this.esFechaEmisionFinalValida(this.informeData?.fecha_emision_final)
    ) {
      this.alertService.showErrorAlert("No se puede aprobar el informe final sin una fecha de emisión válida.");
      return;
    }

    // La firma se hace antes del cambio de estado para que el informe final no quede aprobado sin firmar
    if (
      estados.includes(environment.AUDITORIA_ESTADO.EJECUCION.APROBADO_INFORME_FINAL_JEFE) &&
      !(await this.firmaDocumentoService.firmarDocumentoAuditoriaConAlerta(
        this.auditoriaId, DOCUMENTOS_AUDITORIA_FIRMA.INFORME_FINAL, CARGO_JEFE_OCI
      ))
    )
      return;

    // El Jefe OCI firma electrónicamente el informe preliminar al aprobarlo, antes de enviarlo al
    // auditado y antes del cambio de estado, para que no quede enviado sin firmar.
    if (estados.includes(environment.AUDITORIA_ESTADO.EJECUCION.APROBADO_PREINFORME_JEFE)) {
      try {
        // Deja el PDF del preliminar al día (y crea su referencia si no existe) antes de firmar.
        await this.prepararDocumentoInformePreliminar();
      } catch (error) {
        console.error("No se pudo preparar el PDF del informe preliminar antes de firmar:", error);
        const detalle = error instanceof Error ? ` ${error.message}` : "";
        this.alertService.showErrorAlert(
          `No se pudo preparar el informe preliminar para la firma. No se aprobó ni se envió al auditado.${detalle}`
        );
        return;
      }

      if (
        !(await this.firmaDocumentoService.firmarDocumentoAuditoriaConAlerta(
          this.auditoriaId, DOCUMENTOS_AUDITORIA_FIRMA.INFORME_PRELIMINAR, CARGO_JEFE_OCI
        ))
      )
        return;
    }

    try {
      for (const estado of estados) {
        const auditoriaEstado = this.construirObjetoAuditoriaEstado(estado);
        await this.planAuditoriaService.post("auditoria-estado", auditoriaEstado).toPromise();
      }      

      if (estados.includes(environment.AUDITORIA_ESTADO.EJECUCION.APROBADO_PREINFORME_JEFE)) {
        await this.guardarFechaRevisionPreinforme();
      }

      let selladoConFallos = false;
      let planIncompleto = false;
      if (estados.includes(environment.AUDITORIA_ESTADO.EJECUCION.APROBADO_INFORME_FINAL_JEFE)) {
        // Un solo instante para el informe y el plan: el inicio y el plazo del plan salen de la misma aprobación
        const aprobacion = new Date();
        await this.guardarFechaAprobacionInformeFinal(aprobacion);
        selladoConFallos = !(await this.sellarNumeracionHallazgos());
        planIncompleto = !(await this.crearCascaronPlanMejoramiento(aprobacion));
      }

      const mensaje = this.estadoAuditoriaId === environment.AUDITORIA_ESTADO.EJECUCION.REVISION_INFORME_FINAL_JEFE
        ? "Informe final enviado"
        : "Informe preliminar enviado";
      await this.alertService.showSuccessAlert(mensajeAprobacion, mensaje);
      if (selladoConFallos) {
        await this.alertService.showNotification(
          "Aviso",
          "La numeración de hallazgos no pudo completarse."
        );
      }
      if (planIncompleto) {
        await this.alertService.showNotification(
          "Aviso",
          "El informe final quedó aprobado, pero el plan de mejoramiento no se preparó por completo y el aviso de habilitación no se envió. El plan se completa al abrirlo en Plan de Mejoramiento; informe a la Oficina de Control Interno para reenviar el aviso."
        );
      }
      this.router.navigate([`/ejecucion/auditorias-internas/`]);
    } catch (error) {
      this.alertService.showErrorAlert("Error al aprobar el informe.");
    }
  }

  private async guardarFechaAprobacionInformeFinal(aprobacion: Date): Promise<void> {
    try {
      const res: any = await firstValueFrom(
        this.planAuditoriaService.get(`informe?query=auditoria_id:${this.auditoriaId}`)
      );
      const informeId = res?.Data?.[0]?._id;
      if (!informeId) return;
      await firstValueFrom(
        this.planAuditoriaService.put(`informe/${informeId}`, {
          fecha_aprobacion_informe: aprobacion.toISOString(),
        })
      );
    } catch {
      // no bloquea el flujo de aprobación
    }
  }

  /**
   * Dispara el sellado de numeración de hallazgos en el MID
   * Devuelve `true` si se selló todo correctamente, `false` si hubo
   * fallos (parciales o de red). 
   */
  private async sellarNumeracionHallazgos(): Promise<boolean> {
    try {
      const res: any = await firstValueFrom(
        this.planAuditoriaMid.put(
          `informe/auditoria/numeracion-hallazgo/${this.auditoriaId}`,
          {},
        )
      );
      const fallidos = res?.Data?.fallidos ?? [];
      return fallidos.length === 0;
    } catch {
      return false;
    }
  }

  /**
   * Crea el plan «cascarón» al aprobar el informe final (#959): inicia el primer día hábil posterior a la
   * aprobación y el plazo de formulación son `DIAS_FORMULACION_PLAN` días hábiles desde el día siguiente.
   * Devuelve `false` si el plan o su estado inicial no se pudieron crear (el plan se completa al abrir Registrar plan).
   */
  private async crearCascaronPlanMejoramiento(aprobacion: Date): Promise<boolean> {
    try {
      const planExistente: any = await firstValueFrom(
        this.planAuditoriaService.get(`plan-mejoramiento?query=auditoria_id:${this.auditoriaId},activo:true`)
      );
      if (planExistente?.Data?.length > 0) return true;

      const auditoriaRes: any = await firstValueFrom(
        this.planAuditoriaMid.get(`auditoria/${this.auditoriaId}`)
      );
      const auditoria = auditoriaRes?.Data;
      const { fechaApertura, fechaLimite } = fechasPlanDesdeAprobacion(aprobacion, environment.DIAS_FORMULACION_PLAN);

      const planRes: any = await firstValueFrom(
        this.planAuditoriaService.post('plan-mejoramiento', {
          auditoria_id:       this.auditoriaId,
          vigencia_id:        auditoria?.vigencia_id,
          tipo_evaluacion_id: auditoria?.tipo_evaluacion_id,
          fecha_apertura:     fechaApertura.toISOString(),
          fecha_limite:       fechaLimite.toISOString(),
          estado_id:          environment.AUDITORIA_ESTADO.PLAN_MEJORAMIENTO.SIN_PLAN_MEJORAMIENTO,
          activo:             true,
        })
      );
      const planId = planRes?.Data?._id;
      if (!planId) return false;

      await firstValueFrom(
        this.planAuditoriaService.post('plan-mejoramiento-estado', {
          plan_mejoramiento_id:   planId,
          usuario_id:             this.usuarioId,
          usuario_rol:            this.role,
          observacion:            '',
          estado_id:              environment.AUDITORIA_ESTADO.PLAN_MEJORAMIENTO.SIN_PLAN_MEJORAMIENTO,
          fase_id:                environment.AUDITORIA_FASE.PLAN_MEJORAMIENTO,
          fecha_ejecucion_estado: new Date().toISOString(),
          activo:                 true,
        })
      );

      // #978: el plan arranca con los mismos auditores de la auditoría (se pueden reasignar después)
      await this.heredarAuditoresAlPlan(planId);

      // NOT-001: aviso a auditores y dependencias de que el plan quedó habilitado (inactivo con NOTIFICACIONES_HABILITADAS en false)
      void this.notificacionesPlan.notificar({
        evento: 'aprobacion_informe_final',
        planId,
        auditoriaId: this.auditoriaId,
        rol: this.role,
        fechaLimite,
      });
      return true;
    } catch (error) {
      // No bloquea el flujo de aprobación del informe, pero se le avisa a la persona (el plan se completa al abrirlo)
      console.warn('[Plan de mejoramiento] No se pudo preparar el plan al aprobar el informe final:', error);
      return false;
    }
  }

  /** Si falla no bloquea la aprobación: los auditores se pueden asignar luego desde «Asignar Auditor(es)», que los precarga. */
  private async heredarAuditoresAlPlan(planId: string): Promise<void> {
    try {
      await this.auditoresPlan.heredarAuditoresAuditoria(planId, this.auditoriaId, this.usuarioId);
    } catch (error) {
      console.warn('[Plan de mejoramiento] No se pudieron heredar los auditores de la auditoría al plan:', error);
    }
  }

  private async guardarFechaRevisionPreinforme(): Promise<void> {
    try {
      const res: any = await firstValueFrom(
        this.planAuditoriaService.get(`informe?query=auditoria_id:${this.auditoriaId}`)
      );
      const informeId = res?.Data?.[0]?._id;
      if (!informeId) return;
      const dias = environment.DIAS_REVISION_PREINFORME;
      const fechaFin = this.calcularFechaFinHabiles(new Date(), dias);
      await firstValueFrom(
        this.planAuditoriaService.put(`informe/${informeId}`, { fecha_fin_revision: fechaFin, dias_revision: dias })
      );
      this.notificarEnvioPreinformeAuditado(fechaFin);
    } catch {
      // no bloquea el flujo de aprobación
    }
  }

  private readonly _hd = new Holidays('CO');
  private readonly _festivosCache: Record<number, Set<string>> = {};

  private calcularFechaFinHabiles(desde: Date, dias: number): Date {
    const result = new Date(desde.getFullYear(), desde.getMonth(), desde.getDate());

    const startYear = result.getFullYear();
    if (!this._festivosCache[startYear]) {
      const festivos = this._hd.getHolidays(startYear)
        .filter(h => h.type === 'public')
        .map(h => h.date.substring(0, 10));
      this._festivosCache[startYear] = new Set(festivos);
    }
    const startKey = `${result.getFullYear()}-${String(result.getMonth() + 1).padStart(2, '0')}-${String(result.getDate()).padStart(2, '0')}`;
    let count = this._festivosCache[startYear].has(startKey) ? 0 : 1;

    while (count < dias + 1) {
      result.setDate(result.getDate() + 1);
      const dow = result.getDay();
      if (dow === 0 || dow === 6) continue;

      const year = result.getFullYear();
      if (!this._festivosCache[year]) {
        const festivos = this._hd.getHolidays(year)
          .filter(h => h.type === 'public')
          .map(h => h.date.substring(0, 10));
        this._festivosCache[year] = new Set(festivos);
      }

      const key = `${result.getFullYear()}-${String(result.getMonth() + 1).padStart(2, '0')}-${String(result.getDate()).padStart(2, '0')}`;
      if (!this._festivosCache[year].has(key)) count++;
    }

    return result;
  }

  private async notificarEnvioPreinformeAuditado(fechaFin: Date): Promise<void> {
    try {
      const [auditoriaRes, tercero]: [any, any] = await Promise.all([
        firstValueFrom(this.planAuditoriaMid.get(`auditoria/${this.auditoriaId}`)),
        firstValueFrom(this.tercerosService.getAuthenticatedUserTerceroIdentification()).catch(() => null),
      ]);

      const datosAuditoria = auditoriaRes?.Data;

      // Obtener correos de dependencias
      const dependenciasInfo: any[] = datosAuditoria?.datos_dependencias ?? [];
      const correosDependencias: string[] = dependenciasInfo.flatMap((dep: any) => {
        const correos: string[] = [];
        if (dep.jefe_correo) correos.push(dep.jefe_correo);
        if (dep.asistente_correo) correos.push(dep.asistente_correo);
        if (dep.correo_dependencia) correos.push(dep.correo_dependencia);
        if (dep.correo_complementario) correos.push(dep.correo_complementario);
        return correos;
      });

      // Obtener correos complementarios adicionales
      const correosComplementarios: string[] = datosAuditoria?.correo_complementario ?? [];
      const correosComplementariosFinales = correosComplementarios.flatMap((depComp: any) => {
        const correosComp: string[] = [];
        if (depComp.correo) correosComp.push(depComp.correo);
        return correosComp;
      });

      const fechaLimiteFormateada = fechaFin.toLocaleDateString('es-CO', {
        timeZone: 'America/Bogota',
        day: '2-digit',
        month: 'long',
        year: 'numeric',
      });

      const destinatariosFijos = environment.NOTIFICACION_PREINFORME_ENVIO_AUDITADO_DESTINATARIOS;
      const destinatarios: DestinatariosEmail = {
        ToAddresses: [...correosDependencias, ...correosComplementariosFinales, ...(destinatariosFijos.ToAddresses ?? [])],
        CcAddresses: destinatariosFijos.CcAddresses ?? [],
        BccAddresses: destinatariosFijos.BccAddresses ?? [],
      };

      const variables: VariablesSolicitud = {
        titulo_solicitud: 'Revisión de Informe Preliminar',
        tipo_solicitud: `Revisión del informe preliminar. Fecha límite: ${fechaLimiteFormateada}`,
        nombre_documento: `Informe Preliminar${datosAuditoria?.titulo ?  ' - ' + datosAuditoria.titulo : ''}`,
        vigencia: datosAuditoria?.vigencia_nombre ?? String(datosAuditoria?.vigencia_id ?? ''),
        rol_remitente: rolRemitentePorRol[this.role!] ?? 'Jefe OCI',
        nombre_remitente: nombreTercero(tercero) || 'Jefe OCI',
        fecha_envio: new Date().toLocaleDateString('es-CO'),
      };

      const response: any = await firstValueFrom(
        this.notificacionesService.enviarNotificacionSolicitud(destinatarios, variables)
      );

      if (response?.Status == 200) {
        this.registrarNotificacion(destinatarios, variables);
      }
    } catch (error) {
      console.warn('Error al notificar envío de preinforme a auditado:', error);
    }
  }

  private registrarNotificacion(
    destinatarios: DestinatariosEmail,
    variables: VariablesSolicitud,
  ): void {
    const payload = {
      plantilla: PLANTILLA_SOLICITUD_NOMBRE,
      fecha_envio: new Date(),
      metadato: {
        ...variables,
        tipo_notificacion: 'envio_preinforme_auditado',
        destinatarios_to: destinatarios.ToAddresses ?? [],
        destinatarios_cc: destinatarios.CcAddresses ?? [],
        destinatarios_bcc: destinatarios.BccAddresses ?? [],
      },
      referencia_id: this.auditoriaId,
      referencia_tipo: 'AUDITORIA INTERNA',
    };
    this.notificacionRegistroCrudService.post(payload).subscribe({
      next: (res) => console.debug('Registro de notificación guardado:', res),
      error: (err) => console.warn('Error guardando registro de notificación:', err),
    });
  }



  construirObjetoAuditoriaEstado(estadoAprobacion: number) {
    const faseId =
      estadoAprobacion === environment.AUDITORIA_ESTADO.EJECUCION.CREANDO_INFORME_FINAL
        ? environment.AUDITORIA_FASE.EJECUCION_FINAL
        : environment.AUDITORIA_FASE.EJECUCION_PRELIMINAR;

    return {
      auditoria_id: this.auditoriaId,
      fase_id: faseId,
      estado_id: estadoAprobacion,
      usuario_id: this.usuarioId,
      usuario_rol: this.role,
      observacion: "",
    };
  }

  accionBotonRechazo(): void {
    const rolConfig = this.rolesAprobacion[this.role!];
    if (rolConfig?.esRedireccionHallazgos) {
      this.revisarHallazgos();
    } else {
      this.abrirModalRechazo();
    }
  }

  abrirModalRechazo(): void {
    const rolConfig = this.rolesAprobacion[this.role!];
    const modalConfig = rolConfig?.modalRechazo;
    this.dialog.open(ModalRechazoAuditoriaEjecucionComponent, {
      width: "40%",
      data: {
        usuarioId: this.usuarioId,
        role: this.role,
        auditoriaId: this.auditoriaId,
        estadoRechazo: rolConfig?.estadoRechazo,
        ...modalConfig,
      },
    });
  }

  revisarHallazgos(): void {
    this.planAuditoriaService.get(`informe?query=auditoria_id:${this.auditoriaId}`).subscribe({
      next: (res: any) => {
        const informeId = res?.Data?.[0]?._id;
        if (!informeId) {
          this.alertService.showErrorAlert("No se encontró el informe asociado a esta auditoría.");
          return;
        }
        this.router.navigate([`/ejecucion/auditorias-internas/editar-informe/${informeId}`], {
          queryParams: { step: 4 },
        });
      },
      error: () => this.alertService.showErrorAlert("Error al buscar el informe."),
    });
  }

  selectTab(index: number) {
    this.selectedTab = index;
  }

  regresarRuta() {
    this.router.navigate([`/ejecucion/auditorias-internas`]);
  }

  cargarEstadoInforme() {
    this.planAuditoriaService
      .get(`auditoria-estado?query=auditoria_id:${this.auditoriaId},actual:true`)
      .subscribe((res) => {
        this.estadoAuditoriaId = res.Data[0]?.estado_id ?? environment.AUDITORIA_ESTADO.EJECUCION.POR_EJECUTAR;
        this.configurarRevisionSegunEstado();
        this.cargarDocumentos();
        const esAuditado = this.role === environment.ROL.JEFE_DEPENDENCIA || this.role === environment.ROL.ASISTENTE_DEPENDENCIA;
        if (this.estadoAuditoriaId === environment.AUDITORIA_ESTADO.EJECUCION.REVISION_PREINFORME_AUDITADO && esAuditado) {
          this.cargarDatosAuditado();
        }
      });
  }

  private async cargarDatosAuditado(): Promise<void> {
    try {
      const personaId = await this.userService.getPersonaId();
      if (!this.usuarioId) this.usuarioId = personaId;

      const cargoId = this.role === environment.ROL.JEFE_DEPENDENCIA
        ? environment.CARGO.JEFE_DEPENDENCIA_ID
        : environment.CARGO.ASISTENTE_DEPENDENCIA_ID;

      const vinculacionRes: any = await firstValueFrom(
        this.tercerosCrudService.get(`vinculacion?query=TerceroPrincipalId:${personaId},Activo:true,CargoId:${cargoId}&fields=DependenciaId`)
      );
      this.dependenciaIds = (vinculacionRes ?? [])
        .map((v: any) => v.DependenciaId)
        .filter((id: any) => id != null);

      const informeRes: any = await firstValueFrom(
        this.planAuditoriaService.get(`informe?query=auditoria_id:${this.auditoriaId}`)
      );
      this.informeData = informeRes?.Data?.[0] ?? null;
      this.informeId = this.informeData?._id ?? null;

      const auditoriaRes: any = await firstValueFrom(
        this.planAuditoriaMid.get(`auditoria/${this.auditoriaId}`)
      );
      this.datosDependencias = auditoriaRes?.Data?.datos_dependencias ?? [];

      // Solo las dependencias del usuario que pertenecen a esta auditoría
      const depAuditoriaIds: number[] = this.datosDependencias
        .map((d: any) => d.dependencia_id)
        .filter((id: any) => id != null);
      this.dependenciaIds = this.dependenciaIds.filter(id => depAuditoriaIds.includes(id));

      const decididas: number[] = this.informeData?.dependencias_decididas ?? [];
      this.dependenciaYaDecidio = this.dependenciaIds.some(id => decididas.includes(id));

      if (!this.dependenciaYaDecidio && this.informeId) {
        const hallazgosRes: any = await firstValueFrom(
          this.planAuditoriaService.get(`hallazgo?query=informe_id:${this.informeId}&limit=0`)
        );
        const hallazgos = hallazgosRes?.Data ?? [];
        if (hallazgos.length) {
          const ids = hallazgos.map((h: any) => h._id).join('|');
          const obsRes: any = await firstValueFrom(
            this.planAuditoriaService.get(`observacion?query=hallazgo_id__in:${ids},activo:true&limit=0`)
          );
          const todasObs: any[] = obsRes?.Data ?? [];
          this.dependenciaTieneObservaciones = todasObs.some(obs => {
            const depIds: number[] = Array.isArray(obs.dependencia_id) ? obs.dependencia_id : [obs.dependencia_id];
            return depIds.some(id => this.dependenciaIds.includes(id));
          });
        } else {
          this.dependenciaTieneObservaciones = false;
        }
      }
    } catch (error) {
      console.error('Error al cargar datos del auditado:', error);
    }
  }

  private async aceptarInformeAuditado(): Promise<void> {
    const confirmado = await this.alertService.showConfirmAlert("¿Está seguro(a) de aceptar el informe preliminar?");
    if (!confirmado.value) return;

    if (!this.informeId || !this.informeData) {
      this.alertService.showErrorAlert("No se pudo cargar la información del informe.");
      return;
    }

    const decididas: number[] = [...(this.informeData?.dependencias_decididas ?? [])];
    for (const depId of this.dependenciaIds) {
      if (!decididas.includes(depId)) decididas.push(depId);
    }

    try {
      await firstValueFrom(
        this.planAuditoriaService.put(`informe/${this.informeId}`, { ...this.informeData, dependencias_decididas: decididas })
      );
      this.informeData = { ...this.informeData, dependencias_decididas: decididas };
    } catch {
      this.alertService.showErrorAlert("Error al registrar la decisión.");
      return;
    }

    const todasDecidieron = decididas.length >= this.datosDependencias.length && this.datosDependencias.length > 0;

    if (!todasDecidieron) {
      try {
        await firstValueFrom(
          this.planAuditoriaService.post('auditoria-estado', this.construirObjetoAuditoriaEstado(
            environment.AUDITORIA_ESTADO.EJECUCION.APROBADO_PREINFORME_AUDITADO
          ))
        );
        await firstValueFrom(
          this.planAuditoriaService.post('auditoria-estado', this.construirObjetoAuditoriaEstado(
            environment.AUDITORIA_ESTADO.EJECUCION.REVISION_PREINFORME_AUDITADO
          ))
        );
      } catch {
        this.alertService.showErrorAlert("Error al registrar el estado.");
        return;
      }
      this.alertService.showSuccessAlert("Decisión registrada. Esperando a las demás dependencias.", "Informe aceptado");
      this.router.navigate([`/ejecucion/auditorias-internas/`]);
      return;
    }

    // Todas decidieron: verificar si hay observaciones para el estado agregado
    let tieneObservaciones = false;
    try {
      const hallazgosRes: any = await firstValueFrom(
        this.planAuditoriaService.get(`hallazgo?query=informe_id:${this.informeId}&limit=0`)
      );
      const hallazgosIds = (hallazgosRes?.Data ?? []).map((h: any) => h._id);
      if (hallazgosIds.length) {
        const obsRes: any = await firstValueFrom(
          this.planAuditoriaService.get(`observacion?query=hallazgo_id__in:${hallazgosIds.join('|')},activo:true&limit=1`)
        );
        tieneObservaciones = (obsRes?.Data?.length ?? 0) > 0;
      }
    } catch { }

    const estadoAgregado = tieneObservaciones
      ? environment.AUDITORIA_ESTADO.EJECUCION.OBSERVACIONES_PREINFORME_AUDITADO
      : environment.AUDITORIA_ESTADO.EJECUCION.APROBADO_PREINFORME_AUDITADO;

    try {
      await firstValueFrom(
        this.planAuditoriaService.post('auditoria-estado', this.construirObjetoAuditoriaEstado(estadoAgregado))
      );
      await firstValueFrom(
        this.planAuditoriaService.post('auditoria-estado', this.construirObjetoAuditoriaEstado(
          environment.AUDITORIA_ESTADO.EJECUCION.CREANDO_INFORME_FINAL
        ))
      );
    } catch {
      this.alertService.showErrorAlert("Error al registrar el estado de la auditoría.");
      return;
    }

    const mensaje = tieneObservaciones
      ? "El informe pasa a la etapa final. Existen observaciones de otras dependencias."
      : "El informe fue aceptado. Pasando a la etapa de informe final.";
    this.alertService.showSuccessAlert(mensaje, "Completado");
    this.router.navigate([`/ejecucion/auditorias-internas/`]);
  }

  private configurarRevisionSegunEstado(): void {
    if (this.estadoAuditoriaId >= environment.AUDITORIA_ESTADO.EJECUCION.CREANDO_INFORME_FINAL) {
      this.rolesAprobacion = {
        [environment.ROL.JEFE]: configJefeFinal,
      };
      return;
    }

    this.rolesAprobacion = {
      [environment.ROL.JEFE]: configJefe,
      [environment.ROL.JEFE_DEPENDENCIA]: configAuditado,
      [environment.ROL.ASISTENTE_DEPENDENCIA]: configAuditado,
    };
  }

  mostrarAcciones(): boolean {
    const condicionesVisibilidad: { [key: string]: number[] } = this.estadoAuditoriaId >= environment.AUDITORIA_ESTADO.EJECUCION.CREANDO_INFORME_FINAL
      ? {
        [environment.ROL.JEFE]: [environment.AUDITORIA_ESTADO.EJECUCION.REVISION_INFORME_FINAL_JEFE],
      }
      : {
        [environment.ROL.JEFE]: [environment.AUDITORIA_ESTADO.EJECUCION.REVISION_PREINFORME_JEFE],
        [environment.ROL.JEFE_DEPENDENCIA]: [environment.AUDITORIA_ESTADO.EJECUCION.REVISION_PREINFORME_AUDITADO],
        [environment.ROL.ASISTENTE_DEPENDENCIA]: [environment.AUDITORIA_ESTADO.EJECUCION.REVISION_PREINFORME_AUDITADO],
      };
    return condicionesVisibilidad[this.role!]?.includes(this.estadoAuditoriaId) || false;
  }

  async descargarTodo() {
    try {
      await this.descargaService.descargarMultiplesArchivos(this.documentos, "documentos.zip");
    } catch (error) {
      console.error("Error al crear el archivo ZIP:", error);
      this.alertService.showErrorAlert(DescargaService.mensajeError(error, "No se pudieron descargar los documentos."));
    }
  }
}
