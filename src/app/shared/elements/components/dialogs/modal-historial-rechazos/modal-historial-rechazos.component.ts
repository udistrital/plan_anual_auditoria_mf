import { Component, Inject, OnInit } from "@angular/core";
import { MAT_DIALOG_DATA } from "@angular/material/dialog";
import { PlanAnualAuditoriaMid } from "src/app/core/services/plan-anual-auditoria-mid.service";

export interface HistorialRechazosData {
  auditoriaId: string;
  estadoEndpoint: string;
  auditoriaIdReferencia: string;
  estadoRevisionIds?: number[];
  estadoRechazoIds?: number[];
  titulo?: string;
  descripcion?: string;
  /** Texto antes del nombre del usuario (por defecto «Revisado por»; remisiones: «Remitido por») */
  etiquetaUsuario?: string;
  /** Campo por el que se ordena de más reciente a más antigua (por defecto fecha_ejecucion_estado) */
  ordenarPor?: string;
}

@Component({
  selector: "app-modal-historial-rechazos",
  templateUrl: "./modal-historial-rechazos.component.html",
  styleUrls: ["./modal-historial-rechazos.component.css"],
  standalone: false,
})
export class ModalHistorialRechazosComponent implements OnInit {
  observaciones: any[] = [];
  cargando = true;
  titulo: string;
  descripcion: string = "";
  etiquetaUsuario: string;

  constructor(
    @Inject(MAT_DIALOG_DATA) private readonly data: HistorialRechazosData,
    private readonly planAuditoriaMid: PlanAnualAuditoriaMid
  ) {
    this.titulo = data.titulo ?? "Historial de observaciones";
    this.descripcion = data.descripcion ?? "";
    this.etiquetaUsuario = data.etiquetaUsuario ?? "Revisado por";
  }

  ngOnInit(): void {
    this.cargarRechazos();
  }

  cargarRechazos() {
    const queryParts = [`${this.data.auditoriaIdReferencia}:${this.data.auditoriaId}`];

    const estados = [
      ...(this.data.estadoRevisionIds ?? []),
      ...(this.data.estadoRechazoIds ?? []),
    ];

    if (estados.length > 0) {
      queryParts.push(`estado_id__in:${estados.join("|")}`);
    }

    queryParts.push("activo:true");

    const url = `${this.data.estadoEndpoint}?query=${queryParts.join(",")}` +
      `&limit=0&sortby=${this.data.ordenarPor ?? "fecha_ejecucion_estado"}&order=desc`;

    this.planAuditoriaMid.get(url).subscribe({
      next: (res) => {
        const data = res?.Data ?? [];

        if (estados.length > 0) {
          this.observaciones = data.filter((item: any) =>
            this.data.estadoRechazoIds?.includes(item.estado_id)
            || item.observacion && item.observacion.trim() !== ""
          );
        } else {
          this.observaciones = data;
        }

        this.cargando = false;
      },
      error: (err) => {
        console.error("Error al cargar historial de rechazos:", err);
        this.cargando = false;
      }
    });
  }

  /** Remisiones (#987): se muestran como línea de tiempo */
  get esRemision(): boolean {
    return this.data.estadoEndpoint === "hallazgo-remision";
  }

  /** Remisiones (#987): «Origen → Destino» con los nombres que resuelve el MID; null si no aplica */
  trasladoDependencias(observacion: any): string | null {
    const origen = observacion?.dependencia_origen?.nombre;
    const destinos = (observacion?.dependencias_destino ?? [])
      .map((d: any) => d?.nombre)
      .filter(Boolean);
    if (!origen && destinos.length === 0) return null;
    return `${origen ?? "Sin dependencia"} → ${destinos.length ? destinos.join(", ") : "Sin dependencia"}`;
  }

  /**
   * Remisiones (#987): respuesta de la dependencia destino. null si el registro no es una remisión; sin estado
   * (remisiones anteriores a la aceptación) cuenta como pendiente.
   */
  respuestaRemision(observacion: any): { estado: string; texto: string; motivo: string | null; fecha: string | null } | null {
    if (this.data.estadoEndpoint !== "hallazgo-remision") return null;
    const estado = typeof observacion?.estado === "string" && observacion.estado ? observacion.estado : "pendiente";
    if (estado === "pendiente") {
      return { estado, texto: "Pendiente de aceptación", motivo: null, fecha: null };
    }
    const quien = observacion?.respondida_por?.nombre;
    const accion = estado === "rechazada" ? "Rechazada" : "Aceptada";
    return {
      estado,
      texto: quien ? `${accion} por ${quien}` : accion,
      motivo: observacion?.respuesta_observacion || null,
      fecha: observacion?.fecha_respuesta ?? null,
    };
  }

  isRechazo(observacion: any): boolean {
    const estadoId = observacion.estado?.id ?? observacion.estado_id;
    return Boolean(this.data.estadoRechazoIds?.includes(estadoId));
  }
}
