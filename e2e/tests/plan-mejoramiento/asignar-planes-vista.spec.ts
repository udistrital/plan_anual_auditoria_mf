// spec: e2e/specs/formulacion-planes-por-rol.plan.md
import { test, expect } from '../../core/fixtures';
import { ShellPage } from '../../pages/shell.page';
import { FormulacionPlanesPage, GET_LISTADO_FORMULACION } from '../../pages/formulacion-planes.page';
import { ASIGNAR_PLANES_ASIGNACION, FORMULACION_PLANES_AUDITOR } from '../navegacion/fases';

/**
 * #978: «Asignar Planes» vuelve a tener su propia vista (AsignarPlanesComponent), con el estilo actual: filtros,
 * chips «Auditores del plan» (filtran en la página) y un botón «Asignar» por plan. Formulación de Planes no cambia.
 * Solo lectura: abre el modal y lo cierra sin guardar.
 */
for (const rol of ['jefe-oci', 'auditor-experto']) {
  test(
    `${rol}: «Asignar Planes» abre su vista, filtra por auditores del plan y asigna desde cada fila`,
    { tag: ['@plan-mejoramiento', '@navegacion', `@${rol}`, '@lectura'] },
    async ({ page, escriturasBloqueadas }, testInfo) => {
      const shell = new ShellPage(page);
      const bandeja = new FormulacionPlanesPage(page);
      const consultas: string[] = [];
      page.on('request', (r) => {
        const u = new URL(r.url());
        if (r.method() === 'GET' && GET_LISTADO_FORMULACION.test(u.pathname + u.search)) consultas.push(decodeURIComponent(u.search));
      });
      const esperarListado = () =>
        page.waitForResponse(
          (r) => r.request().method() === 'GET' && GET_LISTADO_FORMULACION.test(new URL(r.url()).pathname + new URL(r.url()).search),
          { timeout: 90_000 },
        );
      const chip = (nombre: RegExp) => page.locator('.acceso-rapido').getByRole('button', { name: nombre });
      const cantidad = async (nombre: RegExp) => Number((await chip(nombre).innerText()).match(/\((\d+)\)/)?.[1] ?? NaN);
      await shell.abrirInicio();

      await test.step('Planes de Mejoramiento › Asignar Planes abre la vista de asignación', async () => {
        const listado = esperarListado();
        await shell.navegarPorMenu(...ASIGNAR_PLANES_ASIGNACION.menu);
        await expect(page).toHaveURL(new RegExp(`${ASIGNAR_PLANES_ASIGNACION.url}$`));
        await expect(shell.tituloPantalla).toHaveText(ASIGNAR_PLANES_ASIGNACION.titulo, { timeout: 30_000 });
        await expect(bandeja.etiqueta).toHaveText(/Asignación de Auditores/);
        await expect(page.getByText(/Planes de Mejoramiento \/ Asignar Planes/)).toBeVisible();
        await expect(bandeja.indicadores).toHaveCount(0);
        await listado;
        expect(consultas.at(-1), 'una sola consulta con todas las auditorías').toContain('limit=0');
        await expect(bandeja.filas.first().or(bandeja.sinResultados)).toBeVisible({ timeout: 60_000 });
        await page.evaluate(() => window.scrollTo(0, 0));
        await testInfo.attach(`1 Asignar Planes - encabezado y filtros (${rol})`, { body: await page.screenshot(), contentType: 'image/png' });
      });

      await test.step('cada plan tiene el botón «Asignar», sin menú de opciones', async () => {
        const filas = await bandeja.filas.count();
        test.skip(filas === 0, 'No hay auditorías finalizadas en la vigencia.');
        await expect(bandeja.filas.first().getByRole('button', { name: /Asignar auditores del plan/ })).toBeVisible();
        await expect(bandeja.filas.locator('mat-icon', { hasText: 'more_vert' })).toHaveCount(0);
        await bandeja.filas.first().scrollIntoViewIfNeeded();
        await testInfo.attach(`2 Asignar Planes - tabla (${rol})`, { body: await page.screenshot(), contentType: 'image/png' });
      });

      await test.step('los chips «Auditores del plan» filtran en la página, sin otra consulta', async () => {
        const antes = consultas.length;
        const [todos, sin, con] = [await cantidad(/^Todos/), await cantidad(/^Sin auditores/), await cantidad(/^Con auditores/)];
        expect(sin + con).toBe(todos);

        await chip(/^Con auditores/).click();
        await expect(chip(/^Con auditores/)).toHaveAttribute('aria-pressed', 'true');
        await expect(page.locator('.chip-sin-auditores')).toHaveCount(0);

        await chip(/^Sin auditores/).click();
        if (sin === 0) await expect(bandeja.sinResultados).toBeVisible();
        else await expect(page.locator('.chip-sin-auditores').first()).toBeVisible();
        await testInfo.attach(`3 Asignar Planes - filtro sin auditores (${rol})`, { body: await page.screenshot(), contentType: 'image/png' });

        await chip(/^Todos/).click();
        expect(consultas.length, 'filtrar no vuelve a consultar el MID').toBe(antes);
      });

      await test.step('«Asignar» abre el modal de asignación (se cierra sin guardar)', async () => {
        const boton = bandeja.filas.getByRole('button', { name: /Asignar auditores del plan/ }).and(page.locator(':enabled')).first();
        test.skip((await boton.count()) === 0, 'Ningún plan admite cambios de auditores.');
        await boton.click();
        const modal = page.locator('mat-dialog-container').filter({ has: page.locator('app-modal-asignacion-auditores') });
        await expect(modal.getByText('Auditor(es) Responsables Plan')).toBeVisible({ timeout: 30_000 });
        await expect(modal.getByRole('button', { name: 'Agregar auditor' })).toBeEnabled({ timeout: 60_000 });
        await modal.locator('.auditores-lista').nth(1).scrollIntoViewIfNeeded();
        await testInfo.attach(`4 Asignar Planes - modal (${rol})`, { body: await page.screenshot(), contentType: 'image/png' });
        await modal.getByRole('button', { name: /No, cerrar/ }).click();
        await expect(modal).toBeHidden();
      });

      await test.step('Formulación de planes sigue siendo la bandeja de revisión y dictamen', async () => {
        const listado = esperarListado();
        await shell.navegarPorMenu(...FORMULACION_PLANES_AUDITOR.menu);
        await expect(page).toHaveURL(new RegExp(`${FORMULACION_PLANES_AUDITOR.url}$`));
        await expect(shell.tituloPantalla).toHaveText(FORMULACION_PLANES_AUDITOR.titulo, { timeout: 30_000 });
        await listado;
        await expect(bandeja.indicadores.first()).toBeVisible();
        await page.evaluate(() => window.scrollTo(0, 0));
        await testInfo.attach(`5 Formulación de planes sin cambios (${rol})`, { body: await page.screenshot(), contentType: 'image/png' });
      });

      expect(escriturasBloqueadas, 'esta prueba no guarda nada').toEqual([]);
    },
  );
}
