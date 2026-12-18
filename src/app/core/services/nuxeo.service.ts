import { Injectable } from "@angular/core";
import { GestorDocumentalService } from "./gestor-documental.service";
import { lastValueFrom, forkJoin, from, Observable } from "rxjs";
import { map, catchError, mergeMap } from "rxjs/operators";

@Injectable({
  providedIn: "root",
})
export class NuxeoService {
  constructor(private readonly gestorDocumentalService: GestorDocumentalService) {}

  obtenerUrlFile(base64: any, minetype: any) {
    return new Promise<string>((resolve, reject) => {
      const url = `data:${minetype};base64,${base64}`;
      fetch(url)
        .then((res) => res.blob())
        .then((blob) => {
          const file = new File([blob], "File name", { type: minetype });
          const url = URL.createObjectURL(file);
          resolve(url);
        });
    });
  }

  fileABase64(file: any) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.readAsDataURL(file);
      reader.onload = () => {
        const result = reader.result!;
        let encoded = (result as string).replace(/^data:(.*,)?/, "");
        if (encoded.length % 4 > 0) {
          encoded += "=".repeat(4 - (encoded.length % 4));
        }
        resolve(encoded);
      };
      reader.onerror = (error) => {
        const err = new Error(error.type, { cause: error });
        reject(err);
      }
    });
  }

  guardarArchivos(files: any[]): Observable<any[]> {
    if (!Array.isArray(files) || files.length === 0) {
      return from([[] as any[]]);
    }

    return forkJoin(files.map((file) => from(this.obtenerArchivoEnBase64(file)))).pipe(
      catchError((error) => {
        console.error("Error al convertir archivos a base64:", error);
        throw error;
      }),
      mergeMap((fileDatas: string[]) => {
        const sendFileData = files.map((file, i) => ({
          IdTipoDocumento: file.IdTipoDocumento,
          nombre: (file.nombre ?? '').replace(/[.]/g),
          metadatos: file.metadatos ? file.metadatos : {},
          descripcion: file.descripcion ? file.descripcion : "",
          file: fileDatas[i],
        }));

        return this.gestorDocumentalService
          .postAny("document/uploadAnyFormat", sendFileData)
          .pipe(
            map((response: any) => {
              if (Array.isArray(response?.res)) {
                return response.res.map((item: any) => ({ ...response, res: item }));
              }
              return [response];
            }),
            catchError((error) => {
              console.error("Error al guardar archivos:", error);
              throw error;
            })
          );
      })
    );
  }

  /**
   * Sube UN archivo al gestor documental conservando el nombre tal cual (con su extensión) y devuelve el `res`
   * del gestor (`{ Id, Enlace, ... }`). Se usa en las evidencias de avance (#980), que se suben de a un archivo por
   * petición: el gestor procesa los archivos en serie y cada petición debe terminar antes de su límite de tiempo.
   * `guardarArchivos` no sirve aquí porque su `replace(/[.]/g)` altera el nombre.
   */
  guardarArchivo(archivo: {
    IdTipoDocumento: number;
    nombre: string;
    descripcion?: string;
    metadatos?: Record<string, any>;
    file: File | string;
  }): Observable<any> {
    return from(this.obtenerArchivoEnBase64(archivo)).pipe(
      mergeMap((contenido: string) =>
        this.gestorDocumentalService.postAny("document/uploadAnyFormat", [
          {
            IdTipoDocumento: archivo.IdTipoDocumento,
            nombre: archivo.nombre ?? "",
            metadatos: archivo.metadatos ?? {},
            descripcion: archivo.descripcion ?? "",
            file: contenido,
          },
        ])
      ),
      map((respuesta: any) => {
        // Con un solo archivo el gestor responde un objeto en `res`; con varios, un arreglo
        const guardado = Array.isArray(respuesta?.res) ? respuesta.res[0] : respuesta?.res;
        if (!guardado?.Id || !guardado?.Enlace) {
          throw new Error("El gestor documental no devolvió el documento guardado.");
        }
        return guardado;
      })
    );
  }

  private async obtenerArchivoEnBase64(file: any): Promise<string> {
    if (typeof file?.file === "string") {
      return file.file;
    }

    if (file?.file instanceof File) {
      return (await this.fileABase64(file.file)) as string;
    }

    throw new Error(
      `Formato de archivo no soportado para ${file?.nombre ?? "archivo sin nombre"}`
    );
  }

  async obtenerPorUUID(uuid: string): Promise<string> {
    try {
      const response = await lastValueFrom(
        this.gestorDocumentalService.get(`document/${uuid}`).pipe(
          map((response) => {
            if (!response?.file) {
              throw new Error(
                'El campo "file" no se encontró en la respuesta.'
              );
            }
            return response.file;
          }),
          catchError((error) => {
            console.error(
              `Error al obtener el documento con UUID ${uuid}:`,
              error
            );
            return ""; // Retorna un string vacío en caso de error
          })
        )
      );
      return response;
    } catch (error) {
      console.error("Error en getByUUID:", error);
      throw error;
    }
  }

  async obtenerPorUUIDs(uuids: string[]): Promise<string[]> {
    try {
      const requests = uuids.map((uuid) =>
        this.gestorDocumentalService.get(`document/${uuid}`).pipe(
          map((response) => {
            if (!response?.file) {
              throw new Error(
                'El campo "file" no se encontró en la respuesta.'
              );
            }
            return response.file;
          }),
          catchError((error) => {
            console.error(
              `Error al obtener el documento con UUID ${uuid}:`,
              error
            );
            return "";
          })
        )
      );

      // Combina todas las promesas en un solo arreglo
      const results = await lastValueFrom(forkJoin(requests));
      return results as string[]; // Devuelve un arreglo de archivos en Base64
    } catch (error) {
      console.error("Error en obtenerPorUUIDss:", error);
      throw error;
    }
  }
}
