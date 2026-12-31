import { Injectable, inject } from "@angular/core";
import { EMPTY, Observable } from "rxjs";
import { expand, map, reduce } from "rxjs/operators";
import { PlanAnualAuditoriaMid } from "src/app/core/services/plan-anual-auditoria-mid.service";
import type {
  AccionTablero,
  DetallePlanTablero,
  ListaTablero,
  PlanTablero,
  ResumenTablero,
  SeguimientoTablero,
} from "src/app/shared/data/models/plan-mejoramiento/tablero-plan.models";

/** Parámetros de consulta del MID (en kebab-case); también son los de la URL del tablero. */
export type ParamsTablero = Record<string, string>;

/** Rol de la ruta del MID y los ids que lo identifican, en orden. */
export interface AlcanceRuta {
  rol: "general" | "auditor" | "auditado" | "ejecutor";
  ids: number[];
}

/** Máximo de registros por página que admite el MID. */
const PAGINA_MAXIMA = 100;

/** Consultas del Tablero de Control del Plan de Mejoramiento (#985). */
@Injectable({ providedIn: "root" })
export class TableroPlanMejoramientoService {
  private readonly mid = inject(PlanAnualAuditoriaMid);

  getResumen(alcance: AlcanceRuta, params: ParamsTablero): Observable<ResumenTablero> {
    return this.get(this.ruta(alcance, "resumen"), params);
  }

  getSeguimiento(alcance: AlcanceRuta, params: ParamsTablero): Observable<SeguimientoTablero> {
    return this.get(this.ruta(alcance, "seguimiento"), params);
  }

  getAcciones(
    alcance: AlcanceRuta, params: ParamsTablero, limit: number, offset: number,
  ): Observable<ListaTablero<AccionTablero>> {
    return this.pagina(alcance, "acciones", params, limit, offset);
  }

  getPlanes(
    alcance: AlcanceRuta, params: ParamsTablero, limit: number, offset: number,
  ): Observable<ListaTablero<PlanTablero>> {
    return this.pagina(alcance, "planes", params, limit, offset);
  }

  getDetallePlan(alcance: AlcanceRuta, planId: string): Observable<DetallePlanTablero> {
    return this.get(`${this.ruta(alcance, "detalle-plan")}/${planId}`);
  }

  /** Lista completa (para exportar): pide página por página hasta traer todo. */
  getTodas<T extends AccionTablero | PlanTablero>(
    alcance: AlcanceRuta, recurso: "acciones" | "planes", params: ParamsTablero,
  ): Observable<T[]> {
    const pedir = (offset: number) =>
      this.pagina<T>(alcance, recurso, params, PAGINA_MAXIMA, offset).pipe(map((lista) => ({ ...lista, offset })));
    return pedir(0).pipe(
      expand(({ items, total, offset }) => {
        const siguiente = offset + items.length;
        return items.length && siguiente < total ? pedir(siguiente) : EMPTY;
      }),
      reduce((todas, { items }) => [...todas, ...items], [] as T[]),
    );
  }

  private pagina<T>(
    alcance: AlcanceRuta, recurso: string, params: ParamsTablero, limit: number, offset: number,
  ): Observable<ListaTablero<T>> {
    return this.get(this.ruta(alcance, recurso), { ...params, limit: String(limit), offset: String(offset) });
  }

  private ruta({ rol, ids }: AlcanceRuta, recurso: string): string {
    return ["tablero-plan-mejoramiento", rol, recurso, ...ids].join("/");
  }

  private get<T>(ruta: string, params: ParamsTablero = {}): Observable<T> {
    const consulta = new URLSearchParams(params).toString();
    return this.mid.get(consulta ? `${ruta}?${consulta}` : ruta).pipe(map((res) => res.Data as T));
  }
}
