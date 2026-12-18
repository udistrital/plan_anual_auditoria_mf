import { Component, Inject, Input, OnInit } from "@angular/core";
import { MAT_DIALOG_DATA, MatDialogRef } from "@angular/material/dialog";

interface DocumentoMultiple {
  titulo: string;
  base64: string;
  guardado: boolean;
  firmado?: boolean;
}

/** Una imagen (jpg, jpeg, png): se muestra con `<img>` en vez del visor de PDF. */
interface ModalImagenData {
  modoImagen: true;
  base64: string;
  /** Tipo MIME de la imagen (image/jpeg o image/png). */
  tipo: string;
  titulo?: string;
}

interface ModalDocumentoMultipleData {
  modoMultiple: boolean;
  documentos: Array<{ titulo: string; base64: string; guardado?: boolean; firmado?: boolean }>;
  mostrarCheckGuardado?: boolean;
}

@Component({
    selector: "app-modal-ver-documento",
    templateUrl: "./modal-ver-documento.component.html",
    styleUrl: "./modal-ver-documento.component.css",
    standalone: false
})
export class ModalVerDocumentoComponent implements OnInit {
  @Input() botonRegenerar = { icono: "", texto: "" };
  @Input() onRegenerarIndividual?: (indice: number) => Promise<string>;
  @Input() botonGuardar = { icono: "", texto: "" };
  @Input() botonGuardarTodos = { icono: "", texto: "" };
  @Input() botonDescargarDOCX = { icono: "", texto: "" };
  @Input() onGuardarIndividual?: (indice: number) => void;
  @Input() onGuardarTodos?: () => void;
  @Input() onDescargarDocumentoDOCX?: (indice: number) => void;
  documentoSrc: any;
  /** Base64 del documento único que se muestra en el visor (se actualiza al regenerar). */
  base64Actual: string = "";
  documentoSeleccionadoSrc: Uint8Array | null = null;
  modoMultiple: boolean = false;
  mostrarCheckGuardado: boolean = true;
  documentosMultiples: DocumentoMultiple[] = [];
  indiceSeleccionado: number = 0;

  constructor(
    @Inject(MAT_DIALOG_DATA) public documentoBase64: any,
    public dialogRef: MatDialogRef<ModalVerDocumentoComponent>
  ) {}

  ngOnInit(): void {
    this.configurarDocumento();
  }

  /** Imagen a mostrar (data URL) cuando el modal se abre en modo imagen. */
  imagenSrc = "";
  tituloImagen = "";
  modoImagen = false;

  private configurarDocumento(): void {
    if (this.esModoImagen(this.documentoBase64)) {
      this.modoImagen = true;
      this.tituloImagen = this.documentoBase64.titulo ?? "imagen";
      this.imagenSrc = `data:${this.documentoBase64.tipo};base64,${this.documentoBase64.base64}`;
      return;
    }
    // Pidió una imagen pero con un tipo no admitido: no se arma ningún data URL ni se intenta leer como PDF
    if (this.documentoBase64?.modoImagen === true) return;

    if (this.esModoMultiple(this.documentoBase64)) {
      this.modoMultiple = true;
      this.mostrarCheckGuardado = this.documentoBase64.mostrarCheckGuardado !== false;
      this.documentosMultiples = this.documentoBase64.documentos.map((documento) => ({
        titulo: documento.titulo,
        base64: documento.base64,
        guardado: !!documento.guardado,
        firmado: documento.firmado,
      }));
      this.seleccionarDocumento(0);
      return;
    }

    this.base64Actual = this.documentoBase64;
    const arrayBuffer = this.base64ToArrayBuffer(this.documentoBase64);
    this.documentoSrc = new Uint8Array(arrayBuffer);
  }

  private esModoImagen(data: any): data is ModalImagenData {
    return !!data && data.modoImagen === true && typeof data.base64 === "string" && /^image\/(jpeg|png)$/.test(data.tipo ?? "");
  }

  private esModoMultiple(data: any): data is ModalDocumentoMultipleData {
    return !!data && data.modoMultiple === true && Array.isArray(data.documentos);
  }

  base64ToArrayBuffer(base64: string): ArrayBuffer {
    const binaryString = window.atob(base64);
    const len = binaryString.length;
    const bytes = new Uint8Array(len);
    for (let i = 0; i < len; i++) {
      bytes[i] = binaryString.charCodeAt(i);
    }
    return bytes.buffer;
  }

  guardar() {
    this.dialogRef.close({
      accion: "guardarDocumento",
    });
  }

  seleccionarDocumento(indice: number): void {
    this.indiceSeleccionado = indice;
    const base64Seleccionado = this.documentosMultiples[indice]?.base64;
    this.documentoSeleccionadoSrc = base64Seleccionado
      ? new Uint8Array(this.base64ToArrayBuffer(base64Seleccionado))
      : null;
  }

  guardarIndividual(indice: number = this.indiceSeleccionado): void {
    if (this.onGuardarIndividual) {
      this.onGuardarIndividual(indice);
      return;
    }

    this.marcarGuardado(indice);

    this.dialogRef.close({
      accion: "guardarDocumento",
      indice,
    });
  }

  async regenerar(indice: number = this.indiceSeleccionado): Promise<void> {
    if (!this.onRegenerarIndividual
        || (this.modoMultiple && (indice < 0 || indice >= this.documentosMultiples.length)))
      return;

    const newBase64 = await this.onRegenerarIndividual(indice);

    if (!this.modoMultiple) {
      this.base64Actual = newBase64;
      this.documentoSrc = new Uint8Array(this.base64ToArrayBuffer(newBase64));
      console.log("Documento regenerado");
      return;
    }

    this.documentosMultiples[indice].base64 = newBase64;
    this.documentosMultiples[indice].guardado = false;
    this.seleccionarDocumento(indice);
  }

  guardarTodas(): void {
    if (this.onGuardarTodos) {
      this.onGuardarTodos();
      return;
    }

    this.documentosMultiples.forEach((_, indice) => this.marcarGuardado(indice));

    this.dialogRef.close({
      accion: "guardarTodos",
    });
  }

  descargarDocumentoDOCX(indice: number = this.indiceSeleccionado): void {
    if (this.onDescargarDocumentoDOCX) {
      this.onDescargarDocumentoDOCX(indice);
    }
  }

  validarDescargaDOCX(indice: number = this.indiceSeleccionado): boolean {
    if (indice >= 0 && indice < this.documentosMultiples.length) {
      if(!this.documentosMultiples[indice].guardado) {
        return true;
      }
    }
    return false;
  }

  marcarGuardado(indice: number): void {
    if (indice >= 0 && indice < this.documentosMultiples.length) {
      this.documentosMultiples[indice].guardado = true;
    }
  }
}
