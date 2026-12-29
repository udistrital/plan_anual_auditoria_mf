import { Component, EventEmitter, Input, OnChanges, Output, SimpleChanges } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { PlanAnualAuditoriaService } from 'src/app/core/services/plan-anual-auditoria.service';
import { NuxeoService } from 'src/app/core/services/nuxeo.service';
import { AlertService } from 'src/app/shared/services/alert.service';
import { contieneImagen, descripcionAHtml, esEnlaceNuxeo, esHtmlVacio, tamanoImagenAEstilo } from 'src/app/shared/utils/html.util';
import { numerarHallazgos, numeroTema } from 'src/app/shared/utils/numeracion-hallazgos.util';
import { environment } from 'src/environments/environment';
import { formatearFechaCalendario } from "../../../../../../shared/utils/fecha-calendario.util";

interface HallazgoObs {
  hallazgo: any;
  observacionesAuditado: any[];
  observacionAuditor: any;
}

type EstadoRecuperacionObservacion = 'error' | 'reintentando';

interface SubtemaObs { subtema: any; hallazgos: HallazgoObs[]; }
interface TemaObs    { tema: any;   subtemas: SubtemaObs[];   }

const ROLES_AUDITOR = [
  environment.ROL.AUDITOR_EXPERTO,
  environment.ROL.AUDITOR,
  environment.ROL.AUDITOR_ASISTENTE,
];

@Component({
    selector: 'app-revision-preinforme',
    templateUrl: './revision-preinforme.component.html',
    styleUrls: ['./revision-preinforme.component.css'],
    standalone: false
})
export class RevisionPreinformeComponent implements OnChanges {
  @Input() informeId!: string;
  @Input() temasRaw: any[] | null = null;
  @Input() hallazgosRaw: any[] | null = null;
  @Input() puedeEscribirObservacionAuditado: boolean = false;
  @Input() puedeEscribirObservacionAuditor: boolean = false;
  @Input() usuarioId: number = 0;
  @Input() usuarioRol: string = '';
  @Input() dependenciaIds: number[] = [];
  @Input() fechaFinRevision: Date | null = null;
  @Output() datosModificados = new EventEmitter<void>();

  get fechaFinFormateada(): string {
    return formatearFechaCalendario(this.fechaFinRevision, {
      day: '2-digit',
      month: 'long',
      year: 'numeric',
    });
  }

  temas: TemaObs[] = [];
  numerosHallazgos = new Map<string, string>();
  readonly numeroTema = numeroTema;
  cargando = false;

  textoInline = new Map<string, string>();
  guardandoSet = new Set<string>();

  // Por observación guardada, su valor persistido (texto/HTML/enlace Nuxeo) y el HTML cargado en el editor.
  // Si el HTML no cambia al guardar, se reutiliza el valor persistido en vez de volver a subir el documento.
  private readonly observacionesNuxeo = new Map<string, { guardada: string; html: string }>();
  private readonly estadoRecuperacionObservaciones = new Map<
    string,
    EstadoRecuperacionObservacion
  >();

  constructor(
    private readonly planAnualAuditoriaService: PlanAnualAuditoriaService,
    private readonly nuxeoService: NuxeoService,
    private readonly alertaService: AlertService,
  ) {}

  ngOnChanges(changes: SimpleChanges): void {
    if ((changes['temasRaw'] || changes['hallazgosRaw']) && this.temasRaw !== null && this.hallazgosRaw !== null) {
      this.cargarObservacionesYReconstruir();
    }
  }

  private async cargarObservacionesYReconstruir(): Promise<void> {
    if (!this.temasRaw || !this.hallazgosRaw) return;
    this.cargando = true;
    this.numerosHallazgos = new Map(
      numerarHallazgos(this.temasRaw, this.hallazgosRaw).map((h) => [h.hallazgoId, h.numero]),
    );
    try {
      const obsMap = await this.cargarObservaciones(this.hallazgosRaw.map((h: any) => h._id));
      this.temas = this.temasRaw
        .filter((t: any) => t.activo !== false)
        .map((tema: any) => ({
          tema,
          subtemas: (tema.subtema ?? [])
            .filter((st: any) => st.activo !== false)
            .map((subtema: any) => ({
              subtema,
              hallazgos: this.hallazgosRaw!
                .filter((h: any) =>
                  h.subtema_id?.toString() === subtema._id?.toString() && h.activo !== false,
                )
                .map((hallazgo: any) => {
                  const obs: any[] = obsMap.get(hallazgo._id) ?? [];
                  return {
                    hallazgo,
                    observacionesAuditado: obs.filter((o) => !ROLES_AUDITOR.includes(o.usuario_rol)),
                    observacionAuditor: obs.find((o) => ROLES_AUDITOR.includes(o.usuario_rol)) ?? null,
                  };
                }),
            })),
        }));
      await this.inicializarTextos();
    } catch (error) {
      console.error('Error al cargar observaciones de revisión:', error);
    }
    this.cargando = false;
  }

  private async inicializarTextos(): Promise<void> {
    const previo = new Map(this.textoInline);
    this.textoInline.clear();
    this.observacionesNuxeo.clear();
    this.estadoRecuperacionObservaciones.clear();

    for (const temaItem of this.temas) {
      for (const subtemaItem of temaItem.subtemas) {
        for (const item of subtemaItem.hallazgos) {
          const id: string = item.hallazgo._id;
          if (this.puedeEscribirObservacionAuditado) {
            const miObs = item.observacionesAuditado.find((o: any) => o.usuario_id === this.usuarioId);
            if (miObs) {
              this.textoInline.set(id, (await this.resolverObservacion(miObs)) ?? '');
            } else {
              this.textoInline.set(id, previo.get(id) ?? '');
            }
          } else if (this.puedeEscribirObservacionAuditor) {
            if (item.observacionAuditor) {
              this.textoInline.set(id, (await this.resolverObservacion(item.observacionAuditor)) ?? '');
            } else {
              this.textoInline.set(id, previo.get(id) ?? '');
            }
          }
        }
      }
    }
  }

  // Deja la observación guardada en HTML para el editor, recordando su valor original.
  private async resolverObservacion(obs: any): Promise<string | null> {
    const guardada: string = obs.observacion ?? '';
    const obsId: string = obs._id?.toString();
    try {
      const html = await descripcionAHtml(guardada, (uuid) => this.nuxeoService.obtenerPorUUID(uuid));
      if (esEnlaceNuxeo(guardada) && esHtmlVacio(html)) {
        throw new Error('El gestor documental devolvió el documento vacío.');
      }
      if (obsId) {
        this.observacionesNuxeo.set(obsId, { guardada, html });
        this.estadoRecuperacionObservaciones.delete(obsId);
      }
      return html;
    } catch (error) {
      console.error('No se pudo cargar la observación desde el gestor documental:', error);
      if (obsId) {
        this.estadoRecuperacionObservaciones.set(obsId, 'error');
      }
      return null;
    }
  }

  private async cargarObservaciones(ids: string[]): Promise<Map<string, any[]>> {
    const map = new Map<string, any[]>();
    if (!ids.length) return map;
    const resp: any = await firstValueFrom(
      this.planAnualAuditoriaService.get(`observacion?query=hallazgo_id__in:${ids.join('|')},activo:true&limit=0`),
    );
    for (const obs of (resp?.Data ?? [])) {
      const hid = obs.hallazgo_id?.toString();
      if (!map.has(hid)) map.set(hid, []);
      map.get(hid)!.push(obs);
    }
    return map;
  }

  miObservacionAuditado(item: HallazgoObs): any {
    return item.observacionesAuditado.find((o) => o.usuario_id === this.usuarioId) ?? null;
  }

  estaGuardando(hallazgoId: string): boolean {
    return this.guardandoSet.has(hallazgoId);
  }

  estadoRecuperacionObservacion(obs: any): EstadoRecuperacionObservacion | null {
    const obsId = obs?._id?.toString();
    return obsId ? this.estadoRecuperacionObservaciones.get(obsId) ?? null : null;
  }

  async reintentarObservacion(item: HallazgoObs, obs: any): Promise<void> {
    const obsId = obs?._id?.toString();
    if (!obsId || this.estadoRecuperacionObservaciones.get(obsId) === 'reintentando') return;

    this.estadoRecuperacionObservaciones.set(obsId, 'reintentando');
    try {
      const html = await this.resolverObservacion(obs);
      if (html === null) {
        this.alertaService.showErrorAlert(
          'No se pudo recuperar la observación desde el gestor documental. Intente de nuevo.',
        );
        return;
      }
      this.textoInline.set(item.hallazgo._id, html);
    } finally {
      if (this.estadoRecuperacionObservaciones.get(obsId) === 'reintentando') {
        this.estadoRecuperacionObservaciones.set(obsId, 'error');
      }
    }
  }

  actualizarTexto(hallazgoId: string, texto: string): void {
    this.textoInline.set(hallazgoId, texto);
  }

  async guardarObservacion(item: HallazgoObs, observacionExistente: any): Promise<void> {
    if (this.estadoRecuperacionObservacion(observacionExistente) !== null) {
      this.alertaService.showErrorAlert(
        'Recupere la observación desde el gestor documental antes de editarla o guardarla.',
      );
      return;
    }

    const hallazgoId: string = item.hallazgo._id;
    const html = this.textoInline.get(hallazgoId) ?? '';

    // Valida el contenido real del texto enriquecido (una imagen cuenta como contenido).
    if (esHtmlVacio(html)) {
      this.alertaService.showAlert('Campo vacío', 'La observación no puede estar vacía.');
      return;
    }

    const dependenciaIds = [
      ...new Set(
        this.dependenciaIds.map(Number).filter(
          (id) => Number.isSafeInteger(id) && id > 0,
        ),
      ),
    ];
    if (this.puedeEscribirObservacionAuditado && !dependenciaIds.length) {
      this.alertaService.showErrorAlert(
        'No se pudo identificar la dependencia asociada. Espere a que carguen sus dependencias e intente guardar de nuevo.',
      );
      return;
    }

    this.guardandoSet.add(hallazgoId);

    let valorAGuardar: string;
    try {
      valorAGuardar = await this.prepararValorObservacion(html, observacionExistente, hallazgoId);
    } catch (error) {
      // Si la imagen no se pudo subir, se informa y NO se marca como guardado (criterio de aceptación #958)
      console.error('Error al subir la observación al gestor documental:', error);
      this.guardandoSet.delete(hallazgoId);
      this.alertaService.showErrorAlert(
        'No se pudo guardar la imagen de la observación en el gestor documental. Intente de nuevo.',
      );
      return;
    }

    if (observacionExistente) {
      const datosActualizacion = this.puedeEscribirObservacionAuditado
        ? { observacion: valorAGuardar, dependencia_id: dependenciaIds }
        : { observacion: valorAGuardar };
      this.planAnualAuditoriaService
        .put(`observacion/${observacionExistente._id}`, datosActualizacion)
        .subscribe({
          next: () => this.onGuardadoExitoso(hallazgoId),
          error: () => this.onGuardadoError(hallazgoId),
        });
    } else {
      this.planAnualAuditoriaService
        .post('observacion', {
          hallazgo_id: hallazgoId,
          observacion: valorAGuardar,
          dependencia_id: dependenciaIds,
          usuario_id: this.usuarioId,
          usuario_rol: this.usuarioRol,
        })
        .subscribe({
          next: () => this.onGuardadoExitoso(hallazgoId),
          error: () => this.onGuardadoError(hallazgoId),
        });
    }
  }

  // Devuelve el valor a persistir: HTML plano, o enlace Nuxeo si la observación trae imágenes.
  private async prepararValorObservacion(
    html: string,
    observacionExistente: any,
    hallazgoId: string,
  ): Promise<string> {
    const obsId: string | undefined = observacionExistente?._id?.toString();

    if (obsId) {
      const original = this.observacionesNuxeo.get(obsId);
      // Sin cambios en el contenido: se reutiliza el valor guardado (y el documento existente en Nuxeo)
      if (original && original.html === html) return original.guardada;
    }

    if (!contieneImagen(html)) return html;

    const nombre = `Observacion de hallazgo ${hallazgoId} de informe ${this.informeId}.html`;
    const enlace = await this.subirHtmlANuxeo(html, nombre, 'Documento HTML (Observación de hallazgo)');
    if (obsId) {
      this.observacionesNuxeo.set(obsId, { guardada: enlace, html });
    }
    return enlace;
  }

  // Sube el HTML de una observación (con imágenes) a Nuxeo y devuelve el valor a guardar.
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
      file: JSON.stringify(base64),
    };

    const response: any = await firstValueFrom(this.nuxeoService.guardarArchivos([payload]));
    const enlace = response?.[0]?.res?.Enlace;
    if (!enlace) throw new Error('Nuxeo no devolvió el enlace del documento');

    return `NuxeoEnlace:${enlace}`;
  }

  private onGuardadoExitoso(hallazgoId: string): void {
    this.guardandoSet.delete(hallazgoId);
    this.alertaService.showSuccessAlert('Observación guardada');
    // Solo cambió una observación — solo recargamos observaciones (temas/hallazgos no cambiaron)
    this.cargarObservacionesYReconstruir();
  }

  private onGuardadoError(hallazgoId: string): void {
    this.guardandoSet.delete(hallazgoId);
    this.alertaService.showErrorAlert('Error al guardar la observación');
  }

  rechazarHallazgo(hallazgo: any): void {
    this.alertaService
      .showConfirmAlert(`¿Está seguro(a) de rechazar el hallazgo "${hallazgo.titulo || hallazgo.criterio}"?`)
      .then((result) => {
        if (!result.isConfirmed) return;
        const data = { rechazado: true, rechazado_por: this.usuarioId, rechazado_por_rol: this.usuarioRol };
        this.planAnualAuditoriaService.put(`hallazgo/${hallazgo._id}`, data).subscribe({
          next: () => { this.alertaService.showSuccessAlert('Hallazgo rechazado'); this.datosModificados.emit(); },
          error: () => this.alertaService.showErrorAlert('Error al rechazar el hallazgo'),
        });
      });
  }
}
