// spec: e2e/specs/notificaciones-plan-mejoramiento-959.plan.md
import { expect, test } from '../../core/fixtures';
import { resolverAlertas } from '../../pages/alertas';
import { FormularPlanPage } from '../../pages/formular-plan.page';
import { esperarCorreo, sembrarEscenario, vigilarCorreos } from './correos';

/**
 * NOT-004 con envío real: el auditado remite un hallazgo a otra dependencia y sale el correo «hallazgo remitido» hacia el buzón
 * de prueba (en producción iría a los jefes y asistentes de la dependencia destino). La remisión se escribe por el CRUD y su
 * borrado lógico queda registrado al crearla la semilla, antes que el borrado de los hallazgos.
 */
test(
  'el auditado remite un hallazgo a otra dependencia y sale el correo de hallazgo remitido solo al buzón de prueba',
  { tag: ['@plan-mejoramiento', '@jefe-dependencia', '@escritura', '@notificaciones'] },
  async ({ page, request, comoRol, limpieza }, testInfo) => {
    test.setTimeout(10 * 60_000);
    const { plan, api } = await sembrarEscenario({ page, request, comoRol, limpieza });
    limpieza.registrar(`remisiones de los hallazgos de ${plan.marcador}`, async () => {
      let borradas = 0;
      for (const h of plan.hallazgos) {
        for (const r of await api.listar(`hallazgo-remision?query=hallazgo_id:${h._id},activo:true&limit=0`)) {
          await api.borrar('hallazgo-remision', r._id);
          borradas++;
        }
      }
      return `${borradas} remisiones`;
    });
    const enviados = vigilarCorreos(page);

    const registrar = new FormularPlanPage(page);
    await test.step('abre Registrar plan del plan sembrado', () => registrar.abrir(plan.auditoriaId));

    const modal = page.locator('mat-dialog-container').filter({ has: page.locator('app-modal-remitir-hallazgo') });
    await test.step('«Remitir Hallazgo» abre el modal', async () => {
      await registrar.elegirOpcionHallazgo(registrar.filasHallazgo.first(), /Remitir Hallazgo/);
      await expect(modal).toContainText('Esta acción no se puede deshacer.', { timeout: 30_000 });
    });

    await test.step('elige la dependencia destino, escribe la justificación y confirma', async () => {
      await modal.getByRole('combobox', { name: /Dependencia destino/ }).click();
      const opcion = page.getByRole('option').first();
      await expect(opcion).toBeVisible({ timeout: 60_000 });
      await opcion.click();
      await modal.getByPlaceholder('Observaciones').fill(`${plan.marcador} remisión de prueba`);
      await testInfo.attach('remisión lista para confirmar', { body: await page.screenshot(), contentType: 'image/png' });
      await modal.getByRole('button', { name: /Confirmar remisión/ }).click();
      await resolverAlertas(page);
      await expect(modal).toBeHidden();
    });

    await test.step('la remisión quedó guardada en el CRUD con la justificación y el hallazgo remitido', async () => {
      const remisiones = () => api.listar(`hallazgo-remision?query=hallazgo_id:${plan.hallazgos[0]._id},activo:true&limit=0`);
      await expect.poll(async () => (await remisiones()).length, { timeout: 60_000, message: 'la remisión debe quedar guardada' }).toBe(1);
      const [remision] = await remisiones();
      expect(JSON.stringify(remision), 'la justificación escrita queda en la remisión').toContain(`${plan.marcador} remisión de prueba`);
    });

    await test.step('«Histórico de Remisiones» del hallazgo muestra la remisión', async () => {
      await registrar.elegirOpcionHallazgo(registrar.filasHallazgo.first(), /Histórico de Remisiones/);
      const historico = page.locator('mat-dialog-container').last();
      await expect(historico).toContainText(`${plan.marcador} remisión de prueba`, { timeout: 60_000 });
      await testInfo.attach('histórico de remisiones', { body: await page.screenshot(), contentType: 'image/png' });
    });

    await test.step('salió el correo «hallazgo remitido» solo al buzón de prueba', async () => {
      const correo = await esperarCorreo(enviados, 'SISIFO_PM_HALLAZGO_REMITIDO');
      await testInfo.attach('correo enviado (hallazgo remitido)', { body: JSON.stringify({ ...correo, variables: Object.keys(correo.variables) }, null, 2), contentType: 'application/json' });
    });
  },
);
