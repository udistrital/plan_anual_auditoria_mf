import { Injectable } from "@angular/core";
import { Observable, of, throwError } from "rxjs";
import { catchError, map, switchMap } from "rxjs/operators";
import { PlanAnualAuditoriaService } from "./plan-anual-auditoria.service";
import { ConsultaEvidencias, rutaEvidencias } from "src/app/shared/utils/evidencias-consulta.util";

export type DocumentoReferenciaPdf = {
  _id?: string;
  referencia_id?: string;
  referencia_tipo?: string;
  nuxeo_id: number;
  nuxeo_enlace: string;
  tipo_id: number;
  fecha_creacion: string;
  nombre?: string;
  metadatos?: Record<string, any>;
  activo: boolean;
};

export interface ConsultaDocumentosReferenciaOptions {
  referenciaTipo?: string;
  tipo_id?: number;
  fields?: string;
  limit?: number;
  deduplicarPorTipo?: boolean;
  /** true para propagar el error en lugar de devolver un arreglo vacío (validaciones que no deben asumir "sin documentos") */
  propagarError?: boolean;
}

@Injectable({
  providedIn: "root",
})
export class ReferenciaPdfService {
  constructor(
    private readonly planAnualAuditoriaService: PlanAnualAuditoriaService
  ) { }

  guardarReferencia(
    nuxeoResponse: any, // Respuesta de Nuxeo
    referencia_tipo: string,
    referencia_id: string,
    tipo_id: number,
    metadatos?: Record<string, any>,
    nuevo: boolean = false,
    documentoIdActualizar?: string
  ): Observable<any> {
    const payload: DocumentoReferenciaPdf = {
      referencia_tipo: referencia_tipo,
      referencia_id: referencia_id,
      nuxeo_id: nuxeoResponse.Id,
      nuxeo_enlace: nuxeoResponse.Enlace,
      tipo_id: tipo_id,
      metadatos: metadatos ?? {},
      activo: true,
      fecha_creacion: new Date().toISOString(),
    };

    if (documentoIdActualizar) {
      return this.planAnualAuditoriaService.put(
        `documento/${documentoIdActualizar}`,
        payload
      );
    }

    const queryBase = `referencia_id:${referencia_id},tipo_id:${tipo_id}`;
    const dependenciaId = metadatos?.["dependencia_id"];
    const queryMetadatos =
      typeof dependenciaId === "number"
        ? `,metadatos.dependencia_id:${dependenciaId}<n>`
        : "";

    // Verificar si ya existe un registro para la referencia y metadatos (si aplica)
    return nuevo ? this.planAnualAuditoriaService.post(`documento`, payload)
      : this.planAnualAuditoriaService
        .get(`documento?query=${queryBase}${queryMetadatos}`)
        .pipe(
          switchMap((response) => {
            if (response?.Data?.length > 0) {
              const documentoId = response.Data[0]._id; // ID del documento existente
              console.log("actualizacion payload", payload);
              return this.planAnualAuditoriaService.put(
                `documento/${documentoId}`,
                payload
              );
            } else {
              return this.planAnualAuditoriaService.post(`documento`, payload);
            }
          })
        );
  }

  consultarDocumento(
    referenciaId: string,
    tipoId: number
  ): Observable<string> {
    return this.planAnualAuditoriaService
      .get(
        `documento?query=referencia_id:${referenciaId},tipo_id:${tipoId},activo:true&fields=nuxeo_enlace`
      )
      .pipe(
        map((response: any) => {
          if (response?.Data?.length > 0) {
            const firstItem = response.Data[0];
            if (firstItem.nuxeo_enlace) {
              return firstItem.nuxeo_enlace;
            }
          }
          throw new Error("No se encontró un enlace válido en la respuesta.");
        }),
        catchError((error) => {
          console.error("Error al consultar el documento:", error);
          return "";
        })
      );
  }

  consultarDocumentos(
    referenciaId: string,
    opciones: ConsultaDocumentosReferenciaOptions = {}
  ): Observable<DocumentoReferenciaPdf[]> {
    const limit = opciones.limit ?? 0;
    const tipo = opciones.tipo_id !== undefined ? `tipo_id:${opciones.tipo_id},` : "";
    const deduplicarPorTipo = opciones.deduplicarPorTipo ?? true;

    return this.planAnualAuditoriaService
      .get(
        `documento?query=referencia_id:${referenciaId},${tipo}activo:true&limit=${limit}`
      )
      .pipe(
        map((response: any) => {
          if (Array.isArray(response?.Data)) {
            const documentosValidos = response.Data.filter(
              (item: DocumentoReferenciaPdf) => item?.nuxeo_enlace && item?.tipo_id
            );

            if (tipo || !deduplicarPorTipo) {
              return documentosValidos;
            }

            return this.filtrarValidos(documentosValidos);
          }
          throw new Error("No se encontraron enlaces válidos en la respuesta.");
        }),
        catchError((error) => {
          console.error("Error al consultar los documentos:", error);
          if (opciones.propagarError) {
            return throwError(() => error);
          }
          return of([]); // Retorna un arreglo vacío en caso de error (of = observable)
        })
      );
  }

  /**
   * Una página de documentos de una referencia (#980: evidencias de avance). El filtro, el orden y la página los resuelve
   * el CRUD; `total` es el conteo de lo que coincide con el filtro. A diferencia de `consultarDocumentos`, un error se
   * propaga: no se debe confundir «falló la consulta» con «no hay documentos».
   */
  consultarDocumentosPaginados(
    referenciaId: string,
    tipoDocumentoId: number,
    consulta: ConsultaEvidencias = {}
  ): Observable<{ documentos: DocumentoReferenciaPdf[]; total: number }> {
    return this.planAnualAuditoriaService.get(rutaEvidencias(referenciaId, tipoDocumentoId, consulta)).pipe(
      map((response: any) => {
        if (!Array.isArray(response?.Data)) {
          throw new Error("La respuesta no trae la lista de documentos.");
        }
        const documentos = response.Data.filter(
          (item: DocumentoReferenciaPdf) => item?.nuxeo_enlace && item?.tipo_id
        );
        return { documentos, total: Number(response?.MetaData?.Count ?? documentos.length) };
      })
    );
  }

  // Filtra los documentos para quedarse solo con el más reciente por tipo_id,
  // usando también dependencia_id cuando está presente para no colapsar documentos
  // del mismo tipo que pertenecen a dependencias distintas (ej. cartas de representación).
  filtrarValidos(documentos: DocumentoReferenciaPdf[]): DocumentoReferenciaPdf[] {
    const mapaMaximos = new Map<string, DocumentoReferenciaPdf>();

    documentos = documentos.filter(
      (item: DocumentoReferenciaPdf) => item?.nuxeo_enlace && item?.tipo_id
    );

    for (const doc of documentos) {
      const dependenciaId = doc.metadatos?.['dependencia_id'];
      const clave = dependenciaId !== undefined ? `${doc.tipo_id}_${dependenciaId}` : String(doc.tipo_id);
      const existente = mapaMaximos.get(clave);

      if (!existente || doc.nuxeo_id > existente.nuxeo_id) {
        mapaMaximos.set(clave, doc);
      }
    }

    return Array.from(mapaMaximos.values());
  }
}
