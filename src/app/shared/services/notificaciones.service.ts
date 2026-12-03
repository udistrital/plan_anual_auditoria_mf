import { Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import {
  NotificacionesMidService,
  TEMPLATED_EMAIL_ENDPOINT,
  PLANTILLA_SOLICITUD_NOMBRE,
  PLANTILLA_RECHAZO_NOMBRE,
  PLANTILLA_CARTA_REPRESENTACION_NOMBRE,
} from '../../core/services/notificaciones-mid.service';
import { environment } from '../../../environments/environment';


/**
 * Data structure for the body of a templated email request.
 * It includes the sender's email, the template name, and the list of recipients.
 * Each recipient can have their own set of template data for personalization and
 * a list of email addresses to send the email to.
 */
interface CuerpoTemplatedEmail {
  /** Sender email address */
  Source: string;
  /**
   * Name of the template for the email
   * (e.g., {@link PLANTILLA_SOLICITUD_NOMBRE}
   * or {@link PLANTILLA_RECHAZO_NOMBRE})
   */
  Template: string;
  /**
   * Data structure for email recipients and template data.
   * It relates template placeholders with their corresponding values and
   * to a group of recipient email addresses.
   */
  Destinations: [
    {
      /** Data structure for email recipient addresses */
      Destination: DestinatariosEmail;
      /** Data for replacing placeholders in the email template */
      ReplacementTemplateData: VariablesSolicitud | VariablesRechazo | VariablesCartaRepresentacion | VariablesPlantilla;
      // TODO: Attatchments member for the email
    }
  ]
}

/**
 * Data structure for email recipient addresses.
 * It includes arrays for To, CC, and BCC email addresses.  
 */
export interface DestinatariosEmail {
  /** Array of email addresses to send the email to */
  ToAddresses: string[];
  /** Array of email addresses to send a carbon copy (CC) of the email */
  CcAddresses?: string[];
  /** Array of email addresses to send a blind carbon copy (BCC) of the email */
  BccAddresses?: string[];
}

/** Data structure for the variables used in the request notification email template. */
export interface VariablesSolicitud {
  /** Title of the request, usually it includes the the request type and audit process name */
  titulo_solicitud: string;
  /** Type of the request (e.g., approval, rejection, etc.). It can be a list separated by commas */
  tipo_solicitud: string;
  /** Name of the document related to the request */
  nombre_documento: string;
  /** Validity year of the document or request */
  vigencia: string;
  /** Role of the sender */
  rol_remitente: string;
  /** Name of the sender */
  nombre_remitente: string;
  /** Date the request was sent */
  fecha_envio: string;
}

/** Data structure for the variables used in the rejection notification email template. */
export interface VariablesRechazo {
  /** Title of the rejection, usually it includes the audit process name */
  titulo_rechazo: string;
  /** Name of the document related to the request */
  nombre_documento: string;
  /** Validity year of the document or request */
  vigencia: string;
  /** Reason(s) for the rejection */
  motivo_rechazo: string;
  /** Role of the sender */
  rol_remitente: string;
  /** Name of the sender */
  nombre_remitente: string;
  /** Date the rejection was sent */
  fecha_envio: string;
}

/** Variables de una plantilla propia (p. ej. `SISIFO_PM_*`): los nombres los define cada plantilla. */
export type VariablesPlantilla = Record<string, string>;

export interface VariablesCartaRepresentacion {
  /**Dependencia auditada que firmó */
  dependencia: string;
  /**Tipo de auditoría interna */
  tipo_auditoria: string;
  /** Año de vigencia */
  vigencia: string;
  /** Auditado que envia */
  nombre_quien_envia: string;
  /** fecha de envio */
  fecha_envio: string;
}


/**
 * This service is responsible for sending notification emails
 * related to requests and rejections using the NotificacionesMidService.
 */
@Injectable({
  providedIn: 'root'
})
export class NotificacionesService {

  constructor(private readonly notificacionesMidService: NotificacionesMidService) {}

  private readonly notificacionesHabilitadas: boolean = environment['NOTIFICACIONES_HABILITADAS'] ?? true;
  /** Sender email address used for notifications */
  /** Con correos aquí, todo envío va solo a ellos (ver `NOTIFICACIONES_DESTINATARIOS_DE_PRUEBA` en `environment`). */
  private readonly configuradosDePrueba: unknown[] = environment['NOTIFICACIONES_DESTINATARIOS_DE_PRUEBA'] ?? [];

  private readonly destinatariosDePrueba: string[] = this.configuradosDePrueba.filter(
    (c): c is string => typeof c === 'string' && c.trim().includes('@')
  ).map((c) => c.trim());

  private readonly remitenteEmail: string = environment['ORIGEN_CORREO_NOTIFICACIONES'];

  /**
   * Send a notification email for a request using the NOTIFICACIONES_MID_SERVICE.
   * @param {DestinatariosEmail} destinatarios List of email recipients (To, CC, BCC).
   * @param {VariablesSolicitud} variables Variables to replace in the request email template.
   * @returns {Observable<any>} An Observable containing the response from the email service.
   */
  public enviarNotificacionSolicitud(
    destinatarios: DestinatariosEmail,
    variables: VariablesSolicitud
  ): Observable<any> {
    const cuerpo: CuerpoTemplatedEmail = {
      Source: this.remitenteEmail,
      Template: PLANTILLA_SOLICITUD_NOMBRE,
      Destinations: [
        {
          Destination: destinatarios,
          ReplacementTemplateData: variables
        }
      ]
    };

    if (!this.notificacionesHabilitadas) {
      console.log('[Notificaciones] DESHABILITADAS - enviarNotificacionSolicitud payload:', cuerpo);
      return new Observable(o => o.complete());
    }

    return this.enviarCuerpo(cuerpo);
  }

  /**
   * Send a notification email for a rejection using the NOTIFICACIONES_MID_SERVICE.
   * @param {DestinatariosEmail} destinatarios List of email recipients (To, CC, BCC).
   * @param {VariablesRechazo} variables Variables to replace in the rejection email template.
   * @return {Observable<any>} An Observable containing the response from the email service.
   */
  public enviarNotificacionRechazo(
    destinatarios: DestinatariosEmail,
    variables: VariablesRechazo
  ): Observable<any> {
    const cuerpo: CuerpoTemplatedEmail = {
      Source: this.remitenteEmail,
      Template: PLANTILLA_RECHAZO_NOMBRE,
      Destinations: [
        {
          Destination: destinatarios,
          ReplacementTemplateData: variables
        }
      ]
    };

    if (!this.notificacionesHabilitadas) {
      console.log('[Notificaciones] DESHABILITADAS - enviarNotificacionRechazo payload:', cuerpo);
      return new Observable(o => o.complete());
    }

    return this.enviarCuerpo(cuerpo);
  }

  /**
   * Send a notification email for carta de representacion using the NOTIFICACIONES_MID_SERVICE.
   * @param {DestinatariosEmail} destinatarios List of email recipients (To, CC, BCC).
   * @param {VariablesCartaRepresentacion} variables Variables to replace in the carta representacion email template.
   * @returns {Observable<any>} An Observable containing the response from the email service.
   */
  public enviarNotificacionCartaRepresentacion(
    destinatarios: DestinatariosEmail,
    variables: VariablesCartaRepresentacion
  ): Observable<any> {
    const cuerpo: CuerpoTemplatedEmail = {
      Source: this.remitenteEmail,
      Template: PLANTILLA_CARTA_REPRESENTACION_NOMBRE,
      Destinations: [
        {
          Destination: destinatarios,
          ReplacementTemplateData: variables
        }
      ]
    };

    if (!this.notificacionesHabilitadas) {
      console.log('[Notificaciones] DESHABILITADAS - enviarNotificacionCartaRepresentacion payload:', cuerpo);
      return new Observable(o => o.complete());
    }

    return this.enviarCuerpo(cuerpo);
  }

  /**
   * Envía un correo con una plantilla propia identificada por su nombre en SES (p. ej. `SISIFO_PM_PLAN_APROBADO`).
   * Con las notificaciones deshabilitadas no envía nada y deja el payload en consola.
   * @param {DestinatariosEmail} destinatarios Destinatarios (To, CC, BCC).
   * @param {string} plantilla Nombre de la plantilla registrada en SES.
   * @param {VariablesPlantilla} variables Valores de las variables de la plantilla.
   * @returns {Observable<any>} Respuesta del servicio de correo.
   */
  public enviarNotificacionPlantilla(
    destinatarios: DestinatariosEmail,
    plantilla: string,
    variables: VariablesPlantilla
  ): Observable<any> {
    const cuerpo: CuerpoTemplatedEmail = {
      Source: this.remitenteEmail,
      Template: plantilla,
      Destinations: [
        {
          Destination: destinatarios,
          ReplacementTemplateData: variables
        }
      ]
    };

    if (!this.notificacionesHabilitadas) {
      console.log('[Notificaciones] DESHABILITADAS - enviarNotificacionPlantilla payload:', cuerpo);
      return new Observable(o => o.complete());
    }

    return this.enviarCuerpo(cuerpo);
  }

  /**
   * Único punto de salida de los correos. Si hay destinatarios de prueba, reemplaza To, CC y BCC de cada destino para que
   * ningún tercero reciba nada (los datos de la plantilla no cambian).
   */
  private enviarCuerpo(cuerpo: CuerpoTemplatedEmail): Observable<any> {
    // Falla cerrado: si se configuró algo pero ningún valor es un correo, no se envía (jamás a los destinatarios reales)
    if (this.configuradosDePrueba.length > 0 && this.destinatariosDePrueba.length === 0) {
      console.error('[Notificaciones] NOTIFICACIONES_DESTINATARIOS_DE_PRUEBA no tiene ningún correo válido: no se envía.');
      return new Observable(o => o.complete());
    }
    if (this.destinatariosDePrueba.length > 0) {
      cuerpo.Destinations[0].Destination = { ToAddresses: [...this.destinatariosDePrueba], CcAddresses: [], BccAddresses: [] };
    }
    return this.notificacionesMidService.post(TEMPLATED_EMAIL_ENDPOINT, cuerpo);
  }

}
