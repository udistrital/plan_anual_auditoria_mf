// spec: e2e/specs/mejoras-plan-mejoramiento-959.plan.md
import { test, expect } from '../../core/fixtures';
import { FormularPlanPage } from '../../pages/formular-plan.page';
import { AUDITORIA_FORMULACION, GET_PLAN, planEnCreando } from './formulacion';

const CORREO_EJECUTOR = 'ejecutor.simulado@udistrital.edu.co';

/**
 * Notificación «ejecutor asignado a un plan» (#959, Fase 5): al asignar un ejecutor desde Registrar plan se arma el correo
 * para ese ejecutor y, con `NOTIFICACIONES_HABILITADAS: false`, no sale nada: el payload queda en la consola. El panel de
 * ejecutores, la escritura y las consultas de la notificación se simulan a nivel de página (@simulado): no se escribe en el ambiente.
 */
test(
  'asignar un ejecutor al plan arma la notificación para ese ejecutor y no envía correo (deshabilitadas)',
  { tag: ['@plan-mejoramiento', '@jefe-dependencia', '@lectura', '@simulado'] },
  async ({ page, escriturasBloqueadas, simularGet }, testInfo) => {
    await simularGet(GET_PLAN, planEnCreando);

    const json = (route: any, data: unknown, status = 200) =>
      route.fulfill({ status, contentType: 'application/json', body: JSON.stringify({ Success: true, Status: status, Message: 'ok', Data: data }) });
    const crudo = (route: any, cuerpo: unknown) => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(cuerpo) });

    // Panel de ejecutores: un ejecutor vigente en cada dependencia del plan y ninguno asignado todavía
    await page.route(/\/ejecutor-dependencia\?busqueda=(\d+)/, (route) => {
      if (route.request().method() !== 'GET') return route.fallback();
      const dependenciaId = Number(/busqueda=(\d+)/.exec(route.request().url())![1]);
      return json(route, [
        {
          dependencia_id: dependenciaId,
          ejecutores: [{ _id: 'ed-simulado', usuario_id: 5, usuario_nombre: 'Ejecutor simulado', usuario_documento: null, usuario_correo: CORREO_EJECUTOR, fecha_asignacion: new Date().toISOString() }],
        },
      ]);
    });
    await page.route(/\/ejecutor-dependencia\/dependencia\/\d+\/planes/, (route) =>
      route.request().method() === 'GET' ? json(route, []) : route.fallback(),
    );

    // La escritura se simula; desde ese momento también las consultas de la notificación
    let asignacion: any = null;
    await page.route(/\/ejecutor-plan(\?|$)/, async (route) => {
      if (route.request().method() !== 'POST') return route.fallback();
      asignacion = route.request().postDataJSON();
      await json(route, { _id: 'simulado', ...asignacion }, 201);
    });
    await page.route(/\/plan_anual_auditoria_mid\/v1\/auditoria\/[a-f0-9]+(\?|$)/, async (route) => {
      if (!asignacion || route.request().method() !== 'GET') return route.fallback();
      await json(route, { titulo: 'Auditoría simulada', vigencia_nombre: '2026', consecutivo_OCI: 'OCI-SIM-019', datos_dependencias: [{ dependencia_id: 1, dependencia_nombre: 'Dependencia simulada' }] });
    });
    await page.route(/\/tercero\/5(\?|$)/, (route) => crudo(route, { Id: 5, NombreCompleto: 'Ejecutor simulado', UsuarioWSO2: CORREO_EJECUTOR }));
    await page.route(/\/tercero\/identificacion\?/, async (route) => {
      if (!asignacion) return route.fallback();
      await crudo(route, { Id: 99, NombreCompleto: 'Jefe de dependencia simulado' });
    });

    const payloads: any[] = [];
    page.on('console', async (mensaje) => {
      if (!mensaje.text().includes('DESHABILITADAS - enviarNotificacionPlantilla')) return;
      payloads.push(await mensaje.args()[1]?.jsonValue().catch(() => null));
    });

    const plan = new FormularPlanPage(page);
    await test.step('abre Registrar plan de un plan en Creando (simulado)', () => plan.abrir(AUDITORIA_FORMULACION));

    await test.step('abre «Asignar ejecutores», elige al ejecutor y guarda', async () => {
      await page.getByRole('button', { name: /Asignar ejecutores/ }).click();
      const dialogo = page.getByRole('dialog');
      await dialogo.locator('mat-expansion-panel-header').first().click(); // el panel de la dependencia llega colapsado
      await dialogo.locator('mat-select').first().click();
      await page.getByRole('option', { name: /Ejecutor simulado/ }).click();
      await page.keyboard.press('Escape');
      await dialogo.getByRole('button', { name: /Guardar/ }).click();
      await page.locator('.swal2-confirm').click();
    });

    await test.step('la asignación se envió (simulada)', async () => {
      await expect.poll(() => asignacion?.ejecutor_dependencia_id).toBe('ed-simulado');
    });

    await test.step('con las notificaciones deshabilitadas queda el payload en la consola, sin enviar correo', async () => {
      await expect.poll(() => payloads.length, { timeout: 30_000 }).toBeGreaterThan(0);
      const cuerpo = payloads[0];
      const destino = cuerpo.Destinations[0];
      expect(cuerpo.Template).toBe('SISIFO_PM_EJECUTOR_ASIGNADO');
      expect(destino.Destination.ToAddresses).toEqual([CORREO_EJECUTOR]);
      expect(destino.ReplacementTemplateData).toEqual({
        audit_code: 'OCI-SIM-019',
        audit_name: 'Auditoría simulada',
        dependency_name: 'Dependencia simulada',
      });
      await testInfo.attach('payload de la notificación del ejecutor asignado (consola)', { body: JSON.stringify(cuerpo, null, 2), contentType: 'application/json' });
      await expect(page.locator('.swal2-popup')).toBeVisible();
      await page.waitForTimeout(700); // termina la animación del aviso
      await page.screenshot({ path: testInfo.outputPath('ejecutor-asignado.png') });
      await testInfo.attach('ejecutor asignado al plan (escrituras simuladas)', { path: testInfo.outputPath('ejecutor-asignado.png'), contentType: 'image/png' });
    });

    expect(escriturasBloqueadas, 'las escrituras se simularon a nivel de página').toEqual([]);
  },
);
