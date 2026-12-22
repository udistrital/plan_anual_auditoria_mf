// spec: e2e/specs/remision-hallazgos.plan.md
import { test, expect } from '../../core/fixtures';
import { FormularPlanPage } from '../../pages/formular-plan.page';
import { tokenDe } from '../programacion/limpieza';
import { AUDITORIA_FORMULACION, GET_PLAN, planEnCreando } from './formulacion';
import { DEPENDENCIA_DESTINO, GET_HALLAZGOS_PLAN, GET_REMITIDOS, conResponsables, nombreDependencia, primerHallazgo, remitido, evidencia } from './remision';
import { ApiCrud } from './semilla-ciclo';

test(
  'con un remitido en formulación, la barra lo avisa y «Enviar a auditor» se bloquea sin escribir',
  { tag: ['@plan-mejoramiento', '@jefe-dependencia', '@lectura', '@simulado'] },
  async ({ page, request, escriturasBloqueadas, simularGet }, testInfo) => {
    await page.goto('/');
    const h = await primerHallazgo(new ApiCrud(request, () => tokenDe(page)), AUDITORIA_FORMULACION);
    const nombre = await nombreDependencia(request, page, DEPENDENCIA_DESTINO);
    await simularGet(GET_PLAN, planEnCreando);
    await simularGet(GET_HALLAZGOS_PLAN, conResponsables(h._id, [DEPENDENCIA_DESTINO]));
    await simularGet(GET_REMITIDOS, () => [remitido(h._id, { terminado: false, acciones: 1 })]);
    const plan = new FormularPlanPage(page);
    await test.step('abre Registrar plan con un remitido en formulación (simulado)', () => plan.abrir(AUDITORIA_FORMULACION));

    await test.step('la barra menciona el remitido pendiente', async () => {
      await expect(plan.mensajeBarra).toContainText('Hay hallazgos remitidos sin formulación terminada');
      await expect(plan.mensajeBarra).toContainText(nombre);
    });

    await test.step('«Enviar a auditor» muestra el aviso con la lista de pendientes', async () => {
      await plan.botonEnviar.click();
      const alerta = page.locator('.swal2-popup');
      await expect(alerta).toContainText('Hallazgos remitidos sin formulación terminada');
      await expect(alerta).toContainText(nombre);
      await evidencia(page, testInfo, 'envío bloqueado por el remitido');
      await page.locator('.swal2-confirm').click();
      await expect(alerta).toBeHidden();
    });

    expect(escriturasBloqueadas, 'el envío bloqueado no escribe').toEqual([]);
  },
);
