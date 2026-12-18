// spec: e2e/specs/ejecutores-por-dependencia.plan.md
import { test, expect } from '../../core/fixtures';
import { EjecutoresDependenciaPage, RUTA_EJECUTORES } from '../../pages/ejecutores.page';
import { simularListadoEjecutores } from './ejecutores';

test(
  'asignar un ejecutor exige encontrar primero al usuario; cancelar regresa al listado',
  { tag: ['@plan-mejoramiento', '@jefe-dependencia', '@lectura', '@simulado'] },
  async ({ page, escriturasBloqueadas }, testInfo) => {
    await simularListadoEjecutores(page);
    const ejecutores = new EjecutoresDependenciaPage(page);
    await test.step('desde el listado, «Asignar Ejecutor» abre el formulario de asignación', async () => {
      await ejecutores.abrir();
      await ejecutores.botonAsignar.click();
      await expect(page).toHaveURL(new RegExp(`${RUTA_EJECUTORES}/asignar-ejecutor$`));
      await expect(page.getByRole('heading', { name: 'Asignar Ejecutor' })).toBeVisible();
      await testInfo.attach('formulario para asignar un ejecutor', { body: await page.screenshot(), contentType: 'image/png' });
    });

    await test.step('el formulario ofrece documento, correo, nombre y dependencia', async () => {
      await expect(page.getByLabel('Documento de identidad')).toBeVisible();
      await expect(page.getByLabel('Correo')).toBeVisible();
      await expect(page.getByLabel('Nombres y Apellidos')).toBeVisible();
      await expect(page.getByText('Busque al usuario ingresando su documento o correo electrónico')).toBeVisible();
    });

    await test.step('«Asignar» sin haber encontrado al usuario avisa que primero hay que buscarlo y no guarda nada', async () => {
      // El botón solo se deshabilita mientras guarda; la validación es el aviso que sale al hacer clic.
      await page.getByRole('button', { name: /^\s*save\s*Asignar\s*$|Asignar$/ }).last().click();
      const aviso = page.locator('.swal2-popup');
      await expect(aviso.getByText('Primero busca al usuario por documento o correo.')).toBeVisible();
      await aviso.getByRole('button', { name: 'Aceptar' }).click();
      await expect(aviso).toHaveCount(0);
    });

    await test.step('«Cancelar» regresa al listado de ejecutores', async () => {
      await page.getByRole('button', { name: 'Cancelar' }).click();
      await expect(page).toHaveURL(new RegExp(`${RUTA_EJECUTORES}$`));
      await expect(ejecutores.titulo).toBeVisible();
    });

    expect(escriturasBloqueadas).toEqual([]);
  },
);
