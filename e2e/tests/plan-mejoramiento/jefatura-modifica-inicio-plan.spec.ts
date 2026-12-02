// spec: e2e/specs/mejoras-plan-mejoramiento-959.plan.md
import { test, expect } from '../../core/fixtures';
import { VerPlanPage } from '../../pages/ver-plan.page';
import { AUDITORIA_FORMULACION, GET_PLAN, planEnCreando } from './formulacion';

test(
  'la Jefatura OCI ve el botón para modificar la fecha de inicio mientras el plan no está aprobado',
  { tag: ['@plan-mejoramiento', '@jefe-oci', '@lectura', '@simulado'] },
  async ({ page, escriturasBloqueadas, simularGet }, testInfo) => {
    await simularGet(GET_PLAN, planEnCreando);
    const verPlan = new VerPlanPage(page);
    await test.step('abre Ver Plan de un plan en Creando (simulado)', () => verPlan.abrir(AUDITORIA_FORMULACION));

    await test.step('muestra el inicio del plan y el botón de modificarlo', async () => {
      await expect(verPlan.inicioDelPlan).toBeVisible();
      await expect(verPlan.botonModificarInicio).toBeVisible();
      await testInfo.attach('inicio del plan con botón para la Jefatura OCI', { body: await page.screenshot(), contentType: 'image/png' });
    });

    await test.step('el modal no permite guardar sin cambiar la fecha y solo admite días hábiles', async () => {
      const modal = await verPlan.abrirModificarInicio();
      await expect(modal.botonGuardar).toBeDisabled();
      // un mes tiene al menos 8 fines de semana deshabilitados (más los festivos)
      expect(await modal.diasDeshabilitados()).toBeGreaterThanOrEqual(8);
      await testInfo.attach('calendario con fines de semana y festivos deshabilitados', { body: await page.screenshot(), contentType: 'image/png' });

      await test.step('al elegir otro día hábil se habilita «Guardar nueva fecha» (sin guardar)', async () => {
        await modal.elegirUltimoDiaHabil();
        await expect(modal.botonGuardar).toBeEnabled();
        await testInfo.attach('modal con la nueva fecha elegida', { body: await page.screenshot(), contentType: 'image/png' });
      });
      await modal.botonCancelar.click();
      await expect(modal.dialogo).toBeHidden();
    });

    expect(escriturasBloqueadas).toEqual([]);
  },
);
