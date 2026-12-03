// spec: e2e/specs/ejecutores-por-dependencia.plan.md
import { test, expect } from '../../core/fixtures';
import { EjecutoresDependenciaPage } from '../../pages/ejecutores.page';
import { simularListadoEjecutores } from './ejecutores';

test(
  'el jefe de dependencia consulta los ejecutores por dependencia y puede asignar o quitar',
  { tag: ['@plan-mejoramiento', '@jefe-dependencia', '@lectura', '@simulado'] },
  async ({ page, escriturasBloqueadas }, testInfo) => {
    await simularListadoEjecutores(page);
    const ejecutores = new EjecutoresDependenciaPage(page);
    await test.step('abre Ejecutores por dependencia (listado simulado)', async () => {
      await ejecutores.abrir();
      await expect(ejecutores.paneles).toHaveCount(2);
      await expect(ejecutores.paneles.first()).toContainText('DEPENDENCIA SIMULADA UNO');
      await expect(ejecutores.paneles.first()).toContainText('1 ejecutor(es)');
      await expect(ejecutores.paneles.nth(1)).toContainText('Sin asignar');
      await testInfo.attach('listado de ejecutores por dependencia', { body: await page.screenshot(), contentType: 'image/png' });
    });

    await test.step('quien gestiona ve «Asignar Ejecutor», «Asignar» y «Ver planes» en cada dependencia', async () => {
      await expect(ejecutores.botonAsignar).toBeVisible();
      await expect(ejecutores.botonesAsignarPanel).toHaveCount(2);
      await expect(ejecutores.botonesVerPlanes).toHaveCount(2);
    });

    await test.step('al abrir la dependencia se ven sus ejecutores y la opción de quitarlos', async () => {
      await ejecutores.paneles.first().locator('mat-expansion-panel-header').click();
      await expect(ejecutores.paneles.first()).toContainText('Código de dependencia: 101');
      await expect(ejecutores.paneles.first()).toContainText('ejecutor.simulado@udistrital.edu.co');
      await expect(ejecutores.botonesQuitar).toHaveCount(1);
      await testInfo.attach('dependencia con su ejecutor', { body: await page.screenshot(), contentType: 'image/png' });
    });

    await test.step('buscar una dependencia que no existe avisa y ofrece volver al listado completo', async () => {
      await ejecutores.busqueda.fill('zzz-dependencia-inexistente');
      await ejecutores.busqueda.press('Enter');
      await expect(ejecutores.sinResultados).toBeVisible({ timeout: 60_000 });
      await expect(ejecutores.botonVerListadoCompleto).toBeVisible();
      await ejecutores.botonVerListadoCompleto.click();
      await expect(ejecutores.busqueda).toHaveValue('');
      await expect(ejecutores.paneles).toHaveCount(2);
    });

    expect(escriturasBloqueadas).toEqual([]);
  },
);
