// spec: e2e/specs/notificaciones-plan-mejoramiento-959.plan.md
import { expect, test } from '../../core/fixtures';
import { resolverAlertas } from '../../pages/alertas';
import { FormularPlanPage } from '../../pages/formular-plan.page';
import { personaDe, tokenDe } from '../programacion/limpieza';
import { esperarCorreo, nombreDePersona, sembrarEscenario, vigilarCorreos } from './correos';

/** Id con forma de ObjectId para la fila puente del ejecutor de prueba (no existe en ejecutor-dependencia). */
const EJECUTOR_DEPENDENCIA_ID = '000000000000000000000e2e';

/**
 * «Ejecutor asignado a un plan» con envío real: el auditado asigna un ejecutor al plan y sale el correo hacia el buzón de prueba
 * (en producción iría al ejecutor asignado).
 *
 * @simulado en las dos rutas de ejecutores: el gateway de pruebas no tiene registradas `ejecutor-dependencia` (MID y CRUD) ni
 * `ejecutor-plan` (CRUD): responden 404 sin pasar por el servicio. El listado y la escritura de la asignación se responden en la
 * página, con la propia persona de la sesión como ejecutor. La semilla, la consulta de destinatarios (auditoría y terceros) y el
 * envío del correo son reales.
 */
test(
  'el auditado asigna un ejecutor al plan y sale el correo de ejecutor asignado solo al buzón de prueba',
  { tag: ['@plan-mejoramiento', '@jefe-dependencia', '@escritura', '@simulado', '@notificaciones'] },
  async ({ page, request, comoRol, limpieza }, testInfo) => {
    test.setTimeout(10 * 60_000);
    const { plan } = await sembrarEscenario({ page, request, comoRol, limpieza });
    const enviados = vigilarCorreos(page);

    const ejecutorId = (await personaDe(page))!;
    const ejecutorNombre = await nombreDePersona(request, await tokenDe(page), ejecutorId);
    const json = (route: any, data: unknown) =>
      route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ Success: true, Status: 200, Message: 'ok', Data: data }) });
    await page.route(/\/ejecutor-dependencia\?busqueda=(\d+)/, (route) => {
      if (route.request().method() !== 'GET') return route.fallback();
      const dependenciaId = Number(/busqueda=(\d+)/.exec(route.request().url())![1]);
      return json(route, [
        { dependencia_id: dependenciaId, ejecutores: [{ _id: EJECUTOR_DEPENDENCIA_ID, usuario_id: ejecutorId, usuario_nombre: ejecutorNombre, usuario_documento: null, usuario_correo: null, fecha_asignacion: new Date().toISOString() }] },
      ]);
    });
    await page.route(/\/ejecutor-dependencia\/dependencia\/\d+\/planes/, (route) => (route.request().method() === 'GET' ? json(route, []) : route.fallback()));

    let asignacion: any = null;
    await page.route(/\/ejecutor-plan(\?|$)/, async (route) => {
      if (route.request().method() !== 'POST') return route.fallback();
      asignacion = route.request().postDataJSON();
      await route.fulfill({ status: 201, contentType: 'application/json', body: JSON.stringify({ Success: true, Status: 201, Message: 'ok', Data: { _id: 'simulado', ...asignacion } }) });
    });

    const registrar = new FormularPlanPage(page);
    await test.step('abre Registrar plan del plan sembrado', () => registrar.abrir(plan.auditoriaId));

    await test.step('abre «Asignar ejecutores», elige al ejecutor y guarda', async () => {
      await page.getByRole('button', { name: /Asignar ejecutores/ }).click();
      const dialogo = page.getByRole('dialog');
      await dialogo.locator('mat-expansion-panel-header').first().click(); // el panel de la dependencia llega colapsado
      await dialogo.locator('mat-select').first().click();
      await page.getByRole('option', { name: new RegExp(ejecutorNombre.split(' ')[0]) }).first().click();
      await page.keyboard.press('Escape');
      await testInfo.attach('ejecutor elegido', { body: await page.screenshot(), contentType: 'image/png' });
      await dialogo.getByRole('button', { name: /Guardar/ }).click();
      await resolverAlertas(page);
    });

    await test.step('el MF envió la asignación del ejecutor al plan', async () => {
      await expect.poll(() => asignacion?.plan_mejoramiento_id, { timeout: 60_000 }).toBe(plan.planId);
      expect(asignacion.ejecutor_dependencia_id).toBe(EJECUTOR_DEPENDENCIA_ID);
    });

    await test.step('salió el correo «ejecutor asignado» solo al buzón de prueba', async () => {
      const correo = await esperarCorreo(enviados, 'SISIFO_PM_EJECUTOR_ASIGNADO');
      await testInfo.attach('correo enviado (ejecutor asignado)', { body: JSON.stringify({ ...correo, variables: Object.keys(correo.variables) }, null, 2), contentType: 'application/json' });
    });
  },
);
