// spec: e2e/specs/ciclo-auditoria.plan.md
import { test } from '../../core/fixtures';
import { CicloAuditoria } from '../flujo/ciclo-auditoria';
import { interceptarCorreos, marcadorE2E } from '../programacion/limpieza';

test(
  'planeación de seguimiento: del programa al auditor y la ejecución por iniciar',
  { tag: ['@planeacion', '@auditor-experto', '@escritura'] },
  async ({ page, context, request, limpieza, comoRol }, testInfo) => {
    test.setTimeout(30 * 60_000);
    await interceptarCorreos(context, testInfo);
    const ciclo = new CicloAuditoria({ page, request, limpieza, comoRol, testInfo, marca: marcadorE2E(), tipoEvaluacion: 'Seguimiento' });
    await ciclo.crear();
    await ciclo.seguimientoProgramaCompletoYEnviado();
    await ciclo.jefeApruebaPrograma();
    await ciclo.auditadoApruebaProgramaDelSeguimiento();
    await ciclo.auditorIniciaEjecucion();
  },
);
