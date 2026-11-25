// spec: e2e/specs/gestion-acciones.plan.md
import { test, expect } from '../../core/fixtures';
import { GestionAccionesPage } from '../../pages/gestion-acciones.page';

/** [grupo de la acción, ¿es auditor del plan?, opción principal esperada] (botonAuditor, gestion-acciones.utilidades.ts). */
const CASOS: [string, boolean, string][] = [
  ['PENDIENTE_HABILITAR', true, 'Habilitar Cargue'],
  ['EN_REVISION', true, 'Calificar'],
  ['CALIFICADAS', true, 'Ver Calificación'],
  ['CARGUE_ABIERTO', true, 'Ver Acción'],
  ['PENDIENTE_HABILITAR', false, 'Ver Acción'],
  ['EN_REVISION', false, 'Ver Acción'],
];

test(
  'la opción principal de cada acción depende de su estado y de si el auditor está asignado al plan',
  { tag: ['@plan-mejoramiento', '@auditor', '@lectura', '@simulado'] },
  async ({ page, escriturasBloqueadas, simularGet }, testInfo) => {
    let caso = CASOS[0];
    await simularGet(/\/gestion-accion\/auditor\/[^/?]+\?/, (data) =>
      Array.isArray(data) ? data.map((a) => ({ ...a, grupo: caso[0], auditor_plan_asignado: caso[1] })) : data,
    );
    const gestion = new GestionAccionesPage(page);

    for (const [grupo, asignado, esperada] of CASOS) {
      await test.step(`${grupo} ${asignado ? 'con' : 'sin'} asignación al plan (simulado): «${esperada}»`, async () => {
        caso = [grupo, asignado, esperada];
        await gestion.abrir();
        await expect(gestion.filas.first()).toBeVisible({ timeout: 60_000 });
        const opciones = await gestion.opcionesMenuFila(gestion.filas.first());
        expect(opciones[0]).toBe(esperada);
        // «Ver Acción» y «Ver historial» acompañan siempre a la opción principal
        expect(opciones).toContain('Ver Acción');
        expect(opciones.at(-1)).toBe('Ver historial');
        await testInfo.attach(`menú de una acción ${grupo} (${asignado ? 'asignado' : 'no asignado'})`, { body: await page.screenshot(), contentType: 'image/png' });
      });
    }

    expect(escriturasBloqueadas).toEqual([]);
  },
);
