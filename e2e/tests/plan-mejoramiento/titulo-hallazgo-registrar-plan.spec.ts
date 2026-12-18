// spec: e2e/specs/mejoras-plan-mejoramiento-959.plan.md
import { test, expect } from '../../core/fixtures';
import { FormularPlanPage } from '../../pages/formular-plan.page';
import { AUDITORIA_FORMULACION, esGetHallazgosTabla, GET_PLAN, planEnCreando } from './formulacion';

/** Texto plano aproximado de una descripción (HTML o texto) para compararla con lo que muestra la pantalla. */
const aTexto = (valor: string) => valor.replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim();

test(
  'la tabla de Registrar plan y el modal Remitir Hallazgo muestran el título del hallazgo y no su descripción larga',
  { tag: ['@plan-mejoramiento', '@jefe-dependencia', '@lectura', '@simulado'] },
  async ({ page, escriturasBloqueadas, simularGet }, testInfo) => {
    await simularGet(GET_PLAN, planEnCreando);
    const plan = new FormularPlanPage(page);
    const hallazgos = page.waitForResponse((r) => r.request().method() === 'GET' && esGetHallazgosTabla(r.url()), { timeout: 90_000 });
    await test.step('abre Registrar plan de un plan en Creando (simulado)', () => plan.abrir(AUDITORIA_FORMULACION));
    const primero = ((await (await hallazgos).json())?.Data ?? [])[0];
    const titulo = String(primero?.titulo ?? '').trim();
    expect(titulo, 'el primer hallazgo del plan de prueba debe tener título (dato semilla)').toBeTruthy();
    const descripcion = aTexto(String(primero?.descripcion ?? ''));
    const hayDescripcionDistinta = !!descripcion && !descripcion.startsWith('http') && descripcion !== titulo;

    const fila = plan.filasHallazgo.first();
    await test.step('la fila del hallazgo muestra el título en la tabla', async () => {
      await expect(fila).toContainText(titulo);
      if (hayDescripcionDistinta) {
        await expect(fila).not.toContainText(descripcion.slice(0, 80));
      }
      await testInfo.attach('título del hallazgo en la tabla', { body: await page.screenshot(), contentType: 'image/png' });
    });

    const modal = page.locator('mat-dialog-container').filter({ has: page.locator('app-modal-remitir-hallazgo') });
    await test.step('«Remitir Hallazgo» muestra el chip «Hallazgo N» y el título', async () => {
      await plan.elegirOpcionHallazgo(fila, /Remitir Hallazgo/);
      await expect(modal.getByText('Remitir Hallazgo').first()).toBeVisible({ timeout: 30_000 });
      const bloque = modal.locator('.info-hallazgo .hallazgo');
      await expect(bloque.locator('.chip-hallazgo')).toContainText(/Hallazgo\s+\S+/);
      await expect(bloque).toContainText(titulo);
      if (hayDescripcionDistinta) {
        await expect(modal).not.toContainText(descripcion.slice(0, 80));
      }
      await testInfo.attach('título del hallazgo en Remitir Hallazgo', { body: await page.screenshot(), contentType: 'image/png' });
    });

    await test.step('«Cancelar» cierra el modal sin remitir', async () => {
      await modal.getByRole('button', { name: /Cancelar/ }).click();
      await expect(modal).toBeHidden();
    });

    expect(escriturasBloqueadas, 'la remisión es irreversible: solo se debe ver el modal').toEqual([]);
  },
);
