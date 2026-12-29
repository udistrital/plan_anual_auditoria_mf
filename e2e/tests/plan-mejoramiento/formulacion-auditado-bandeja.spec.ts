// spec: e2e/specs/formulacion-planes-por-rol.plan.md
import { test, expect } from '../../core/fixtures';
import { FormulacionPlanesPage } from '../../pages/formulacion-planes.page';

test(
  'el jefe de dependencia ve su bandeja «Registro de Planes de Mejoramiento» con indicadores, filtros y el flujo del plan',
  { tag: ['@plan-mejoramiento', '@jefe-dependencia', '@lectura'] },
  async ({ page, escriturasBloqueadas }, testInfo) => {
    const bandeja = new FormulacionPlanesPage(page);
    await test.step('abre Formulación de planes', async () => {
      await bandeja.abrir('Registro de Planes de Mejoramiento');
      await expect(bandeja.etiqueta).toHaveText('Informe Final Finalizado');
      await testInfo.attach('bandeja del auditado', { body: await page.screenshot(), contentType: 'image/png' });
    });

    await test.step('muestra los cuatro indicadores del auditado', async () => {
      await expect(bandeja.indicadores).toHaveCount(4);
      for (const titulo of ['Auditorías finalizadas', 'Planes sin formular', 'En revisión por auditor', 'Planes aprobados']) {
        expect(await bandeja.valorIndicador(titulo), titulo).toBeGreaterThanOrEqual(0);
      }
    });

    await test.step('los filtros traen vigencia, tipo de evaluación, dependencia y estado del plan', async () => {
      await expect(bandeja.campoVigencia).toBeVisible();
      await expect(bandeja.campoTipo).toContainText('Auditoría Interna');
      await expect(bandeja.busqueda).toBeVisible();
      await expect(bandeja.campoEstado).toContainText('Todos los estados');
      // #987: el Jefe y el Asistente de dependencia tienen además «Hallazgos remitidos (N)»
      await expect(bandeja.chipsAccesoRapido).toHaveText([/Todos/, /Sin Formular \(\d+\)/, /En Formulación \(\d+\)/, /Enviados para Aprobación \(\d+\)/, /Aprobados \(\d+\)/, /Hallazgos remitidos \(\d+\)/]);
    });

    await test.step('la tabla titula «Auditorías Finalizadas» y cuenta sus registros', async () => {
      await expect(page.locator('h6.seccion-titulo').filter({ hasText: 'Auditorías Finalizadas' })).toBeVisible();
      await expect(bandeja.totalRegistros).toContainText(/\d+ Registros/);
    });

    await test.step('«Flujo del plan» explica Formulación, Revisión Auditor y Seguimiento', async () => {
      const modal = await bandeja.abrirFlujo('Flujo Institucional del Plan de Mejoramiento');
      for (const paso of ['Formulación', 'Revisión Auditor', 'Seguimiento']) await expect(modal.getByText(paso, { exact: true })).toBeVisible();
      await testInfo.attach('flujo del plan para el auditado', { body: await page.screenshot(), contentType: 'image/png' });
      await modal.getByRole('button', { name: 'Entendido' }).click();
      await expect(modal).toBeHidden();
    });

    expect(escriturasBloqueadas).toEqual([]);
  },
);
