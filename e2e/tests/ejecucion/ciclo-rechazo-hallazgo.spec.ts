// spec: e2e/specs/ciclo-auditoria.plan.md
import { test } from '../../core/fixtures';
import { CicloAuditoria } from '../flujo/ciclo-auditoria';
import { interceptarCorreos, marcadorE2E } from '../programacion/limpieza';

/**
 * Ejecución, variante de hallazgos: el auditado observa el hallazgo del preinforme y, al pasar a «informe final», el auditor
 * rechaza ese hallazgo. Comprueba que queda marcado como rechazado (con quién lo rechazó) y que la pantalla no permite rechazarlo
 * de nuevo.
 */
test(
  'ejecución: el auditor rechaza un hallazgo observado por el auditado',
  { tag: ['@ejecucion', '@auditor-experto', '@escritura'] },
  async ({ page, context, request, limpieza, comoRol }, testInfo) => {
    test.setTimeout(30 * 60_000);
    await interceptarCorreos(context, testInfo);
    const ciclo = new CicloAuditoria({ page, request, limpieza, comoRol, testInfo, marca: marcadorE2E() });
    await ciclo.crear();
    await ciclo.sembrarPorEjecutar();
    await ciclo.preinformeCompletoYEnviado();
    await ciclo.jefeApruebaPreinforme();
    await ciclo.auditadoRevisaPreinforme(true);
    await ciclo.auditorRechazaElHallazgo();
  },
);
