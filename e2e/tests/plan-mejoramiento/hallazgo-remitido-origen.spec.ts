// spec: e2e/specs/remision-hallazgos.plan.md
import { test, expect } from '../../core/fixtures';
import { FormularPlanPage } from '../../pages/formular-plan.page';
import { tokenDe } from '../programacion/limpieza';
import { AUDITORIA_FORMULACION, GET_PLAN, planEnCreando } from './formulacion';
import { DEPENDENCIA_DESTINO, GET_HALLAZGOS_PLAN, GET_REMITIDOS, conResponsables, nombreDependencia, primerHallazgo, remitido, evidencia } from './remision';
import { ApiCrud } from './semilla-ciclo';

test(
  'el origen ve el hallazgo remitido con su dependencia, acciones y estado, y no puede formularlo',
  { tag: ['@plan-mejoramiento', '@jefe-dependencia', '@lectura', '@simulado'] },
  async ({ page, request, escriturasBloqueadas, simularGet }, testInfo) => {
    await page.goto('/');
    const h = await primerHallazgo(new ApiCrud(request, () => tokenDe(page)), AUDITORIA_FORMULACION);
    const nombre = await nombreDependencia(request, page, DEPENDENCIA_DESTINO);
    await simularGet(GET_PLAN, planEnCreando);
    await simularGet(GET_HALLAZGOS_PLAN, conResponsables(h._id, [DEPENDENCIA_DESTINO]));
    await simularGet(GET_REMITIDOS, () => [remitido(h._id, { terminado: false, acciones: 2 })]);
    const plan = new FormularPlanPage(page);
    await test.step('abre Registrar plan con el primer hallazgo remitido a otra dependencia (simulado)', () => plan.abrir(AUDITORIA_FORMULACION));

    const fila = plan.filasHallazgo.first();
    await test.step(`el chip dice «Remitido a ${nombre} · 2 acciones · En formulación»`, async () => {
      const chip = plan.chipRemitido(fila);
      await expect(chip).toContainText(`Remitido a ${nombre}`);
      await expect(chip).toContainText('2 acciones');
      await expect(chip).toContainText('En formulación');
      await evidencia(page, testInfo, 'origen: chip del remitido');
    });

    await test.step('el remitido solo ofrece el histórico; los demás hallazgos siguen con sus opciones', async () => {
      expect(await plan.opcionesMenuHallazgo(fila)).toEqual(['Histórico de Remisiones']);
      if ((await plan.filasHallazgo.count()) > 1) {
        expect(await plan.opcionesMenuHallazgo(plan.filasHallazgo.nth(1))).toContain('Agregar Acción');
      }
    });

    expect(escriturasBloqueadas).toEqual([]);
  },
);
