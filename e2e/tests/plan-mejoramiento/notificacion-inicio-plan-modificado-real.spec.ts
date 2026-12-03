// spec: e2e/specs/notificaciones-plan-mejoramiento-959.plan.md
import { expect, test } from '../../core/fixtures';
import { resolverAlertas } from '../../pages/alertas';
import { VerPlanPage } from '../../pages/ver-plan.page';
import { esperarCorreo, sembrarEscenario, vigilarCorreos } from './correos';

/**
 * NOT-018 con envío real: la Jefatura OCI cambia el inicio del plan y sale el correo «inicio del plan modificado» hacia el buzón
 * de prueba. Escribe en la vigencia dedicada de E2E (la auditoría y el plan se crean y se borran en cada corrida).
 *
 * @simulado solo en el guardado: el gateway de pruebas aún no tiene registrado `PUT plan-mejoramiento/{id}` del MID (la ruta
 * responde 404 sin pasar por el servicio), así que ese único PUT se responde en la página. La consulta de destinatarios, el
 * servicio de correo y el envío son reales.
 */
test(
  'la Jefatura OCI cambia el inicio del plan y sale el correo de inicio modificado solo al buzón de prueba',
  { tag: ['@plan-mejoramiento', '@jefe-oci', '@escritura', '@simulado', '@notificaciones'] },
  async ({ page, request, comoRol, limpieza }, testInfo) => {
    test.setTimeout(10 * 60_000);
    const { plan } = await sembrarEscenario({ page, request, comoRol, limpieza });
    const enviados = vigilarCorreos(page);
    let cambio: any = null;
    await page.route(/\/plan-mejoramiento\/[a-f0-9]+(\?|$)/, async (route) => {
      if (route.request().method() !== 'PUT') return route.fallback();
      cambio = route.request().postDataJSON();
      await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ Success: true, Status: 200, Message: 'ok', Data: {} }) });
    });

    const verPlan = new VerPlanPage(page);
    await test.step('abre Ver Plan del plan sembrado', () => verPlan.abrir(plan.auditoriaId));

    await test.step('modifica la fecha de inicio a otro día hábil y guarda', async () => {
      const modal = await verPlan.abrirModificarInicio();
      await modal.diasDeshabilitados();
      await modal.elegirUltimoDiaHabil();
      await expect(modal.botonGuardar).toBeEnabled();
      await modal.botonGuardar.click();
      await resolverAlertas(page);
      await expect(modal.dialogo).toBeHidden();
    });

    await test.step('el MF envió la nueva fecha y el rol de la Jefatura OCI', () => {
      expect(cambio?.fecha_apertura).toBeTruthy();
      expect(cambio?.usuario_rol).toBeTruthy();
    });

    await test.step('salió el correo «inicio del plan modificado» solo al buzón de prueba', async () => {
      const correo = await esperarCorreo(enviados, 'SISIFO_PM_INICIO_PLAN_MODIFICADO');
      await testInfo.attach('correo enviado (inicio del plan modificado)', { body: JSON.stringify({ ...correo, variables: Object.keys(correo.variables) }, null, 2), contentType: 'application/json' });
      await testInfo.attach('Ver Plan tras modificar el inicio', { body: await page.screenshot(), contentType: 'image/png' });
    });
  },
);
