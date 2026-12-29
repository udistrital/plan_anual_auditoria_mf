// spec: e2e/specs/remision-hallazgos.plan.md
import { test, expect } from '../../core/fixtures';
import { VerPlanPage } from '../../pages/ver-plan.page';
import { tokenDe } from '../programacion/limpieza';
import { AUDITORIA_FORMULACION, GET_PLAN } from './formulacion';
import { planEnRevision } from './revision';
import { DEPENDENCIA_DESTINO, GET_ALCANCE, GET_HALLAZGOS_PLAN, GET_REMITIDOS, conResponsables, nombreDependencia, primerHallazgo, remitido, evidencia } from './remision';
import { ApiCrud } from './semilla-ciclo';

test(
  'el auditor ve el plan completo con el chip del hallazgo remitido, sin consultar el alcance del auditado',
  { tag: ['@plan-mejoramiento', '@auditor', '@lectura', '@simulado'] },
  async ({ page, request, escriturasBloqueadas, simularGet }, testInfo) => {
    await page.goto('/');
    const h = await primerHallazgo(new ApiCrud(request, () => tokenDe(page)), AUDITORIA_FORMULACION);
    const nombre = await nombreDependencia(request, page, DEPENDENCIA_DESTINO);
    const consultasAlcance: string[] = [];
    page.on('request', (r) => { if (GET_ALCANCE.test(r.url())) consultasAlcance.push(r.url()); });
    await simularGet(GET_PLAN, planEnRevision);
    await simularGet(GET_HALLAZGOS_PLAN, conResponsables(h._id, [DEPENDENCIA_DESTINO]));
    await simularGet(GET_REMITIDOS, () => [remitido(h._id, { terminado: true, acciones: 1 })]);
    const verPlan = new VerPlanPage(page);

    await test.step('abre Ver plan en revisión con el primer hallazgo remitido (simulado)', () => verPlan.abrir(AUDITORIA_FORMULACION));

    await test.step(`el remitido muestra «Remitido a ${nombre} · … · Terminado»`, async () => {
      const chip = verPlan.filasHallazgo.first().locator('.estado-remitido');
      await expect(chip).toContainText(`Remitido a ${nombre}`);
      await expect(chip).toContainText('Terminado');
      await evidencia(page, testInfo, 'auditor: plan con el remitido');
    });

    await test.step('ve también los demás hallazgos y no se consultó el alcance del auditado', async () => {
      expect(await verPlan.filasHallazgo.count()).toBeGreaterThan(1);
      expect(consultasAlcance).toEqual([]);
    });

    expect(escriturasBloqueadas).toEqual([]);
  },
);
