// spec: e2e/specs/mejoras-plan-mejoramiento-959.plan.md
import { test, expect } from '../../core/fixtures';
import { FormularPlanPage } from '../../pages/formular-plan.page';
import { AUDITORIA_FORMULACION, GET_PLAN, INICIO_PLAN_SIMULADO, planEnCreando, simularInicioPlan } from './formulacion';

test(
  'el modal de la acción parte del inicio del plan y limita la fecha límite a 12 meses',
  { tag: ['@plan-mejoramiento', '@jefe-dependencia', '@lectura', '@simulado'] },
  async ({ page, escriturasBloqueadas, simularGet }, testInfo) => {
    await simularGet(GET_PLAN, planEnCreando);
    await simularInicioPlan(page);
    const plan = new FormularPlanPage(page);
    await test.step('abre Registrar plan de un plan en Creando con inicio 01/12/2026 (simulado)', () => plan.abrir(AUDITORIA_FORMULACION));

    await test.step('«Agregar acción» muestra el inicio del plan y no deja editarlo', async () => {
      const modal = await plan.abrirAgregarAccion(plan.filasHallazgo.first());
      await expect(modal.fechaInicio).toHaveValue(/0?1\/0?12\/2026|12\/0?1\/2026|2026-12-01/);
      await expect(modal.fechaInicio).toBeDisabled();

      await test.step('la fecha límite es obligatoria y editable', async () => {
        await expect(modal.fechaLimite).toBeEnabled();
        await expect(modal.fechaLimite).not.toHaveValue('');
      });

      await test.step('el selector solo admite desde el inicio hasta 12 meses después', async () => {
        await expect(modal.fechaLimite).toHaveAttribute('min', '2026-12-01');
        await expect(modal.fechaLimite).toHaveAttribute('max', '2027-12-01');
      });

      await modal.fechaLimite.scrollIntoViewIfNeeded();
      await testInfo.attach('inicio del plan y fecha límite de ejecución en el modal', { body: await page.screenshot(), contentType: 'image/png' });
      await modal.descartar();
    });

    expect(INICIO_PLAN_SIMULADO).toContain('2026-12-01');
    expect(escriturasBloqueadas).toEqual([]);
  },
);
