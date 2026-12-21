// spec: e2e/specs/revision-plan-mejoramiento.plan.md
import { test, expect } from '../../core/fixtures';
import { ModalDictamenAccion } from '../../pages/dictamen-plan.page';
import { VerPlanPage } from '../../pages/ver-plan.page';
import { AUDITORIA_FORMULACION, GET_PLAN } from './formulacion';
import { ACCION, GET_ACCIONES, accionesConEstado, leerContador, planEnRevision } from './revision';

test(
  'el auditor dictamina una acción: sentido y concepto son obligatorios y el concepto admite 1000 caracteres',
  { tag: ['@plan-mejoramiento', '@auditor', '@lectura', '@simulado'] },
  async ({ page, escriturasBloqueadas, simularGet }, testInfo) => {
    await simularGet(GET_PLAN, planEnRevision);
    await simularGet(GET_ACCIONES, accionesConEstado(ACCION.PENDIENTE));
    const verPlan = new VerPlanPage(page);

    await test.step('abre el plan en revisión (simulado, todas las acciones pendientes)', async () => {
      await verPlan.abrir(AUDITORIA_FORMULACION);
      await expect(page.getByRole('heading', { name: 'Revisión y Evaluación del Plan de Mejoramiento' })).toBeVisible();
      await expect(verPlan.avanceDictamen).toContainText('0% dictaminado');
      await expect(verPlan.botonesDictaminar.first()).toBeVisible();
      expect(await leerContador(page, 'Conformes')).toBe(0);
      expect(await leerContador(page, 'No conformes')).toBe(0);
      expect(await leerContador(page, 'Sin revisar')).toBeGreaterThan(0);
      await testInfo.attach('plan en revisión con las acciones pendientes de dictamen', { body: await page.screenshot(), contentType: 'image/png' });
    });

    await test.step('con acciones sin revisar no se puede aprobar ni devolver', async () => {
      await expect(verPlan.botonAprobar).toBeDisabled();
      await expect(verPlan.botonDevolver).toBeDisabled();
      await expect(verPlan.botonVerFormato).toBeEnabled();
    });

    const modal = new ModalDictamenAccion(page);
    await test.step('«Dictaminar» abre el modal con decisiones individuales de aprobación o rechazo', async () => {
      await verPlan.botonesDictaminar.first().click();
      await modal.esperarAbierto();
      await expect(modal.dialogo.getByText('3. Dictamen del auditor')).toBeVisible();
      await expect(modal.dialogo.getByText('Decisión para esta acción')).toBeVisible();
      await expect(modal.opcionConforme).toBeVisible();
      await expect(modal.opcionNoConforme).toBeVisible();
      expect(await modal.opcionDeshabilitada(modal.opcionConforme)).toBe(false);
      expect(await modal.opcionDeshabilitada(modal.opcionNoConforme)).toBe(false);
    });

    await test.step('registrar sin sentido ni concepto avisa y no escribe', async () => {
      await modal.botonRegistrar.click();
      await expect(modal.errorConcepto).toBeVisible();
      await expect(modal.errorSentido).toBeVisible();
      await expect(modal.dialogo).toBeVisible();
      await testInfo.attach('validación del dictamen sin concepto', { body: await page.screenshot(), contentType: 'image/png' });
    });

    await test.step('cada elección cambia la acción individual que se va a registrar', async () => {
      await modal.opcionConforme.click();
      await expect(modal.botonRegistrar).toHaveText(/Aprobar acción/);
      await modal.opcionNoConforme.click();
      await expect(modal.botonRegistrar).toHaveText(/Enviar acción a rechazo/);
    });

    await test.step('el concepto se limita a 1000 caracteres y el contador lo refleja', async () => {
      await modal.concepto.fill('x'.repeat(1100));
      await expect(modal.contadorConcepto).toContainText('1000 / 1000');
      expect((await modal.concepto.inputValue()).length).toBe(1000);
    });

    await test.step('cancelar cierra el modal sin registrar nada', async () => {
      await modal.cerrar();
      await expect(verPlan.avanceDictamen).toContainText('0% dictaminado');
    });

    expect(escriturasBloqueadas).toEqual([]);
  },
);

test(
  'en revisión, las acciones aprobadas o rechazadas conservan el dictamen hasta que proceda una corrección',
  { tag: ['@plan-mejoramiento', '@auditor', '@lectura', '@simulado'] },
  async ({ page, escriturasBloqueadas, simularGet }) => {
    await simularGet(GET_PLAN, planEnRevision);
    await simularGet(
      GET_ACCIONES,
      accionesConEstado(ACCION.APROBADA, ACCION.RECHAZADA, ACCION.PENDIENTE),
    );
    const verPlan = new VerPlanPage(page);
    await verPlan.abrir(AUDITORIA_FORMULACION);

    await expect(verPlan.botonesCambiarDictamen).toHaveCount(0);
    await expect(verPlan.botonesVerDictamen).toHaveCount(2);
    await expect(verPlan.botonesDictaminar).toHaveCount(6);

    const modal = new ModalDictamenAccion(page);
    for (const boton of [verPlan.botonesVerDictamen.nth(0), verPlan.botonesVerDictamen.nth(1)]) {
      await boton.click();
      await modal.esperarAbierto();
      await expect(modal.opcionConforme).toHaveCount(0);
      await expect(modal.opcionNoConforme).toHaveCount(0);
      await expect(modal.concepto).toHaveCount(0);
      await expect(modal.botonRegistrar).toHaveCount(0);
      await expect(modal.botonCerrar).toBeVisible();
      await modal.cerrar();
    }

    expect(escriturasBloqueadas).toEqual([]);
  },
);
