import { Injectable } from "@angular/core";
import { EMPTY, Observable, forkJoin, from, of, throwError } from "rxjs";
import { switchMap, catchError, map } from "rxjs/operators";
import { ImplicitAutenticationService } from "src/app/core/services/implicit_autentication.service";
import {
  TercerosCrudService,
  TERCERO_ID_POR_DOCUMENTO_ENDPOINT,
} from "src/app/core/services/terceros-crud.service";
import { DestinatariosEmail } from "./notificaciones.service";
import { environment as env } from "src/environments/environment";

export interface TerceroIdentification {
  Id: number;
  NombreCompleto: string;
  UsuarioWSO2: string;
  PrimerNombre?: string | null;
  SegundoNombre?: string | null;
  PrimerApellido?: string | null;
  SegundoApellido?: string | null;
}

export interface TerceroResponse {
  Identificacion: {
    Numero: string;
    DigitoVerificacion: number;
    TipoDocumentoId: { Id?: number; Nombre?: string; CodigoAbreviacion?: string };
  },
  Tercero: TerceroIdentification;
};

export interface VinculacionResponse {
  Id: number;
  CargoId: number;
  DependenciaId: number;
  TerceroPrincipalId: TerceroIdentification;
};

/**
 * This service provides methods to interact with the TERCEROS_SERVICE API,
 * specifically for retrieving identification data of third parties.
 */
@Injectable({
  providedIn: "root",
})
export class TercerosService {

  constructor(
    private readonly tercerosCrudService: TercerosCrudService,
    private readonly implicitAutenticationService: ImplicitAutenticationService
  ) {}

  /**
   * Retrieve the tercero {@link TerceroIdentification} of the currently authenticated user
   * based on their identification document.
   * 
   * Note: This method assumes that the first Tercero returned by the server is the correct one.
   * @returns {Observable<TerceroIdentification>} An Observable containing the Tercero identification data or {@link EMPTY} if not found.
   * @throws Will throw an error if the user is not authenticated.
   * @throws Will throw an error if the server response is malformed.
   */
  public getAuthenticatedUserTerceroIdentification(): Observable<TerceroIdentification> {
    return this.getAuthenticatedUserTerceroResponse().pipe(
      map((response: TerceroResponse) => response.Tercero)
    );
  }

  /**
   * Retrieve the full {@link TerceroResponse} of the currently authenticated user,
   * including the identification document (number and type) along with the Tercero data.
   * @returns {Observable<TerceroResponse>} An Observable containing the Tercero response or {@link EMPTY} if not found.
   * @throws Will throw an error if the user is not authenticated.
   * @throws Will throw an error if the server response is malformed.
   */
  public getAuthenticatedUserTerceroResponse(): Observable<TerceroResponse> {
    return from(this.implicitAutenticationService.getDocument()).pipe(

      // Fetch the tercero ID using the user's document
      switchMap((documento: any) => {
        if (!documento)
          return throwError(() => new Error("Usuario no autenticado"));

        console.debug("Fetching tercero for document:", documento);
        const idEndpoint = `${TERCERO_ID_POR_DOCUMENTO_ENDPOINT}?documento=${documento}`;
        return this.tercerosCrudService.get(idEndpoint);
      }),

      // Extract the TerceroResponse from the response.
      // Expecting the first Tercero to be the correct one.
      switchMap((response: Array<TerceroResponse>) => {
        console.debug("Tercero data retrieved:", response);
        if (!response)
          return EMPTY;

        if (!Array.isArray(response))
          return throwError(() => new Error("Respuesta del servidor malformada"));

        if (response.length === 0)
          return EMPTY;

        if (!response[0].Tercero)
          return throwError(() => new Error("Respuesta del servidor malformada"));

        return of(response[0]);
      }),

      catchError(err => throwError(() => err))
    );
  }

  /**
   * Retrieve a Tercero by their ID, including UsuarioWSO2 (email).
   * Primarily used to obtain the email of a specific user (e.g. plan creator)
   * when they are not the authenticated user.
   * @param {number} id The Tercero ID (e.g. creado_por_id from plan-auditoria).
   * @returns {Observable<any>} An Observable containing the full Tercero data including UsuarioWSO2.
   */
  public getTerceroById(id: number): Observable<any> {
    return this.tercerosCrudService.get(`tercero/${id}`);
  }

  /**
   * Combines dynamic recipient emails with those defined in the environment,
   * avoiding duplicates across all address types.
   * 
   * The dynamic addresses go to ToAddresses (primary recipients),
   * while the environment addresses are used as CC and BCC (monitoring/testing).
   * @param {string[]} toAddresses Dynamic recipient emails obtained from Terceros API.
   * @param {DestinatariosEmail} envDestinatarios Environment-defined recipients for CC and BCC.
   * @returns {DestinatariosEmail} Combined recipients without duplicates.
   */
  public combinarDestinatarios(
    toAddresses: string[],
    envDestinatarios: DestinatariosEmail
  ): DestinatariosEmail {
    return {
      ToAddresses: [...new Set([
        ...toAddresses,
        ...(envDestinatarios.ToAddresses ?? []),
      ])],
      CcAddresses: [...new Set([
        ...(envDestinatarios.CcAddresses ?? []),
      ])],
      BccAddresses: [...new Set([
        ...(envDestinatarios.BccAddresses ?? []),
      ])],
    };
  }

  /**
   * Retrieve active vinculaciones (job positions) for a given Tercero ID in most recent to least recent order.
   * @param id The ID of the Tercero for which to retrieve vinculaciones.
   * @returns An Observable containing an array of VinculacionResponse objects representing the active vinculaciones of the Tercero.
   */
  public getVinculacionByTerceroId(id: number): Observable<VinculacionResponse[]> {
    let url = "vinculacion?sortby=Id&order=desc&limit=0"; // Get all vinculaciones sorted by most recent (Id desc)
    url += `&query=TerceroPrincipalId.Id:${id},Activo:true`; // Filter by Tercero ID and only active vinculaciones

    return this.tercerosCrudService.get(url);
  }

  
  /**
   * Retrieve the TerceroIdentification of the Jefe OCI, which is needed for email notifications.
   * @returns {Observable<TerceroIdentification>} An Observable containing the Jefe OCI's Tercero identification data.
   */
  public getJefeOCI(): Observable<TerceroIdentification> {
    const url = `vinculacion?limit=0&order=desc&sortby=Id&query=Activo:true,DependenciaId:${env.DEPENDENCIA_OCI_ID},CargoId:${env.CARGO.JEFE_DEPENDENCIA_ID}`;
    return this.tercerosCrudService.get(url).pipe(
      switchMap((response: VinculacionResponse[]) => of(response[0])),
      switchMap((vinculacion: VinculacionResponse) => of(vinculacion.TerceroPrincipalId)),
    );
  }

  /**
   * Correos del jefe y del asistente vigentes de una dependencia (vinculaciones activas con esos cargos).
   * Sirve para avisar a una dependencia que no figura entre las de la auditoría (p. ej. la de apoyo o la destino de una remisión).
   * @param {number} dependenciaId Id de la dependencia en Oikos.
   * @returns {Observable<string[]>} Correos sin vacíos ni repetidos; vacío si la consulta falla.
   */
  public getCorreosDependencia(dependenciaId: number): Observable<string[]> {
    const porCargo = (cargoId: number): Observable<VinculacionResponse[]> =>
      this.tercerosCrudService
        .get(`vinculacion?limit=0&order=desc&sortby=Id&query=Activo:true,DependenciaId:${dependenciaId},CargoId:${cargoId}`)
        .pipe(catchError(() => of([] as VinculacionResponse[])));

    return forkJoin([porCargo(env.CARGO.JEFE_DEPENDENCIA_ID), porCargo(env.CARGO.ASISTENTE_DEPENDENCIA_ID)]).pipe(
      map(([jefes, asistentes]) => [
        ...new Set(
          [...(jefes ?? []), ...(asistentes ?? [])]
            .map((v) => v?.TerceroPrincipalId?.UsuarioWSO2)
            .filter((correo): correo is string => !!correo && correo.includes("@"))
        ),
      ]),
    );
  }

}
