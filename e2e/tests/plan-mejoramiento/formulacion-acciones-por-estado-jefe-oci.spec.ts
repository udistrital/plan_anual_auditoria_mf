// spec: e2e/specs/formulacion-planes-por-rol.plan.md
import { test, expect } from '../../core/fixtures';
import { FormulacionPlanesPage } from '../../pages/formulacion-planes.page';
import { ESTADO_CREANDO } from './formulacion';
import { ESTADO_RECHAZADO, ESTADO_REVISION } from './revision';

const ESTADO_SIN_PLAN = Number(process.env['E2E_ESTADO_SIN_PLAN'] || 7081);
const ESTADO_APROBADO = Number(process.env['E2E_ESTADO_APROBADO'] || 7084);

/**
 * accionesPlanMejoramiento[JEFE] (shared/utils/accionesPorRolYEstado.ts) que la vista del auditor implementa.
 * En revisión, quien puede dictaminar ve «Ver Plan» como «Dictaminar causas y acciones» (vista-auditor.component.ts).
 */
const ESPERADAS: [string, number, string[]][] = [
  ['sin plan', ESTADO_SIN_PLAN, ['Asignar Auditor(es)']],
  ['en formulación', ESTADO_CREANDO, ['Asignar Auditor(es)']],
  ['en revisión del auditor', ESTADO_REVISION, ['Asignar Auditor(es)', 'Dictaminar causas y acciones', 'Ver Observaciones']],
  ['aprobado', ESTADO_APROBADO, ['Asignar Auditor(es)', 'Ver Plan', 'Ver Documentos Auditoría', 'Ver Observaciones']],
  ['devuelto con observaciones', ESTADO_RECHAZADO, ['Asignar Auditor(es)', 'Ver Observaciones']],
];

test(
  'las opciones del menú de cada plan dependen de su estado para la Jefatura OCI',
  { tag: ['@plan-mejoramiento', '@jefe-oci', '@lectura', '@simulado'] },
  async ({ page, escriturasBloqueadas, simularGet }, testInfo) => {
    // El estado del plan de la primera fila se cambia en la respuesta: la página se recarga por cada estado
    let estado = ESTADO_SIN_PLAN;
    await simularGet(/\/plan-mejoramiento\/formulacion\/auditor\/[^/?]+\?(?!.*resumen)/, (data) =>
      Array.isArray(data) ? data.map((fila) => ({ ...fila, estado_plan_id: estado })) : data,
    );
    const bandeja = new FormulacionPlanesPage(page);

    for (const [nombre, id, opciones] of ESPERADAS) {
      await test.step(`plan ${nombre} (simulado): ${opciones.join(', ')}`, async () => {
        estado = id;
        await bandeja.abrir('Bandeja de Revisión y Dictamen de Planes');
        expect(await bandeja.opcionesMenuFila(bandeja.filas.first())).toEqual(opciones);
        await testInfo.attach(`menú de un plan ${nombre}`, { body: await page.screenshot(), contentType: 'image/png' });
      });
    }

    expect(escriturasBloqueadas).toEqual([]);
  },
);
