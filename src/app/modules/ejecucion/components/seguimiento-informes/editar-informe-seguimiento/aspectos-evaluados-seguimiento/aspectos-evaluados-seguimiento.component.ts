import { Component, OnInit, OnChanges, OnDestroy, Input, SimpleChanges, Output, EventEmitter } from '@angular/core';
import { AbstractControl, UntypedFormArray, UntypedFormBuilder, UntypedFormGroup, Validators, FormControl, FormGroupDirective, NgForm } from '@angular/forms';
import { ErrorStateMatcher } from '@angular/material/core';
import { PlanAnualAuditoriaService } from 'src/app/core/services/plan-anual-auditoria.service';
import { AlertService } from 'src/app/shared/services/alert.service';
import { firstValueFrom } from 'rxjs';
import { environment } from 'src/environments/environment';
import { NuxeoService } from 'src/app/core/services/nuxeo.service';
import { contieneImagen, esHtmlVacio, tamanoImagenAAtributo, tamanoImagenAEstilo } from 'src/app/shared/utils/html.util';

const DESCRIPCION_DOCUMENTO_TEMA = 'Documento HTML (Aspectos Evaluados) de un tema de seguimiento';
const DESCRIPCION_DOCUMENTO_SUBTEMA = 'Documento HTML (Aspectos Evaluados) de un subtema de seguimiento';

interface Subtema {
  _id?: string;
  tema_id?: string;
  activo?: boolean;
  titulo: string;
  descripcion?: string;
  isNew?: boolean;
  isModified?: boolean;
}

interface Tema {
  _id?: string;
  informe_id?: string;
  activo?: boolean;
  titulo: string;
  descripcion_titulo?: string;
  subtema: Subtema[];
  isNew?: boolean;
  isModified?: boolean;
}

@Component({
    selector: 'app-aspectos-evaluados-seguimiento',
    templateUrl: './aspectos-evaluados-seguimiento.component.html',
    styleUrls: ['./aspectos-evaluados-seguimiento.component.css'],
    standalone: false
})
export class AspectosEvaluadosSeguimientoComponent implements OnInit, OnChanges, OnDestroy {
  @Input() informeId!: string;
  @Input() soloLectura: boolean = false;
  @Input() placeholder: string = 'Escribe aquí...';
  @Output() datosActualizados = new EventEmitter<void>();

  aspectosForm: UntypedFormGroup = this.fb.group({});
  temasData: Tema[] = [];
  cargando = false;
  // Guarda por tema el enlace de Nuxeo original y el HTML que se descargó de él
  private readonly documentosNuxeoTema = new Map<string, { enlace: string; html: string }>();
  // Temas cuya descripción no se pudo descargar del gestor documental: al guardar se conserva su enlace original
  private readonly descripcionesNoCargadas = new Map<string, string>();
  // Igual que documentosNuxeoTema, pero indexado por id de subtema
  private readonly documentosNuxeoSubtema = new Map<string, { enlace: string; html: string }>();
  // Subtemas cuya descripción no se pudo descargar del gestor documental: al guardar se conserva su enlace original
  private readonly descripcionesSubtemaNoCargadas = new Map<string, string>();
  errorMatcher: ErrorStateMatcher = {
    isErrorState(control: FormControl | null, _form: FormGroupDirective | NgForm | null): boolean {
      return !!(control?.invalid && (control?.dirty || control?.touched));
    }
  };

  private readonly ANCHO_MAX_IMG = 500;
  private observadores: MutationObserver[] = [];

  editorModules = {
    toolbar: [
      ['bold', 'italic', 'underline', 'strike'], // Botones de formato
      ['blockquote', 'code-block'],
      [{ list: 'ordered' }, { list: 'bullet' }], // Listas
      [{ header: [1, 2, 3, false] }], // Encabezados
      [{ align: [] }], // Alineación
      [{ color: [] }, { background: [] }], // Colores
      ['link', 'image'], // Enlace e imágenes
      ['clean'], // Eliminar formato
    ],
    blotFormatter: {
      align: {
        allowAligning: false,
      },
      resize: {
        allowResizing: true,
      },
      delete: {
        allowKeyboardDelete: true,
      },
      image: {
        allowAltTitleEdit: false,
        allowCompressor: false,
        linkOptions: {
          allowLinkEdit: false,
        }
      }
    }
  };

  constructor(
    private readonly fb: UntypedFormBuilder,
    private readonly planAnualAuditoriaService: PlanAnualAuditoriaService,
    private readonly alertaService: AlertService,
    private readonly nuxeoService: NuxeoService,
  ) { }

  ngOnInit(): void {
    this.aspectosForm = this.fb.group({
      temas: this.fb.array([]),
    });

    this.actualizarModoSoloLectura();

    if (this.informeId) {
      this.cargarTemas();
    }
  }

  ngOnChanges(changes: SimpleChanges): void {
    if (changes['informeId'] && this.informeId) {
      this.cargarTemas();
    }
    if (changes['soloLectura']) {
      this.actualizarModoSoloLectura();
    }
  }

  ngOnDestroy(): void {
    this.observadores.forEach(o => o.disconnect());
    this.observadores = [];
  }

  cargarTemas(): void {
    if (!this.informeId) return;

    this.cargando = true;
    this.planAnualAuditoriaService.get(`tema?query=informe_id:${this.informeId}`).subscribe({
      next: async (response: any) => {
        this.temasData = response?.Data ?? [];
        await this.construirFormulario();
        this.actualizarModoSoloLectura();
        this.cargando = false;
      },
      error: (error) => {
        console.error('Error al cargar temas:', error);
        this.cargando = false;
      }
    });
  }

  private actualizarModoSoloLectura(): void {
    if (!this.aspectosForm) return;

    if (this.soloLectura) {
      this.aspectosForm.disable({ emitEvent: false });
      return;
    }

    this.aspectosForm.enable({ emitEvent: false });
  }

  async construirFormulario(): Promise<void> {
    this.documentosNuxeoTema.clear();
    this.descripcionesNoCargadas.clear();
    this.documentosNuxeoSubtema.clear();
    this.descripcionesSubtemaNoCargadas.clear();

    this.observadores.forEach(o => o.disconnect());
    this.observadores = [];

    const temasActivos = this.temasData.filter(tema => tema.activo);

    // Promise.all conserva el orden de los temas aunque sus descripciones lleguen de Nuxeo en distinto orden
    const gruposTemas = await Promise.all(temasActivos.map(async (tema) => {
      const subtemasArray = this.fb.array([]);

      for (const subtema of (tema.subtema ?? []) as any[]) {
        if (!subtema.activo) continue;

        if (subtema.descripcion && this.comprobarNuxeoEnlace(subtema.descripcion)) {
          const enlaceOriginal = subtema.descripcion;
          try {
            const html = tamanoImagenAAtributo(await this.obtenerDocumentoHTML(enlaceOriginal));
            subtema.descripcion = html;
            if (subtema._id) {
              this.documentosNuxeoSubtema.set(subtema._id.toString(), { enlace: enlaceOriginal, html });
            }
          } catch (error) {
            // Si el gestor documental falla, el subtema se muestra igual (sin su descripción) en vez de dejar vacío el paso
            console.error(`No se pudo cargar la descripción del subtema "${subtema.titulo}":`, error);
            if (subtema._id) {
              this.descripcionesSubtemaNoCargadas.set(subtema._id.toString(), enlaceOriginal);
            }
          }
        }

        subtemasArray.push(this.fb.group({
          _id: [subtema._id ?? null],
          nombre: [subtema.titulo ?? '', Validators.required],
          descripcion: [subtema.descripcion ?? ''],
          isNew: [false],
          isModified: [false],
        }));
      }

      if (tema.descripcion_titulo && this.comprobarNuxeoEnlace(tema.descripcion_titulo)) {
        const enlaceOriginal = tema.descripcion_titulo;
        try {
          const html = tamanoImagenAAtributo(await this.obtenerDocumentoHTML(enlaceOriginal));
          tema.descripcion_titulo = html;
          if (tema._id) {
            this.documentosNuxeoTema.set(tema._id.toString(), { enlace: enlaceOriginal, html });
          }
        } catch (error) {
          // Si el gestor documental falla, el tema se muestra igual (sin su descripción) en vez de dejar vacío el paso
          console.error(`No se pudo cargar la descripción del tema "${tema.titulo}":`, error);
          if (tema._id) {
            this.descripcionesNoCargadas.set(tema._id.toString(), enlaceOriginal);
          }
        }
      }

      return this.fb.group({
        _id: [tema._id ?? null],
        nombre: [tema.titulo ?? '', Validators.required],
        descripcion_titulo: [tema.descripcion_titulo ?? ''],
        subtemas: subtemasArray,
        isNew: [false],
        isModified: [false],
      });
    }));

    this.aspectosForm = this.fb.group({ temas: this.fb.array(gruposTemas) });

    if (this.descripcionesNoCargadas.size > 0 || this.descripcionesSubtemaNoCargadas.size > 0) {
      const afectados = [
        this.descripcionesNoCargadas.size > 0 ? `${this.descripcionesNoCargadas.size} desarrollo(s) del informe` : '',
        this.descripcionesSubtemaNoCargadas.size > 0 ? `${this.descripcionesSubtemaNoCargadas.size} eje(s) temático(s)` : '',
      ].filter(Boolean).join(' y ');
      this.alertaService.showAlert(
        'Descripción no disponible',
        `No se pudo cargar desde el gestor documental la descripción de ${afectados}. ` +
        'Se conserva sin cambios al guardar; intente de nuevo más tarde para editarla.'
      );
    }
  }

  // Indica si la descripción del tema no se pudo descargar del gestor documental
  descripcionNoDisponible(tema: AbstractControl): boolean {
    const temaId = tema.get('_id')?.value;
    return !!temaId && this.descripcionesNoCargadas.has(String(temaId));
  }

  // Indica si la descripción del subtema no se pudo descargar del gestor documental
  descripcionSubtemaNoDisponible(subtema: AbstractControl): boolean {
    const subtemaId = subtema.get('_id')?.value;
    return !!subtemaId && this.descripcionesSubtemaNoCargadas.has(String(subtemaId));
  }

  get temas(): UntypedFormArray {
    return this.aspectosForm.get('temas') as UntypedFormArray;
  }

  agregarTema(): void {
    this.temas.push(this.fb.group({
      _id: [null],
      nombre: ['', Validators.required],
      descripcion_titulo: [''],
      subtemas: this.fb.array([]),
      isNew: [true],
      isModified: [false],
    }));
  }

  getSubtemas(temaIndex: number): UntypedFormArray {
    return this.temas.at(temaIndex).get('subtemas') as UntypedFormArray;
  }

  agregarSubtema(temaIndex: number): void {
    this.getSubtemas(temaIndex).push(this.fb.group({
      _id: [null],
      nombre: ['', Validators.required],
      descripcion: [''],
      isNew: [true],
      isModified: [false],
    }));
  }

  eliminarTema(index: number): void {
    const temaId = this.temas.at(index).get('_id')?.value;

    if (temaId) {
      this.alertaService.showConfirmAlert('¿Eliminar este desarrollo del informe con todos sus ejes temáticos?')
        .then((confirmado) => {
          if (!confirmado.value) return;

          this.planAnualAuditoriaService.delete('tema', { id: temaId }).subscribe({
            next: () => {
              this.temas.removeAt(index);
              this.alertaService.showAlert('Eliminado', 'El desarrollo del informe ha sido eliminado correctamente');
              this.datosActualizados.emit();
            },
            error: (error) => {
              console.error('Error al eliminar tema:', error);
              this.alertaService.showAlert('Error', 'No se pudo eliminar el desarrollo del informe');
            }
          });
        });
    } else {
      this.temas.removeAt(index);
    }
  }

  eliminarSubtema(temaIndex: number, subtemaIndex: number): void {
    const subtemaId = this.getSubtemas(temaIndex).at(subtemaIndex).get('_id')?.value;

    if (subtemaId) {
      this.alertaService.showConfirmAlert('¿Eliminar este eje temático?')
        .then((confirmado) => {
          if (!confirmado.value) return;

          this.planAnualAuditoriaService.delete('subtema', { id: subtemaId }).subscribe({
            next: () => {
              this.getSubtemas(temaIndex).removeAt(subtemaIndex);
              this.alertaService.showAlert('Eliminado', 'El eje temático ha sido eliminado correctamente');
              this.datosActualizados.emit();
            },
            error: (error) => {
              console.error('Error al eliminar subtema:', error);
              this.alertaService.showAlert('Error', 'No se pudo eliminar el eje temático');
            }
          });
        });
    } else {
      this.getSubtemas(temaIndex).removeAt(subtemaIndex);
    }
  }

  async guardarAspectos(): Promise<boolean> {
    if (this.aspectosForm.invalid) {
      this.aspectosForm.markAllAsTouched();
      this.alertaService.showAlert('Formulario inválido', 'Por favor complete todos los campos requeridos');
      return false;
    }

    const temasFormValue = this.temas.value;
    // Lo que no se pudo guardar y por qué: se informa al final en un solo mensaje
    const fallos: string[] = [];

    for (let i = 0; i < temasFormValue.length; i++) {
      const temaForm = temasFormValue[i];
      let temaId = temaForm._id;

      if (!temaId) {
        let descripcion = esHtmlVacio(temaForm.descripcion_titulo) ? '' : temaForm.descripcion_titulo;
        try {
          if (contieneImagen(descripcion)) {
            descripcion = await this.subirHtmlANuxeo(descripcion, `Tema ${i + 1} de informe ${this.informeId}.html`, DESCRIPCION_DOCUMENTO_TEMA);
          }
        } catch (error) {
          console.error('Error al subir la descripción del tema al gestor documental:', error);
          fallos.push(`Desarrollo del informe "${temaForm.nombre}": no se pudo guardar la imagen de la descripción en el gestor documental. No se creó ni se guardaron sus ejes temáticos.`);
          continue;
        }
        try {
          const response: any = await firstValueFrom(this.planAnualAuditoriaService.post('tema', {
            informe_id: this.informeId,
            titulo: temaForm.nombre,
            descripcion_titulo: descripcion
          }));
          temaId = response?.Data?._id || response?._id || response?.Id;
          this.temas.at(i).patchValue({ _id: temaId, isNew: false });
        } catch (error) {
          console.error('Error al crear tema:', error);
          fallos.push(`Desarrollo del informe "${temaForm.nombre}": no se pudo crear en la base de datos. Tampoco se guardaron sus ejes temáticos.`);
          continue;
        }
      } else {
        let descripcion = esHtmlVacio(temaForm.descripcion_titulo) ? '' : temaForm.descripcion_titulo;
        const original = this.documentosNuxeoTema.get(String(temaId));
        const enlaceNoCargado = this.descripcionesNoCargadas.get(String(temaId));
        let actualizarTema = true;

        if (enlaceNoCargado) {
          // La descripción no se pudo descargar: se conserva el documento de Nuxeo tal como estaba
          descripcion = enlaceNoCargado;
        } else if (original && descripcion === original.html) {
          // Sin cambios en el contenido: se reutiliza el documento existente en Nuxeo
          descripcion = original.enlace;
        } else if (contieneImagen(descripcion)) {
          const htmlGuardado = descripcion;
          try {
            descripcion = await this.subirHtmlANuxeo(htmlGuardado, `Tema ${i + 1} de informe ${this.informeId}.html`, DESCRIPCION_DOCUMENTO_TEMA);
            this.documentosNuxeoTema.set(String(temaId), { enlace: descripcion, html: htmlGuardado });
          } catch (error) {
            console.error('Error al subir la descripción del tema al gestor documental:', error);
            fallos.push(`Desarrollo del informe "${temaForm.nombre}": no se pudo guardar la imagen de la descripción en el gestor documental. Conserva su versión anterior.`);
            actualizarTema = false;
          }
        }

        if (actualizarTema) {
          try {
            await firstValueFrom(this.planAnualAuditoriaService.put(`tema/${temaId}`, {
              titulo: temaForm.nombre,
              descripcion_titulo: descripcion
            }));
          } catch (error) {
            console.error('Error al actualizar tema:', error);
            fallos.push(`Desarrollo del informe "${temaForm.nombre}": no se pudo actualizar en la base de datos.`);
          }
        }
      }

      for (let j = 0; j < temaForm.subtemas.length; j++) {
        const subtemaForm = temaForm.subtemas[j];
        let subtemaId = subtemaForm._id;
        let descripcionSubtema = esHtmlVacio(subtemaForm.descripcion) ? '' : subtemaForm.descripcion;
        const nombreDocumentoSubtema = `Subtema ${i + 1}.${j + 1} de informe ${this.informeId}.html`;

        if (!subtemaId) {
          try {
            if (contieneImagen(descripcionSubtema)) {
              descripcionSubtema = await this.subirHtmlANuxeo(descripcionSubtema, nombreDocumentoSubtema, DESCRIPCION_DOCUMENTO_SUBTEMA);
            }
          } catch (error) {
            console.error('Error al subir la descripción del subtema al gestor documental:', error);
            fallos.push(`Eje temático "${subtemaForm.nombre}": no se pudo guardar la imagen de la descripción en el gestor documental. No se creó.`);
            continue;
          }
          try {
            const response: any = await firstValueFrom(this.planAnualAuditoriaService.post('subtema', {
              tema_id: temaId,
              titulo: subtemaForm.nombre,
              descripcion: descripcionSubtema
            }));
            const subtemasEnResponse = response?.Data?.subtema ?? [];
            subtemaId = subtemasEnResponse[subtemasEnResponse.length - 1]?._id;
            this.getSubtemas(i).at(j).patchValue({ _id: subtemaId, isNew: false });
          } catch (error) {
            console.error('Error al crear subtema:', error);
            fallos.push(`Eje temático "${subtemaForm.nombre}": no se pudo crear en la base de datos.`);
          }
        } else {
          const original = this.documentosNuxeoSubtema.get(String(subtemaId));
          const enlaceNoCargado = this.descripcionesSubtemaNoCargadas.get(String(subtemaId));

          if (enlaceNoCargado) {
            // La descripción no se pudo descargar: se conserva el documento de Nuxeo tal como estaba
            descripcionSubtema = enlaceNoCargado;
          } else if (original && descripcionSubtema === original.html) {
            // Sin cambios en el contenido: se reutiliza el documento existente en Nuxeo
            descripcionSubtema = original.enlace;
          } else if (contieneImagen(descripcionSubtema)) {
            const htmlGuardado = descripcionSubtema;
            try {
              descripcionSubtema = await this.subirHtmlANuxeo(htmlGuardado, nombreDocumentoSubtema, DESCRIPCION_DOCUMENTO_SUBTEMA);
              this.documentosNuxeoSubtema.set(String(subtemaId), { enlace: descripcionSubtema, html: htmlGuardado });
            } catch (error) {
              console.error('Error al subir la descripción del subtema al gestor documental:', error);
              fallos.push(`Eje temático "${subtemaForm.nombre}": no se pudo guardar la imagen de la descripción en el gestor documental. Conserva su versión anterior.`);
              continue;
            }
          }

          try {
            await firstValueFrom(this.planAnualAuditoriaService.put(`subtema/${subtemaId}`, {
              titulo: subtemaForm.nombre,
              descripcion: descripcionSubtema
            }));
          } catch (error) {
            console.error('Error al actualizar subtema:', error);
            fallos.push(`Eje temático "${subtemaForm.nombre}": no se pudo actualizar en la base de datos.`);
          }
        }
      }
    }

    if (fallos.length > 0) {
      // No se recargan los datos: lo que no se guardó sigue en el formulario para reintentarlo
      this.alertaService.showErrorListAlert(
        'No se guardó todo',
        'Lo demás quedó guardado. Revise lo siguiente y vuelva a intentarlo:',
        fallos
      );
      return false;
    }

    this.alertaService.showAlert('Guardado exitoso', 'Los aspectos evaluados se han guardado correctamente');
    this.datosActualizados.emit();
    return true;
  }

  // Sube el HTML de una descripción (con imágenes) a Nuxeo y devuelve el valor a guardar en la descripción
  private async subirHtmlANuxeo(htmlOriginal: string, nombre: string, descripcionDocumento: string): Promise<string> {
    const html = tamanoImagenAEstilo(String(htmlOriginal));

    const blob = new Blob([html], { type: 'text/html' });
    const htmlFile = new File([blob], 'archivo.html', { type: 'text/html' });
    const base64 = await this.nuxeoService.fileABase64(htmlFile) as string;

    const payload = {
      IdTipoDocumento: environment.TIPO_DOCUMENTO.INFORMES,
      nombre,
      descripcion: descripcionDocumento,
      metadatos: {},
      file: JSON.stringify(base64)
    };

    const response: any = await firstValueFrom(this.nuxeoService.guardarArchivos([payload]));
    const enlace = response?.[0]?.res?.Enlace;
    if (!enlace) throw new Error('Nuxeo no devolvió el enlace del documento');

    return `NuxeoEnlace:${enlace}`;
  }

  private comprobarNuxeoEnlace(descripcion: any): boolean {
    return descripcion?.startsWith("NuxeoEnlace") ?? false;
  }

  private async obtenerDocumentoHTML(descripcion: any) {
    const indice = descripcion.indexOf(":");
    const uuid = descripcion.substring(indice + 1);
    const documento = await this.nuxeoService.obtenerPorUUID(uuid);

    const bytes = Uint8Array.from(atob(documento), c => c.charCodeAt(0));
    return new TextDecoder('utf-8').decode(bytes);
  }

  // Limita el ancho de las imágenes del editor a ANCHO_MAX_IMG, igual que en Aspectos Evaluados de auditorías
  onEditorCreated(quill: any): void {
    const root: HTMLElement = quill.root;

    const limitar = (img: HTMLImageElement) => {
      const aplicar = () => {
        const explicito = parseInt(img.getAttribute('width') || img.style.width || '', 10);
        // Si no tiene ancho definido, se usa el tamaño natural de la imagen
        const ancho = explicito > 0 ? explicito : img.naturalWidth;
        if (ancho > this.ANCHO_MAX_IMG) {
          img.style.removeProperty('width');
          img.setAttribute('width', `${this.ANCHO_MAX_IMG}px`);
        }
      };

      // Si todavía no cargó, se espera a que cargue para conocer su tamaño real
      if (img.complete && img.naturalWidth > 0) {
        aplicar();
      } else {
        img.addEventListener('load', aplicar, { once: true });
      }
    };

    // Imágenes que ya existen al cargar el contenido
    root.querySelectorAll('img').forEach(limitar);

    // Solo se observa la inserción de imágenes (childList): observar 'attributes' mientras blotFormatter
    // redimensiona desincroniza su overlay y provoca el error "getComputedStyle: parameter 1 is not of type 'Element'".
    const observador = new MutationObserver((mutaciones) => {
      for (const m of mutaciones) {
        if (m.type === 'childList') {
          m.addedNodes.forEach((n) => {
            if (n instanceof HTMLImageElement) limitar(n);
            else if (n instanceof HTMLElement) n.querySelectorAll('img').forEach(limitar);
          });
        }
      }
    });
    observador.observe(root, { subtree: true, childList: true });
    this.observadores.push(observador);
  }
}
