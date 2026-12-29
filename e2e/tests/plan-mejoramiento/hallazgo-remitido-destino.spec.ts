// spec: e2e/specs/remision-hallazgos.plan.md
import { test, expect } from '../../core/fixtures';
import { FormularPlanPage } from '../../pages/formular-plan.page';
import { tokenDe } from '../programacion/limpieza';
import { AUDITORIA_FORMULACION, GET_PLAN, planEnCreando } from './formulacion';
import { GET_ALCANCE, GET_HALLAZGOS_PLAN, GET_REMITIDOS, primerHallazgo, remitido, evidencia } from './remision';
import { ApiCrud } from './semilla-ciclo';

/** La cuenta de jefe de dependencia hace de destino: el alcance simulado dice que su dependencia no es la auditada. */
const SU_DEPENDENCIA = Number(process.env['E2E_DEPENDENCIA_AUDITADA'] || 121);

test(
  'la dependencia destino ve solo su hallazgo remitido, sin las opciones del plan, y con la formulación terminada no edita',
  { tag: ['@plan-mejoramiento', '@jefe-dependencia', '@lectura', '@simulado'] },
  async ({ page, request, escriturasBloqueadas, simularGet }, testInfo) => {
    await page.goto('/');
    const h = await primerHallazgo(new ApiCrud(request, () => tokenDe(page)), AUDITORIA_FORMULACION);
    let terminado = false;
    await simularGet(GET_PLAN, planEnCreando);
    // el alcance es un objeto (TransformarData está tipado para listas)
    await simularGet(GET_ALCANCE, (() => ({ dependencia_ids: [SU_DEPENDENCIA], dependencias_auditoria: [SU_DEPENDENCIA + 100000], es_dependencia_auditoria: false })) as any);
    // La tabla del destino filtra por dependencia_responsable_id: se responde con el hallazgo remitido a su dependencia
    await simularGet(GET_HALLAZGOS_PLAN, () => [{ ...h, dependencia_responsable_id: [SU_DEPENDENCIA] }]);
    await simularGet(GET_REMITIDOS, () => [remitido(h._id, { terminado, acciones: 1, destino: SU_DEPENDENCIA })]);
    const plan = new FormularPlanPage(page);
    const fila = plan.filasHallazgo.first();

    await test.step('abre Registrar plan como dependencia destino (simulado): solo el hallazgo remitido', async () => {
      await plan.abrir(AUDITORIA_FORMULACION);
      await expect(plan.filasHallazgo).toHaveCount(1);
      await expect(plan.chipRemitido(fila)).toContainText('Remitido · En formulación');
    });

    await test.step('no ve avance, fuente, ejecutores, vista previa, guardar ni enviar; la barra explica qué hacer', async () => {
      for (const oculto of [plan.avance, plan.selectFuente, plan.botonAsignarEjecutores, plan.botonVistaPrevia, plan.botonGuardarBorrador, plan.panel.botonGenerar]) {
        await expect(oculto).toHaveCount(0);
      }
      await expect(plan.mensajeBarra).toContainText('Formule las acciones de los hallazgos remitidos a su dependencia');
      await evidencia(page, testInfo, 'destino: solo el remitido');
    });

    await test.step('el menú del remitido ofrece «Marcar formulación terminada»', async () => {
      expect(await plan.opcionesMenuHallazgo(fila)).toContain('Marcar formulación terminada');
    });

    await test.step('con la formulación terminada: chip, solo histórico y «Reabrir formulación», y las acciones no se editan', async () => {
      terminado = true;
      await plan.abrir(AUDITORIA_FORMULACION);
      await expect(plan.chipRemitido(fila)).toContainText('Formulación terminada');
      expect(await plan.opcionesMenuHallazgo(fila)).toEqual(['Histórico de Remisiones', 'Reabrir formulación']);
      await plan.asegurarExpandido(fila);
      // el menú de la acción solo conserva «Ver observaciones»
      for (const accion of await plan.filasAccion.all()) {
        expect(await plan.opcionesMenuAccion(accion)).toEqual(['Ver observaciones']);
      }
      await evidencia(page, testInfo, 'destino: formulación terminada');
    });

    expect(escriturasBloqueadas).toEqual([]);
  },
);
