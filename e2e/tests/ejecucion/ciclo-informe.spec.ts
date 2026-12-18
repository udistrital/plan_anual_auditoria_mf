// spec: e2e/specs/ciclo-auditoria.plan.md
import { test } from '../../core/fixtures';
import { environment } from '../../../src/environments/environment.development';
import { CicloAuditoria } from '../flujo/ciclo-auditoria';
import { interceptarCorreos, marcadorE2E } from '../programacion/limpieza';

const PLAN = environment.AUDITORIA_ESTADO.PLANEACION;
const EJEC = environment.AUDITORIA_ESTADO.EJECUCION;

/**
 * Ejecución de una auditoría interna con escritura real: del preinforme a la aprobación del informe final, que crea el plan de
 * mejoramiento. Arranca de una auditoría creada por la interfaz y llevada a «por ejecutar» por el CRUD (la Planeación ya la
 * prueba `planeacion/ciclo-programa`). Firma y gestor documental reales. El auditado observa un hallazgo.
 */
test(
  'ejecución: del preinforme al informe final aprobado por el Jefe',
  { tag: ['@ejecucion', '@auditor-experto', '@escritura'] },
  async ({ page, context, request, limpieza, comoRol }, testInfo) => {
    test.setTimeout(40 * 60_000);
    await interceptarCorreos(context, testInfo);
    const ciclo = new CicloAuditoria({ page, request, limpieza, comoRol, testInfo, marca: marcadorE2E() });
    await ciclo.crear();
    await ciclo.sembrarPorEjecutar();
    await ciclo.preinformeCompletoYEnviado();
    await ciclo.jefeApruebaPreinforme();
    await ciclo.auditadoRevisaPreinforme(true);
    await ciclo.informeFinalCompletoYEnviado(true);
    await ciclo.jefeApruebaInformeFinal();
  },
);
