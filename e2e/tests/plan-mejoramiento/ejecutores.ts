/**
 * Datos de los escenarios de ejecutores por dependencia (ver specs/ejecutores-por-dependencia.plan.md).
 * En el ambiente de pruebas el gateway no tiene registrada la ruta `plan_anual_auditoria_mid/v1/ejecutor-dependencia`
 * (responde 404 sin token en vez de 401 y el navegador la ve como `net::ERR_FAILED`), así que el listado se simula
 * a nivel de página (@simulado): se prueba la pantalla, no el MID. Nada se escribe en el ambiente.
 */
import type { Page } from '@playwright/test';

export interface DependenciaSimulada {
  dependencia_id: number;
  dependencia_nombre: string;
  ejecutores: { _id: string; usuario_id: number; usuario_nombre: string; usuario_documento: string | null; usuario_correo: string | null; fecha_asignacion: string }[];
}

/** Una dependencia con un ejecutor vigente y otra sin ejecutores. */
export const DEPENDENCIAS_SIMULADAS: DependenciaSimulada[] = [
  {
    dependencia_id: 101,
    dependencia_nombre: 'DEPENDENCIA SIMULADA UNO',
    ejecutores: [
      { _id: 'ed-sim-1', usuario_id: 5, usuario_nombre: 'Ejecutor Simulado', usuario_documento: '1000000001', usuario_correo: 'ejecutor.simulado@udistrital.edu.co', fecha_asignacion: '2026-11-01T15:00:00.000Z' },
    ],
  },
  { dependencia_id: 102, dependencia_nombre: 'DEPENDENCIA SIMULADA DOS', ejecutores: [] },
];

/**
 * Responde el listado `GET ejecutor-dependencia?limit=…&offset=…` y la búsqueda `?busqueda=…` con estas dependencias
 * (la búsqueda filtra por nombre o código, como lo haría el MID).
 */
export async function simularListadoEjecutores(page: Page, dependencias: DependenciaSimulada[] = DEPENDENCIAS_SIMULADAS) {
  await page.route(/\/ejecutor-dependencia\?(limit|busqueda)=/, async (route) => {
    if (route.request().method() !== 'GET') return route.fallback();
    const url = new URL(route.request().url());
    const termino = (url.searchParams.get('busqueda') ?? '').trim().toLowerCase();
    const filas = termino
      ? dependencias.filter((d) => d.dependencia_nombre.toLowerCase().includes(termino) || String(d.dependencia_id) === termino)
      : dependencias;
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({ Success: true, Status: 200, Message: 'ok', Data: filas, MetaData: { Count: filas.length } }),
    });
  });
}
