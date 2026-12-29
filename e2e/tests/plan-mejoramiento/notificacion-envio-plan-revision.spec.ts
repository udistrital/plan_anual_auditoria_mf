// spec: e2e/specs/mejoras-plan-mejoramiento-959.plan.md
import { test, expect } from '../../core/fixtures';
import { FormularPlanPage } from '../../pages/formular-plan.page';
import { capturarCorreosSimulados, destinatariosEsperados } from './correos';
import { AUDITORIA_FORMULACION, GET_PLAN, planEnCreando, simularResumenFirma } from './formulacion';

const AUDITOR_SIMULADO = 'auditor.simulado@udistrital.edu.co';

/**
 * NOT-006 (#959): al enviar el plan a revisión se arma el correo para los auditores del plan. Desde #979 el envío lo hace
 * el MID con la última confirmación; el camino simulable sin firma es el de la auditoría externa (el panel dispara NOT-006
 * cuando el MID responde `enviado_auditor`). El correo se intercepta en la
 * página (no sale nada) y se lee su payload. Las escrituras, los auditores y las consultas de quien envía se simulan a nivel
 * de página (@simulado): no se escribe nada en el ambiente. El envío real está en `ciclo-plan-mejoramiento.spec.ts`.
 */
test(
  'enviar el plan a revisión arma la notificación para los auditores y no envía correo (correo interceptado)',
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

    // Panel en formulación de una externa (#955/#979): la confirmación de la dependencia envía el plan al auditor.
    await simularResumenFirma(page, (r) => ({ ...r, tipo: 'externa' }));
    // La confirmación se simula: nada llega al ambiente. Desde ese momento también se simulan las consultas que arma
    // la notificación (auditoría y persona que envía), para no depender de la latencia del ambiente.
    let estadoEnviado: any = null;
    await page.route(/\/plan-mejoramiento\/confirmaciones\/[0-9a-f]{24}(\?|$)/, async (route) => {
      if (route.request().method() !== 'POST') return route.fallback();
      estadoEnviado = route.request().postDataJSON();
      await route.fulfill({ status: 201, contentType: 'application/json', body: JSON.stringify({ confirmado: true, documento_generado: false, enviado_auditor: true }) });
    });
    await page.route(/\/plan_anual_auditoria_mid\/v1\/auditoria\/[a-f0-9]+(\?|$)/, async (route) => {
      if (!estadoEnviado || route.request().method() !== 'GET') return route.fallback();
      await json(route, { titulo: 'Auditoría simulada', vigencia_nombre: '2026', consecutivo_OCI: 'OCI-SIM-019', datos_dependencias: [{ dependencia_id: 1, dependencia_nombre: 'Dependencia simulada' }] });
    });
    await page.route(/\/tercero\/identificacion\?/, async (route) => {
      if (!estadoEnviado) return route.fallback();
      await crudo(route, { Id: 99, NombreCompleto: 'Jefe de dependencia simulado' });
    });

    const payloads = await capturarCorreosSimulados(page); // el correo se intercepta en la página: no sale nada

    const plan = new FormularPlanPage(page);
    await test.step('abre Registrar plan de un plan en Creando (simulado)', () => plan.abrir(AUDITORIA_FORMULACION));

    await test.step('«Confirmar acciones» en el panel de firma y aceptar', async () => {
      await plan.panel.botonConfirmar.first().click();
      await page.locator('.swal2-confirm').click();
    });

    await test.step('la confirmación de la dependencia se envió (simulado)', async () => {
      await expect.poll(() => estadoEnviado?.dependencia_id).toBeTruthy();
    });

    await test.step('el MF arma el correo y se intercepta en la página, sin enviarlo', async () => {
      await expect.poll(() => payloads.length, { timeout: 30_000 }).toBeGreaterThan(0);
      const cuerpo = payloads[0];
      const destino = cuerpo.Destinations[0];
      expect(cuerpo.Template).toBe('SISIFO_PM_PLAN_ENVIADO_REVISION');
      expect(destino.Destination.ToAddresses).toEqual(destinatariosEsperados([AUDITOR_SIMULADO]));
      expect(destino.ReplacementTemplateData).toEqual({
        audit_code: 'OCI-SIM-019',
        audit_name: 'Auditoría simulada',
        dependency_name: 'Dependencia simulada',
      });
      await testInfo.attach('payload de la notificación NOT-006 (interceptado)', {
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
