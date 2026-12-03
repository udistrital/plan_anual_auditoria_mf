// spec: e2e/specs/mejoras-plan-mejoramiento-959.plan.md
import { test, expect } from '../../core/fixtures';
import { FormularPlanPage } from '../../pages/formular-plan.page';
import { AUDITORIA_FORMULACION, esGetHallazgosTabla, GET_PLAN, planEnCreando } from './formulacion';

/** Texto plano aproximado de una descripción (HTML o texto) para compararla con lo que muestra el modal. */
const aTexto = (valor: string) => valor.replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim();

test(
  'el modal de acción muestra el título del hallazgo y no su descripción larga',
  { tag: ['@plan-mejoramiento', '@jefe-dependencia', '@lectura', '@simulado'] },
  async ({ page, escriturasBloqueadas, simularGet }, testInfo) => {
    await simularGet(GET_PLAN, planEnCreando);
    const plan = new FormularPlanPage(page);
    const hallazgos = page.waitForResponse((r) => r.request().method() === 'GET' && esGetHallazgosTabla(r.url()), { timeout: 90_000 });
    await test.step('abre Registrar plan de un plan en Creando (simulado)', () => plan.abrir(AUDITORIA_FORMULACION));
    const primero = ((await (await hallazgos).json())?.Data ?? [])[0];
    expect(primero?.titulo, 'el primer hallazgo del plan de prueba debe tener título (dato semilla)').toBeTruthy();

    await test.step('«Agregar acción» muestra el título del hallazgo en la sección 1', async () => {
      const modal = await plan.abrirAgregarAccion(plan.filasHallazgo.first());
      await expect(modal.textoHallazgo).toContainText(String(primero.titulo).trim());
      const descripcion = aTexto(String(primero.descripcion ?? ''));
      if (descripcion && !descripcion.startsWith('http') && descripcion !== String(primero.titulo).trim()) {
        await expect(modal.textoHallazgo).not.toContainText(descripcion.slice(0, 80));
      }
      await testInfo.attach('título del hallazgo en el modal', { body: await page.screenshot(), contentType: 'image/png' });
      await modal.descartar();
    });

    expect(escriturasBloqueadas).toEqual([]);
  },
);
