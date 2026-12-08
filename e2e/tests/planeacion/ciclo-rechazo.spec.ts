// spec: e2e/specs/ciclo-auditoria.plan.md
import { test } from '../../core/fixtures';
import { environment } from '../../../src/environments/environment.development';
import { CicloAuditoria } from '../flujo/ciclo-auditoria';
import { interceptarCorreos, marcadorE2E } from '../programacion/limpieza';

const PLAN = environment.AUDITORIA_ESTADO.PLANEACION;
const EJEC = environment.AUDITORIA_ESTADO.EJECUCION;

/**
 * Planeación, rechazo del Jefe OCI: rechaza el programa de trabajo con su motivo (queda en el historial de estados), el auditor
 * lo ve en «Historial de Observaciones», lo reenvía sin cambios y el Jefe, ahora sí, lo aprueba.
 */
test(
  'planeación: el Jefe rechaza el programa con su motivo, el auditor lo ve y lo reenvía, y el Jefe lo aprueba',
  { tag: ['@planeacion', '@auditor-experto', '@escritura'] },
  async ({ page, context, request, limpieza, comoRol }, testInfo) => {
    test.setTimeout(30 * 60_000);
    await interceptarCorreos(context, testInfo);
    const marca = marcadorE2E();
    const ciclo = new CicloAuditoria({ page, request, limpieza, comoRol, testInfo, marca });
    const motivo = `${marca} Falta precisar el alcance del programa`;
    await ciclo.crear();
    await ciclo.programaCompletoYEnviado();
    await ciclo.jefeRechazaPrograma(motivo);
    await ciclo.auditorVeElRechazoYReenvia('planeacion', motivo, PLAN.REVISION_PROGRAMA_JEFE);
    await ciclo.jefeApruebaPrograma();
  },
);
