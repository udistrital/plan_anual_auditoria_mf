// spec: e2e/specs/remision-hallazgos.plan.md
import { test, expect } from '../../core/fixtures';
import { FormularPlanPage } from '../../pages/formular-plan.page';
import { tokenDe } from '../programacion/limpieza';
import { AUDITORIA_FORMULACION, GET_PLAN, planEnCreando, simularResumenFirma } from './formulacion';
import { DEPENDENCIA_DESTINO, GET_HALLAZGOS_PLAN, GET_REMITIDOS, conResponsables, nombreDependencia, primerHallazgo, remitido, evidencia } from './remision';
import { ApiCrud } from './semilla-ciclo';

test(
  'con un remitido en formulación, la barra y el panel de firma lo avisan y «Confirmar acciones» se bloquea sin escribir',
  { tag: ['@plan-mejoramiento', '@jefe-dependencia', '@lectura', '@simulado'] },
  async ({ page, request, escriturasBloqueadas, simularGet }, testInfo) => {
    await page.goto('/');
    const h = await primerHallazgo(new ApiCrud(request, () => tokenDe(page)), AUDITORIA_FORMULACION);
    const nombre = await nombreDependencia(request, page, DEPENDENCIA_DESTINO);
    await simularGet(GET_PLAN, planEnCreando);
    await simularGet(GET_HALLAZGOS_PLAN, conResponsables(h._id, [DEPENDENCIA_DESTINO]));
    await simularGet(GET_REMITIDOS, () => [remitido(h._id, { terminado: false, acciones: 1 })]);
    await simularResumenFirma(page);
    const plan = new FormularPlanPage(page);
    await test.step('abre Registrar plan con un remitido en formulación (simulado)', () => plan.abrir(AUDITORIA_FORMULACION));

    await test.step('la barra menciona el remitido pendiente', async () => {
      await expect(plan.mensajeBarra).toContainText('Hay hallazgos remitidos sin formulación terminada');
      await expect(plan.mensajeBarra).toContainText(nombre);
    });

    await test.step('el panel de firma (#979) avisa el remitido pendiente y deshabilita «Confirmar acciones»', async () => {
      await expect(plan.panel.avisoRemitidos).toContainText(nombre);
      await expect(plan.panel.botonConfirmar.first()).toBeVisible();
      for (const boton of await plan.panel.botonConfirmar.all()) await expect(boton).toBeDisabled();
      await plan.panel.raiz.scrollIntoViewIfNeeded();
      await evidencia(page, testInfo, 'confirmación bloqueada por el remitido');
    });

    expect(escriturasBloqueadas, 'el envío bloqueado no escribe').toEqual([]);
  },
);
