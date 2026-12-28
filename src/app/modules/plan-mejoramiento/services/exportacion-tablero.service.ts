import { Injectable, inject } from "@angular/core";
import { firstValueFrom } from "rxjs";
import * as XLSX from "xlsx";
import type { AccionTablero, PlanTablero } from "src/app/shared/data/models/plan-mejoramiento/tablero-plan.models";
import { AlertService } from "src/app/shared/services/alert.service";
import { DescargaService } from "src/app/shared/services/descarga.service";
import { SpinnerService } from "src/app/shared/services/spinner.service";
import { filaExcelAccion, filaExcelPlan } from "../components/tablero-control/tablero-control.utilidades";
import { AlcanceRuta, ParamsTablero, TableroPlanMejoramientoService } from "./tablero-plan-mejoramiento.service";

const MIME_XLSX = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";
/** Columnas de texto largo; las demás usan un ancho cómodo para valores cortos. */
const COLUMNAS_ANCHAS = /acción$|plan de mejoramiento|auditoría|dependencia|auditores/i;

/** Descarga en Excel las listas del tablero, completas y con los filtros aplicados. */
@Injectable({ providedIn: "root" })
export class ExportacionTableroService {
  private readonly tablero = inject(TableroPlanMejoramientoService);
  private readonly descarga = inject(DescargaService);
  private readonly alerta = inject(AlertService);
  private readonly spinner = inject(SpinnerService);
  private exportando = false;

  async exportar(
    alcance: AlcanceRuta, recurso: "acciones" | "planes", params: ParamsTablero, archivo: string,
  ): Promise<void> {
    if (this.exportando) return;
    this.exportando = true;
    this.spinner.show();
    try {
      const filas = recurso === "acciones"
        ? (await firstValueFrom(this.tablero.getTodas<AccionTablero>(alcance, recurso, params))).map(filaExcelAccion)
        : (await firstValueFrom(this.tablero.getTodas<PlanTablero>(alcance, recurso, params))).map(filaExcelPlan);
      if (!filas.length) {
        this.alerta.showAlert("Sin resultados", "No hay registros para exportar con los filtros aplicados.");
        return;
      }
      const hoja = XLSX.utils.json_to_sheet(filas);
      hoja["!cols"] = Object.keys(filas[0]).map((c) => ({ wch: COLUMNAS_ANCHAS.test(c) ? 40 : 18 }));
      const libro = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(libro, hoja, recurso === "acciones" ? "Acciones" : "Planes");
      const buffer: ArrayBuffer = XLSX.write(libro, { bookType: "xlsx", type: "array" });
      await this.descarga.descargarArchivoBuffer(buffer, MIME_XLSX, archivo);
    } catch (error) {
      this.alerta.showErrorAlert(DescargaService.mensajeError(error, "No fue posible exportar la lista."));
    } finally {
      this.exportando = false;
      this.spinner.hide();
    }
  }
}
