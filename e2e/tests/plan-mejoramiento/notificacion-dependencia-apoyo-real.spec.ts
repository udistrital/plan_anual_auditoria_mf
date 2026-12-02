// spec: e2e/specs/notificaciones-plan-mejoramiento-959.plan.md
import { expect, test } from '../../core/fixtures';
import { resolverAlertas } from '../../pages/alertas';
import { FormularPlanPage } from '../../pages/formular-plan.page';
import { esperarCorreo, sembrarEscenario, vigilarCorreos } from './correos';
import { sembrarAcciones } from './semilla-ciclo';

/**
 * NOT-003 con envío real: el auditado edita una acción y vincula una dependencia de apoyo; sale el correo «dependencia de apoyo»
 * hacia el buzón de prueba (en producción iría a los jefes y asistentes de la dependencia vinculada).
 *
 * @simulado solo en el guardado de la acción: el gateway de pruebas aún no tiene registrado `PUT accion-mejora/{id}` del MID, así
 * que ese único PUT se responde en la página. El responsable de apoyo se crea de verdad por el CRUD (y se borra con la acción),
 * y la consulta de destinatarios, el servicio de correo y el envío son reales.
 */
test(
  'el auditado vincula una dependencia de apoyo a una acción y sale el correo de dependencia de apoyo solo al buzón de prueba',
  { tag: ['@plan-mejoramiento', '@jefe-dependencia', '@escritura', '@simulado', '@notificaciones'] },
  async ({ page, request, comoRol, limpieza }, testInfo) => {
    test.setTimeout(10 * 60_000);
    const { plan, api, asignadoPor } = await sembrarEscenario({ page, request, comoRol, limpieza });
    await sembrarAcciones(api, plan, asignadoPor);
    const enviados = vigilarCorreos(page);

    let edicion: any = null;
    await page.route(/\/accion-mejora\/[a-f0-9]+(\?|$)/, async (route) => {
      if (route.request().method() !== 'PUT') return route.fallback();
      edicion = route.request().postDataJSON();
      await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ Success: true, Status: 200, Message: 'ok', Data: {} }) });
    });

    const registrar = new FormularPlanPage(page);
    await test.step('abre Registrar plan con las dos acciones sembradas', async () => {
      await registrar.abrir(plan.auditoriaId);
      await registrar.expandirHallazgo(registrar.filasHallazgo.first());
      await expect(registrar.filasAccion.first()).toBeVisible({ timeout: 60_000 });
    });

    const modal = await test.step('abre «Editar Acción» de la primera', () => registrar.abrirEditarAccion(registrar.filasAccion.first()));

    await test.step('marca «Sí» en dependencias corresponsables, elige una dependencia de apoyo y la vincula', async () => {
      await modal.apoyoSi.scrollIntoViewIfNeeded();
      await modal.apoyoSi.check();
      await expect(modal.selectorApoyo).toBeVisible();
      await modal.selectorApoyo.click();
      const opcion = page.getByRole('option').filter({ hasNotText: /Buscar|No hay opciones/ }).first();
      await expect(opcion).toBeVisible({ timeout: 60_000 });
      await opcion.click();
      await modal.botonVincular.click();
      await expect(modal.chipsApoyo).toHaveCount(1);
      await testInfo.attach('dependencia de apoyo vinculada', { body: await page.screenshot(), contentType: 'image/png' });
    });

    await test.step('guarda la acción', async () => {
      await modal.botonGuardar.click();
      await resolverAlertas(page);
      await expect(modal.dialogo).toBeHidden();
      expect(edicion, 'el MF envió la edición de la acción al MID').toBeTruthy();
    });

    await test.step('salió el correo «dependencia de apoyo» solo al buzón de prueba', async () => {
      const correo = await esperarCorreo(enviados, 'SISIFO_PM_DEPENDENCIA_APOYO');
      await testInfo.attach('correo enviado (dependencia de apoyo)', { body: JSON.stringify({ ...correo, variables: Object.keys(correo.variables) }, null, 2), contentType: 'application/json' });
    });
  },
);
