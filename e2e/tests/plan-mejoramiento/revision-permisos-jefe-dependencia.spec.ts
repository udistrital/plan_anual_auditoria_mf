// spec: e2e/specs/revision-plan-mejoramiento.plan.md
import { test, expect } from '../../core/fixtures';
import { VerPlanPage } from '../../pages/ver-plan.page';
import { AUDITORIA_FORMULACION, GET_PLAN } from './formulacion';
import { ACCION, GET_ACCIONES, accionesConEstado, planEnRevision } from './revision';

test(
  'el jefe de dependencia ve el plan en revisión solo para consultarlo: sin dictaminar, aprobar ni devolver',
  { tag: ['@plan-mejoramiento', '@jefe-dependencia', '@lectura', '@simulado'] },
  async ({ page, escriturasBloqueadas, simularGet }, testInfo) => {
    await simularGet(GET_PLAN, planEnRevision);
    await simularGet(GET_ACCIONES, accionesConEstado(ACCION.PENDIENTE));
    const verPlan = new VerPlanPage(page);

    await test.step('abre el plan en revisión (simulado) como auditado', async () => {
      await verPlan.abrir(AUDITORIA_FORMULACION);
      // sin permiso de revisión el título es el de consulta, aunque el plan esté en revisión
      await expect(page.getByRole('heading', { name: 'Ver Plan de Mejoramiento' })).toBeVisible();
    });

    await test.step('no ve las acciones de revisión', async () => {
      await expect(verPlan.botonAprobar).toHaveCount(0);
      await expect(verPlan.botonDevolver).toHaveCount(0);
      await expect(verPlan.botonesDictaminar).toHaveCount(0);
      await expect(verPlan.botonesCambiarDictamen).toHaveCount(0);
      await expect(verPlan.botonesVerDictamen.first()).toBeVisible();
      await testInfo.attach('vista del auditado: sin acciones de revisión', { body: await page.screenshot(), contentType: 'image/png' });
    });

    await test.step('«Ver ejecutores» es solo del auditor experto', async () => {
      await expect(verPlan.botonVerEjecutores).toHaveCount(0);
    });

    expect(escriturasBloqueadas).toEqual([]);
  },
);
