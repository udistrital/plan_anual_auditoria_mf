// spec: e2e/specs/mejoras-plan-mejoramiento-959.plan.md
import { test, expect } from '../../core/fixtures';
import { FormularPlanPage } from '../../pages/formular-plan.page';
import { AUDITORIA_FORMULACION, GET_PLAN, planEnCreando } from './formulacion';

const AUDITOR_SIMULADO = 'auditor.simulado@udistrital.edu.co';

/**
 * NOT-006 (#959): al enviar el plan a revisión se arma el correo para los auditores del plan. Con
 * `NOTIFICACIONES_HABILITADAS: false` no sale ningún correo: el payload queda en la consola. Las escrituras, los
 * auditores y las consultas de quien envía se simulan a nivel de página (@simulado): no se escribe nada en el ambiente.
 */
test(
  'enviar el plan a revisión arma la notificación para los auditores y no envía correo (deshabilitadas)',
  { tag: ['@plan-mejoramiento', '@jefe-dependencia', '@lectura', '@simulado'] },
  async ({ page, escriturasBloqueadas, simularGet }, testInfo) => {
    await simularGet(GET_PLAN, planEnCreando);

    const json = (route: any, data: unknown, status = 200) =>
      route.fulfill({ status, contentType: 'application/json', body: JSON.stringify({ Success: true, Status: status, Message: 'ok', Data: data }) });

    // Terceros responde con el objeto directo, sin la envoltura Data de las APIs del plan
    const crudo = (route: any, cuerpo: unknown) => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(cuerpo) });

    // Un auditor asignado al plan (lo consultan la validación del envío y el resolvedor de destinatarios)
    await page.route(/\/plan-mejoramiento-auditor\?query=plan_mejoramiento_id/, (route) =>
      route.request().method() === 'GET' ? json(route, [{ auditor_id: 1, asignado: true, activo: true }]) : route.fallback(),
    );
    await page.route(/\/tercero\/1(\?|$)/, (route) => crudo(route, { Id: 1, NombreCompleto: 'Auditor simulado', UsuarioWSO2: AUDITOR_SIMULADO }));

    // La escritura del estado se simula: nada llega al ambiente. Desde ese momento también se simulan las consultas
    // que arma la notificación (auditoría y persona que envía), para no depender de la latencia del ambiente.
    let estadoEnviado: any = null;
    await page.route(/\/plan-mejoramiento-estado(\?|$)/, async (route) => {
      if (route.request().method() !== 'POST') return route.fallback();
      estadoEnviado = route.request().postDataJSON();
      await json(route, { _id: 'simulado', ...estadoEnviado }, 201);
    });
    await page.route(/\/plan_anual_auditoria_mid\/v1\/auditoria\/[a-f0-9]+(\?|$)/, async (route) => {
      if (!estadoEnviado || route.request().method() !== 'GET') return route.fallback();
      await json(route, { titulo: 'Auditoría simulada', vigencia_nombre: '2026', consecutivo_OCI: 'OCI-SIM-019', datos_dependencias: [{ dependencia_id: 1, dependencia_nombre: 'Dependencia simulada' }] });
    });
    await page.route(/\/tercero\/identificacion\?/, async (route) => {
      if (!estadoEnviado) return route.fallback();
      await crudo(route, { Id: 99, NombreCompleto: 'Jefe de dependencia simulado' });
    });

    const payloads: any[] = [];
    page.on('console', async (mensaje) => {
      if (!mensaje.text().includes('DESHABILITADAS - enviarNotificacionPlantilla')) return;
      payloads.push(await mensaje.args()[1]?.jsonValue().catch(() => null));
    });

    const plan = new FormularPlanPage(page);
    await test.step('abre Registrar plan de un plan en Creando (simulado)', () => plan.abrir(AUDITORIA_FORMULACION));

    await test.step('«Enviar a auditor» y confirmar', async () => {
      await page.getByRole('button', { name: /Enviar a auditor/ }).click();
      await page.locator('.swal2-confirm').click();
    });

    await test.step('el estado «En revisión del auditor» se envió (simulado)', async () => {
      await expect.poll(() => estadoEnviado?.estado_id).toBeTruthy();
    });

    await test.step('con las notificaciones deshabilitadas queda el payload en la consola, sin enviar correo', async () => {
      await expect.poll(() => payloads.length, { timeout: 30_000 }).toBeGreaterThan(0);
      const cuerpo = payloads[0];
      const destino = cuerpo.Destinations[0];
      expect(cuerpo.Template).toBe('SISIFO_PM_PLAN_ENVIADO_REVISION');
      expect(destino.Destination.ToAddresses).toEqual([AUDITOR_SIMULADO]);
      expect(destino.ReplacementTemplateData).toEqual({
        audit_code: 'OCI-SIM-019',
        audit_name: 'Auditoría simulada',
        dependency_name: 'Dependencia simulada',
      });
      await testInfo.attach('payload de la notificación NOT-006 (consola)', {
        body: JSON.stringify(cuerpo, null, 2),
        contentType: 'application/json',
      });
      await expect(page.locator('.swal2-popup')).toBeVisible();
      await page.waitForTimeout(700); // termina la animación del aviso
      await page.screenshot({ path: testInfo.outputPath('envio-plan.png') });
      await testInfo.attach('plan enviado a revisión (escrituras simuladas)', { path: testInfo.outputPath('envio-plan.png'), contentType: 'image/png' });
    });

    expect(escriturasBloqueadas, 'las escrituras se simularon a nivel de página').toEqual([]);
  },
);
