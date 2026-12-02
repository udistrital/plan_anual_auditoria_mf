// spec: e2e/specs/formulacion-planes-por-rol.plan.md
import { test, expect } from '../../core/fixtures';
import { FormulacionPlanesPage } from '../../pages/formulacion-planes.page';

test(
  'los filtros de la bandeja del auditado acotan los planes y «Limpiar filtros» los restaura',
  { tag: ['@plan-mejoramiento', '@jefe-dependencia', '@lectura'] },
  async ({ page, escriturasBloqueadas }, testInfo) => {
    const bandeja = new FormulacionPlanesPage(page);
    let total = 0;
    await test.step('abre Formulación de planes', async () => {
      await bandeja.abrir('Registro de Planes de Mejoramiento');
      total = Number(((await bandeja.totalRegistros.innerText()).match(/\d+/) ?? ['0'])[0]);
    });

    await test.step('buscar una dependencia que no existe deja la tabla vacía', async () => {
      await bandeja.busqueda.fill('zzz-dependencia-inexistente');
      await expect(bandeja.sinResultados).toBeVisible({ timeout: 60_000 });
      await expect(bandeja.totalRegistros).toContainText('0 Registros');
      await testInfo.attach('búsqueda sin resultados', { body: await page.screenshot(), contentType: 'image/png' });
    });

    await test.step('«Limpiar filtros» devuelve todos los registros', async () => {
      await bandeja.botonLimpiar.click();
      await expect(bandeja.busqueda).toHaveValue('');
      await expect(bandeja.totalRegistros).toContainText(`${total} Registros`, { timeout: 60_000 });
    });

    await test.step('el chip «Aprobados» filtra solo los planes aprobados', async () => {
      const aprobados = await bandeja.cuentaChip(/Aprobados/);
      await bandeja.chipsAccesoRapido.filter({ hasText: /Aprobados/ }).click();
      await expect(bandeja.campoEstado).toContainText('Aprobados');
      await expect(bandeja.totalRegistros).toContainText(`${aprobados} Registros`, { timeout: 60_000 });
      if (aprobados) await expect(bandeja.filas.first()).toContainText(/Aprobado/);
      await testInfo.attach('filtro por estado «Aprobados»', { body: await page.screenshot(), contentType: 'image/png' });
    });

    expect(escriturasBloqueadas).toEqual([]);
  },
);
