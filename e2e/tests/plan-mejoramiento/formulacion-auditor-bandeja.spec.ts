// spec: e2e/specs/formulacion-planes-por-rol.plan.md
import { test, expect } from '../../core/fixtures';
import { FormulacionPlanesPage, GET_LISTADO_FORMULACION } from '../../pages/formulacion-planes.page';

test(
  'el auditor ve la «Bandeja de Revisión y Dictamen de Planes» con sus indicadores y solo las auditorías asignadas',
  { tag: ['@plan-mejoramiento', '@auditor', '@lectura'] },
  async ({ page, escriturasBloqueadas }, testInfo) => {
    const bandeja = new FormulacionPlanesPage(page);
    const consultas: string[] = [];
    page.on('request', (r) => {
      const u = new URL(r.url());
      if (r.method() === 'GET' && GET_LISTADO_FORMULACION.test(u.pathname + u.search)) consultas.push(decodeURIComponent(u.search));
    });

    await test.step('abre Formulación de planes', async () => {
      await bandeja.abrir('Bandeja de Revisión y Dictamen de Planes');
      await expect(bandeja.etiqueta).toHaveText('Rol Auditor OCI • Revisión y Dictamen');
      await testInfo.attach('bandeja de revisión del auditor', { body: await page.screenshot(), contentType: 'image/png' });
    });

    await test.step('el auditor pide solo las auditorías asignadas', () => {
      expect(consultas.at(-1)).toContain('alcance=asignadas');
    });

    await test.step('muestra los cuatro indicadores y los chips de acceso rápido con su cuenta', async () => {
      await expect(bandeja.indicadores).toHaveCount(4);
      for (const titulo of ['Planes pendientes de revisión', 'En formulación', 'Con observaciones', 'Planes aprobados']) {
        expect(await bandeja.valorIndicador(titulo), titulo).toBeGreaterThanOrEqual(0);
      }
      await expect(bandeja.chipsAccesoRapido).toHaveText([/Todos \(\d+\)/, /Pendientes \(\d+\)/, /Con Observaciones \(\d+\)/, /En Formulación \(\d+\)/, /Sin Plan \(\d+\)/, /Aprobados \(\d+\)/]);
    });

    await test.step('el chip «Todos» coincide con el total de la tabla', async () => {
      const todos = await bandeja.cuentaChip(/Todos/);
      await expect(bandeja.totalRegistros).toContainText(`${todos} Registros`);
    });

    await test.step('«Flujo del plan» explica Recepción, Evaluación y Dictamen', async () => {
      const modal = await bandeja.abrirFlujo('Flujo Metodológico de Evaluación y Dictamen OCI');
      for (const paso of ['Recepción y Asignación', 'Evaluación', 'Dictamen & Decisión']) await expect(modal.getByText(paso, { exact: true })).toBeVisible();
      await modal.getByRole('button', { name: 'Entendido' }).click();
      await expect(modal).toBeHidden();
    });

    expect(escriturasBloqueadas).toEqual([]);
  },
);
