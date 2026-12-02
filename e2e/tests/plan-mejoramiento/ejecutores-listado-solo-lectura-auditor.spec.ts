// spec: e2e/specs/ejecutores-por-dependencia.plan.md
import { test, expect } from '../../core/fixtures';
import { EjecutoresDependenciaPage } from '../../pages/ejecutores.page';
import { simularListadoEjecutores } from './ejecutores';

test(
  'quien no es jefe ni asistente de dependencia consulta los ejecutores sin poder asignar ni quitar',
  { tag: ['@plan-mejoramiento', '@auditor', '@lectura', '@simulado'] },
  async ({ page, escriturasBloqueadas }, testInfo) => {
    await simularListadoEjecutores(page);
    const ejecutores = new EjecutoresDependenciaPage(page);
    await test.step('abre Ejecutores por dependencia (listado simulado)', async () => {
      await ejecutores.abrir();
      await expect(ejecutores.paneles).toHaveCount(2);
    });

    await test.step('no hay «Asignar Ejecutor» ni «Asignar» por dependencia; «Ver planes» sí', async () => {
      await expect(ejecutores.botonAsignar).toHaveCount(0);
      await expect(ejecutores.botonesAsignarPanel).toHaveCount(0);
      await expect(ejecutores.botonesVerPlanes).toHaveCount(2);
    });

    await test.step('al abrir la dependencia se ve el ejecutor pero no la opción de quitarlo', async () => {
      await ejecutores.paneles.first().locator('mat-expansion-panel-header').click();
      await expect(ejecutores.paneles.first()).toContainText('ejecutor.simulado@udistrital.edu.co');
      await expect(ejecutores.botonesQuitar).toHaveCount(0);
      await testInfo.attach('ejecutores en solo lectura', { body: await page.screenshot(), contentType: 'image/png' });
    });

    expect(escriturasBloqueadas).toEqual([]);
  },
);
