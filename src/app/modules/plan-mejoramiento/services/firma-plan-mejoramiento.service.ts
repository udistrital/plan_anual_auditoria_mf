import { Injectable } from "@angular/core";
import { firstValueFrom, lastValueFrom, Observable } from "rxjs";
import { throwIfEmpty } from "rxjs/operators";
import { environment } from "src/environments/environment";
import { PlanAnualAuditoriaMid } from "src/app/core/services/plan-anual-auditoria-mid.service";
import { PlanAnualAuditoriaService } from "src/app/core/services/plan-anual-auditoria.service";
import { TercerosCrudService } from "src/app/core/services/terceros-crud.service";
import { NuxeoService } from "src/app/core/services/nuxeo.service";
import { FirmaElectronicaService, FirmanteDocumento } from "src/app/core/services/firma-electronica.service";
import { TercerosService } from "src/app/shared/services/terceros.service";
import { nombreTercero } from "src/app/shared/utils/nombre-completo.util";

/** Dependencia del plan en el resumen de confirmación y firma (#979) */
export interface DependenciaFirmaPlan {
  dependencia_id: number;
  nombre: string;
  acciones_lider: number;
  /** Auditorías externas: hallazgos asignados a la dependencia */
  hallazgos_asignados?: number;
  acciones_apoyo: number;
  /** Lidera acciones: debe confirmar */
  requerida: boolean;
  /** Firma el documento vigente (o lo firmará cuando se genere) */
  firmante: boolean;
  confirmacion: { usuario_id: number; usuario_rol?: string; fecha: string } | null;
  firma: { nombre: string; fecha: string } | null;
}

export interface TurnoPlan {
  operacion: "GENERAR" | "FIRMAR" | "ENVIAR";
  dependencia_id: number;
  dependencia_nombre: string;
  fecha_expiracion: string;
}

export interface ResumenFirmaPlan {
  plan_mejoramiento_id: string;
  /** Interna: confirmación y firma. Externa: confirmación y envío directo al auditor (#955) */
  tipo: "interna" | "externa";
  estado_id: number;
  fecha_apertura: string | null;
  fecha_fin: string | null;
  /** Último día permitido para la fecha fin (AAAA-MM-DD) */
  limite_fecha_fin: string | null;
  dependencias: DependenciaFirmaPlan[];
  firmantes: number[];
  documento: { _id: string; nuxeo_enlace: string; fecha_generacion: string | null; firmas: number } | null;
  turno: TurnoPlan | null;
  /** Lo que falta para generar el documento */
  pendientes_generar: string[];
}

/** Respuesta del MID al guardar una firma */
export interface ResultadoFirmaPlan {
  firmado: boolean;
  firmas_pendientes: number;
  enviado_auditor: boolean;
}

/**
 * Confirmación por dependencia y firma electrónica del Plan de Mejoramiento (#979).
 *
 * El MID valida quién puede hacer cada cosa y controla la concurrencia; aquí solo se llama al MID y se
 * firma el PDF con el servicio de firma electrónica. Para firmar: se toma el turno (el MID entrega el PDF
 * vigente y la etapa), se estampa la firma y se guarda condicionado a que el PDF no haya cambiado.
 */
@Injectable({ providedIn: "root" })
export class FirmaPlanMejoramientoService {
  constructor(
    private readonly mid: PlanAnualAuditoriaMid,
    private readonly crud: PlanAnualAuditoriaService,
    private readonly tercerosCrud: TercerosCrudService,
    private readonly terceros: TercerosService,
    private readonly nuxeo: NuxeoService,
    private readonly firmaElectronica: FirmaElectronicaService,
  ) {}

  resumen(planId: string): Observable<ResumenFirmaPlan> {
    return this.mid.get(`plan-mejoramiento/firmas/${planId}`);
  }

  confirmar(planId: string, dependenciaId: number, usuarioId: number, rol: string | null) {
    return this.mid.post(`plan-mejoramiento/confirmaciones/${planId}`, {
      dependencia_id: dependenciaId,
      usuario_id: usuarioId,
      usuario_rol: rol,
    }) as Observable<any> as Observable<{ confirmado: boolean; documento_generado: boolean; enviado_auditor: boolean; motivo?: string }>;
  }

  retirarConfirmacion(planId: string, dependenciaId: number, usuarioId: number, rol: string | null) {
    return this.mid.put(`plan-mejoramiento/confirmaciones-retiro/${planId}`, {
      dependencia_id: dependenciaId,
      usuario_id: usuarioId,
      usuario_rol: rol,
    });
  }

  /**
   * Antes de eliminar una acción o cambiar sus responsables: comprueba que el plan se pueda editar y quita
   * el check de las dependencias que lideran la acción y de las indicadas.
   */
  prepararEdicion(planId: string, cambios: { accion_mejora_id?: string; dependencia_ids?: number[] }) {
    return firstValueFrom(this.mid.post(`plan-mejoramiento/ediciones/${planId}`, cambios));
  }

  actualizarFechaFin(planId: string, fechaFin: string, usuarioId: number, rol: string | null) {
    return this.mid.put(`plan-mejoramiento/fechas-fin/${planId}`, {
      fecha_fin: fechaFin,
      usuario_id: usuarioId,
      usuario_rol: rol,
    }) as Observable<any> as Observable<{ fecha_fin: string | null }>;
  }

  /** Auditorías externas: reintenta el envío al auditor cuando todas confirmaron */
  enviarAlAuditor(planId: string, usuarioId: number, rol: string | null) {
    return this.mid.post(`plan-mejoramiento/envios/${planId}`, { usuario_id: usuarioId, usuario_rol: rol });
  }

  generarDocumento(planId: string, usuarioId: number, rol: string | null, dependenciaId?: number) {
    return this.mid.post(`plan-mejoramiento/documentos/${planId}`, {
      usuario_id: usuarioId,
      usuario_rol: rol,
      dependencia_id: dependenciaId,
    });
  }

  reabrir(planId: string, dependenciaId: number, usuarioId: number, observacion: string) {
    return this.mid.post(`plan-mejoramiento/reaperturas/${planId}`, {
      dependencia_id: dependenciaId,
      usuario_id: usuarioId,
      usuario_rol: environment.ROL.JEFE_DEPENDENCIA,
      observacion,
    });
  }

  /**
   * Auditorías externas (#955): una acción no conforme devuelve el plan. Solo pierden el check las dependencias
   * asignadas a su hallazgo y las que lideran la acción.
   */
  devolverPorAccion(planId: string, accionId: string, usuarioId: number, rol: string | null, observacion: string) {
    return this.mid.post(`plan-mejoramiento/devoluciones-accion/${planId}`, {
      accion_mejora_id: accionId,
      usuario_id: usuarioId,
      usuario_rol: rol,
      observacion,
    }) as Observable<any> as Observable<{ estado_id: number; confirmaciones_retiradas: number[] }>;
  }

  devolver(planId: string, usuarioId: number, rol: string | null, observacion: string) {
    return this.mid.post(`plan-mejoramiento/devoluciones/${planId}`, {
      usuario_id: usuarioId,
      usuario_rol: rol,
      observacion,
    });
  }

  /** PDF vigente del plan en base64, o "" si el gestor documental no lo entrega */
  obtenerDocumento(nuxeoEnlace: string): Promise<string> {
    return this.nuxeo.obtenerPorUUID(nuxeoEnlace);
  }

  /**
   * Firma el documento vigente como jefe de la dependencia. `fechaGeneracion` es la del PDF que la persona
   * vio: si el plan cambió desde entonces, el MID rechaza el turno y no se firma.
   */
  async firmar(
    planId: string,
    dependenciaId: number,
    dependenciaNombre: string,
    usuarioId: number,
    fechaGeneracion: string | null,
  ): Promise<ResultadoFirmaPlan> {
    const turno: any = await firstValueFrom(
      this.mid.post(`plan-mejoramiento/turnos-firma/${planId}`, {
        dependencia_id: dependenciaId,
        usuario_id: usuarioId,
        fecha_generacion: fechaGeneracion ?? undefined,
      }),
    );

    try {
      const base64 = await this.nuxeo.obtenerPorUUID(turno.documento.nuxeo_enlace);
      if (!base64) throw new Error("No se pudo obtener el documento del plan.");

      const firmante = await this.firmanteActual(dependenciaNombre);
      const respuesta: any = await lastValueFrom(
        this.firmaElectronica.firmar([
          {
            IdTipoDocumento: environment.TIPO_DOCUMENTO.PLAN_MEJORAMIENTO,
            nombre: `Plan_Mejoramiento_Firmado_${planId}`,
            descripcion: "Plan de mejoramiento firmado electrónicamente por las dependencias",
            etapa_firma: turno.etapa_firma,
            // La última etapa registra a todos los firmantes, no solo al actual
            metadatos: {
              plan_mejoramiento_id: planId,
              firmantes: [...(turno.firmantes_previos ?? []), firmante],
              representantes: [],
            },
            firmantes: [firmante],
            representantes: [],
            file: base64,
          },
        ]),
      );
      const firmado = Array.isArray(respuesta?.res) ? respuesta.res[0] : respuesta?.res;
      if (!firmado?.Id || !firmado?.Enlace) {
        throw new Error("Respuesta inválida del servicio de firma electrónica.");
      }

      return await firstValueFrom<ResultadoFirmaPlan>(
        this.mid.put(`plan-mejoramiento/firmas/${planId}`, {
          token: turno.token,
          dependencia_id: dependenciaId,
          usuario_id: usuarioId,
          nuxeo_enlace_base: turno.documento.nuxeo_enlace,
          nuxeo_id: firmado.Id,
          nuxeo_enlace: firmado.Enlace,
          firmante,
        }) as Observable<any>,
      );
    } catch (error) {
      // Si la firma no se guardó, el turno se libera para no hacer esperar a las demás dependencias
      await firstValueFrom(
        this.mid.put(`plan-mejoramiento/turnos-firma-liberacion/${planId}`, { token: turno.token }),
      ).catch(() => undefined);
      throw error;
    }
  }

  /**
   * Dependencias del usuario según su rol: jefe o asistente por su vinculación, ejecutor por sus
   * asignaciones vigentes. Sirve para mostrar solo sus botones; el MID vuelve a validar.
   */
  async dependenciasDelUsuario(usuarioId: number, rol: string | null): Promise<number[]> {
    const ids = (lista: any[], campo: string) => [
      ...new Set((lista ?? []).map((v) => Number(v?.[campo])).filter((id) => Number.isSafeInteger(id) && id > 0)),
    ];
    try {
      if (rol === environment.ROL.EJECUTOR) {
        const res: any = await firstValueFrom(
          this.crud.get(
            `ejecutor-dependencia?query=usuario_id:${usuarioId},actual:true,activo:true&fields=dependencia_id&limit=0`,
          ),
        );
        return ids(res?.Data, "dependencia_id");
      }
      const cargoId =
        rol === environment.ROL.JEFE_DEPENDENCIA
          ? environment.CARGO.JEFE_DEPENDENCIA_ID
          : rol === environment.ROL.ASISTENTE_DEPENDENCIA
            ? environment.CARGO.ASISTENTE_DEPENDENCIA_ID
            : null;
      if (cargoId === null) return [];
      const res: any = await firstValueFrom(
        this.tercerosCrud.get(
          `vinculacion?query=TerceroPrincipalId:${usuarioId},Activo:true,CargoId:${cargoId}&fields=DependenciaId&limit=0`,
        ),
      );
      return ids(res, "DependenciaId");
    } catch {
      return [];
    }
  }

  /** Mensaje del MID para un error, o el indicado por defecto */
  mensajeError(error: any, porDefecto: string): string {
    const mensaje = error?.error?.message;
    if (Array.isArray(mensaje)) return mensaje.join(" ");
    if (typeof mensaje === "string" && mensaje) return mensaje;
    return error instanceof Error && error.message ? error.message : porDefecto;
  }

  private async firmanteActual(dependenciaNombre: string): Promise<FirmanteDocumento> {
    const firmante: any = await firstValueFrom(
      this.terceros
        .getAuthenticatedUserTerceroResponse()
        .pipe(throwIfEmpty(() => new Error("No se encontró la información del firmante."))),
    );
    return {
      nombre: nombreTercero(firmante.Tercero),
      cargo: "Jefe de Dependencia",
      oficina: dependenciaNombre,
      tipoId: firmante.Identificacion?.TipoDocumentoId?.CodigoAbreviacion ?? "CC",
      identificacion: firmante.Identificacion?.Numero,
    };
  }
}
