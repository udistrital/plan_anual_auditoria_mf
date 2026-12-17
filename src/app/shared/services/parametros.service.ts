import { Injectable } from "@angular/core";
import { Observable, of, throwError } from "rxjs";
import { map, catchError, shareReplay } from "rxjs/operators";
import { ParametrosService } from "../../core/services/parametros.service";
import { environment } from "src/environments/environment";

export interface Parametro {
  Id: number;
  Nombre: string;
}

/**
 * This service provides methods to interact with the TERCEROS_SERVICE API,
 * specifically for retrieving identification data of third parties.
 */
@Injectable({
  providedIn: "root",
})
export class ParametrosUtilsService {

  /** El Id del tipo de evaluación externa no cambia durante la sesión: se resuelve una sola vez. */
  private tipoEvaluacionExternaId$?: Observable<number>;

  constructor(
    private readonly parametrosService: ParametrosService
  ) {}

  /**
   * Resuelve el Id del parámetro "Auditoría Externa" (tipo de evaluación) desde Parámetros, igual
   * que el MID resuelve la fuente del plan: se consulta el parámetro por su CodigoAbreviacion dentro
   * del TipoParametro de tipo de evaluación. Si el código no da resultado, se intenta por nombre; si
   * nada responde, cae al Id fijo del ambiente (respaldo). El resultado se memoriza con shareReplay.
   */
  public getTipoEvaluacionExternaId(): Observable<number> {
    if (!this.tipoEvaluacionExternaId$) {
      const tipoParametroId = environment.TIPO_EVALUACION.TIPO_PARAMETRO_ID;
      const codigo = environment.TIPO_EVALUACION.AUDITORIA_EXTERNA_CODIGO;
      const nombre = environment.TIPO_EVALUACION.AUDITORIA_EXTERNA_NOMBRE;
      const respaldo = environment.TIPO_EVALUACION.AUDITORIA_EXTERNA_ID;

      // Modo pruebas: mientras el parámetro "Auditoría Externa" no exista, el respaldo es 0 y ese 0
      // identifica a las externas (igual que en el MID). Se usa directo, sin consultar Parámetros,
      // para no tomar por error un parámetro homónimo con otro Id.
      if (!respaldo) {
        this.tipoEvaluacionExternaId$ = of(0).pipe(shareReplay(1));
        return this.tipoEvaluacionExternaId$;
      }

      const endpoint =
        `parametro?query=TipoParametroId:${tipoParametroId},Activo:true` +
        `&fields=Id,Nombre,CodigoAbreviacion&limit=0`;

      this.tipoEvaluacionExternaId$ = this.parametrosService.get(endpoint).pipe(
        map((res: any) => {
          const parametros: any[] = res?.Data ?? [];
          const porCodigo = parametros.find(
            (p) => this.normalizar(p?.CodigoAbreviacion) === this.normalizar(codigo),
          );
          if (porCodigo?.Id) return Number(porCodigo.Id);

          const porNombre = parametros.find(
            (p) => this.normalizar(p?.Nombre) === this.normalizar(nombre),
          );
          if (porNombre?.Id) return Number(porNombre.Id);

          // Último recurso: el Id configurado del ambiente.
          return respaldo;
        }),
        catchError((err) => {
          console.error("Error resolviendo el tipo de evaluación externa:", err);
          return of(respaldo);
        }),
        shareReplay(1),
      );
    }
    return this.tipoEvaluacionExternaId$;
  }

  /** Minúsculas, sin tildes ni espacios sobrantes, para comparar códigos y nombres de parámetros. */
  private normalizar(valor: unknown): string {
    return String(valor ?? "")
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .replace(/\s+/g, " ")
      .trim()
      .toLowerCase();
  }

  /**
   * Obtiene la lista de vigencias desde el servicio de parámetros.
   * @returns {Observable<any[]>} Observable con el arreglo de vigencias.
   */
   public getVigencias(): Observable<any[]> {
    const endpoint = `parametro?query=TipoParametroId:${environment.VIGENCIAS.TIPO_PARAMETRO_ID},Activo:true&fields=Id,Nombre&limit=0&sortby=nombre&order=desc`;
    
    return this.parametrosService.get(endpoint).pipe(
      map((res: any) => {
        // Validamos que la respuesta contenga Data
        if (res?.Data) {
          return res.Data;
        }
        return [];
      }),
      catchError(err => {
        console.error("Error cargando vigencias:", err);
        return throwError(() => new Error("No se pudieron cargar las vigencias"));
      })
    );
  }

  /**
   * Obtiene estados de auditoría filtrados por un rango de IDs.
   *
   * @param desdeId ID inicial del rango
   * @param hastaId ID final del rango
   * @returns Observable con los estados encontrados
   */
  public getFuentesPlanMejoramiento(): Observable<Parametro[]> {
    const endpoint = `parametro?query=TipoParametroId:${environment.PLAN_MEJORAMIENTO.FUENTES_TIPO_PARAMETRO_ID},Activo:true&fields=Id,Nombre&limit=0&sortby=Id&order=asc`;
    return this.parametrosService.get(endpoint).pipe(
      map((res: any) => res?.Data ?? []),
      catchError(err => {
        console.error('Error cargando fuentes del plan de mejoramiento:', err);
        return throwError(() => new Error('No se pudieron cargar las fuentes'));
      })
    );
  }

  public getEstadosAuditoria(
    desdeId: number = environment.AUDITORIA_ESTADO.PROGRAMACION.BORRADOR_ID,
    hastaId: number = environment.AUDITORIA_ESTADO.EJECUCION.POR_EJECUTAR
  ): Observable<Parametro[]> {
    const tipoParametroId = environment.AUDITORIA_ESTADO.TIPO_PARAMETRO_ID;
    let query = `TipoParametroId:${tipoParametroId},Activo:true`;

    // Agregar filtros por rango si existen
    if (desdeId !== undefined) {
      query += `,Id__gte:${desdeId}`;
    }

    if (hastaId !== undefined) {
      query += `,Id__lte:${hastaId}`;
    }

    const endpoint =
      `parametro?query=${query}&fields=Id,Nombre&limit=0&sortby=Id&order=asc`;

    return this.parametrosService.get(endpoint).pipe(
      map((res: any) => {
        if (res?.Data) {
          return res.Data.map((estado: any) => ({
            Id: estado.Id,
            Nombre: estado.Nombre,
          }));
        }

        return [];
      }),

      catchError((err) => {
        console.error("Error cargando estados de auditoría:", err);

        return throwError(
          () => new Error("No se pudieron cargar los estados de auditoría")
        );
      })
    );
  }

}
