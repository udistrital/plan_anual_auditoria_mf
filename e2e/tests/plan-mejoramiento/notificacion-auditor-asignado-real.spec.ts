// spec: e2e/specs/notificaciones-plan-mejoramiento-959.plan.md
import { expect, test } from '../../core/fixtures';
import { resolverAlertas } from '../../pages/alertas';
import { FormulacionPlanesPage } from '../../pages/formulacion-planes.page';
import { VIGENCIA_E2E } from '../programacion/datos';
import { tokenDe, personaDe } from '../programacion/limpieza';
import { esperarCorreo, nombreDePersona, sembrarEscenario, vigilarCorreos } from './correos';

/**
 * NOT-002 con envío real: el auditor experto asigna al plan un auditor que no estaba en la auditoría y sale el correo
 * «auditor asignado» hacia el buzón de prueba. La asignación se escribe por el CRUD y se borra con el plan al terminar.
 */
test(
  'el auditor experto asigna un auditor nuevo al plan y sale el correo de auditor asignado solo al buzón de prueba',
  { tag: ['@plan-mejoramiento', '@auditor-experto', '@escritura', '@notificaciones'] },
  async ({ page, request, comoRol, limpieza }, testInfo) => {
    test.setTimeout(10 * 60_000);
    // La sesión principal del escenario es la del auditor experto; la siembra la hace la Jefatura OCI (otra página)
    const oci = await comoRol('jefe-oci');
    const { plan } = await sembrarEscenario({ page: oci, request, comoRol, limpieza });
    // El auditor que se asigna es el propio auditor experto de la sesión: tiene correo resoluble y no está en la auditoría
    await page.goto('/');
    await expect.poll(() => personaDe(page), { timeout: 60_000 }).toBeDefined();
    const nuevoAuditor = await nombreDePersona(request, await tokenDe(page), (await personaDe(page))!);
    const enviados = vigilarCorreos(page);

    const bandeja = new FormulacionPlanesPage(page);
    await test.step('abre la bandeja del auditor experto en la vigencia de E2E y busca la auditoría sembrada', async () => {
      await bandeja.abrirConVigencia('Bandeja de Revisión y Dictamen de Planes', String(VIGENCIA_E2E));
      await bandeja.busqueda.fill(plan.marcador);
      await expect(bandeja.filas.first()).toContainText(plan.marcador, { timeout: 60_000 });
    });

    const modal = page.locator('mat-dialog-container').filter({ has: page.locator('app-modal-asignacion-auditores') });
    await test.step('«Asignar Auditor(es)» abre el modal', async () => {
      await bandeja.elegirOpcionFila(bandeja.filas.first(), /Asignar Auditor\(es\)/);
      await expect(modal.getByLabel('Nombre de Auditoría')).toBeVisible({ timeout: 30_000 });
    });

    await test.step('elige al auditor experto (no está en la auditoría) y lo agrega al plan', async () => {
      await modal.getByRole('combobox', { name: /Seleccione un auditor/ }).click({ timeout: 60_000 });
      const opcion = page.getByRole('option', { name: nuevoAuditor, exact: false }).first();
      await expect(opcion).toBeVisible({ timeout: 60_000 });
      await opcion.click();
      await modal.getByRole('button', { name: 'Agregar auditor' }).click();
      await testInfo.attach('auditor agregado al plan', { body: await page.screenshot(), contentType: 'image/png' });
    });

    await test.step('guarda y cierra', async () => {
      await modal.getByRole('button', { name: /Sí, guardar y cerrar/ }).click();
      await resolverAlertas(page);
      await expect(modal).toBeHidden();
    });

    await test.step('salió el correo «auditor asignado» solo al buzón de prueba', async () => {
      const correo = await esperarCorreo(enviados, 'SISIFO_PM_AUDITOR_ASIGNADO');
      await testInfo.attach('correo enviado (auditor asignado)', { body: JSON.stringify({ ...correo, variables: Object.keys(correo.variables) }, null, 2), contentType: 'application/json' });
    });
  },
);
