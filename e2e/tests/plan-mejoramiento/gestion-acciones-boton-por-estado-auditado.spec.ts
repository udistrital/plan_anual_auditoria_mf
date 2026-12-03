// spec: e2e/specs/gestion-acciones.plan.md
import { test, expect } from '../../core/fixtures';
import { GestionAccionesPage } from '../../pages/gestion-acciones.page';

/** [grupo de la acción, opción principal esperada] (botonAuditado, gestion-acciones.utilidades.ts). */
const CASOS: [string, string][] = [
  ['CARGUE_ABIERTO', 'Registrar Avances'],
  ['CALIFICADAS', 'Ver Calificación'],
  ['PENDIENTE_HABILITAR', 'Ver Acción'],
  ['EN_REVISION', 'Ver Acción'],
];

test(
  'la opción principal de cada acción del auditado depende de su estado: solo con el cargue abierto puede registrar avances',
  { tag: ['@plan-mejoramiento', '@jefe-dependencia', '@lectura', '@simulado'] },
  async ({ page, escriturasBloqueadas, simularGet }, testInfo) => {
    let grupoActual = CASOS[0][0];
    await simularGet(/\/gestion-accion\/auditado\/[^/?]+\/[^/?]+\?/, (data) =>
      Array.isArray(data) ? data.map((a) => ({ ...a, grupo: grupoActual })) : data,
    );
    const gestion = new GestionAccionesPage(page);

    for (const [grupo, esperada] of CASOS) {
      await test.step(`acción ${grupo} (simulado): «${esperada}»`, async () => {
        grupoActual = grupo;
        await gestion.abrir();
        await expect(gestion.filas.first()).toBeVisible({ timeout: 60_000 });
        const opciones = await gestion.opcionesMenuFila(gestion.filas.first());
        expect(opciones[0]).toBe(esperada);
        expect(opciones.at(-1)).toBe('Ver historial');
        await testInfo.attach(`menú de una acción ${grupo} del auditado`, { body: await page.screenshot(), contentType: 'image/png' });
      });
    }

    expect(escriturasBloqueadas).toEqual([]);
  },
);
