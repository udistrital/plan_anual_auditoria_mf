// spec: e2e/specs/ciclo-auditoria.plan.md
import { test } from '../../core/fixtures';
import { environment } from '../../../src/environments/environment.development';
import { CicloAuditoria } from '../flujo/ciclo-auditoria';
import { interceptarCorreos, marcadorE2E } from '../programacion/limpieza';

const PLAN = environment.AUDITORIA_ESTADO.PLANEACION;
const EJEC = environment.AUDITORIA_ESTADO.EJECUCION;

/**
 * Ejecución, rechazos y variantes: el Jefe rechaza el preinforme y el informe final (con motivo en el historial) y el auditor los
 * reenvía; el auditor amplía el plazo del auditado; el auditado acepta el informe sin observaciones. Termina con el informe
 * final reenviado tras su rechazo (la aprobación final ya la prueba `ciclo-informe`).
 */
test(
  'ejecución: rechazos del Jefe con reenvío, ampliar el plazo del auditado y aceptación sin observaciones',
  { tag: ['@ejecucion', '@auditor-experto', '@escritura'] },
  async ({ page, context, request, limpieza, comoRol }, testInfo) => {
    test.setTimeout(40 * 60_000);
    await interceptarCorreos(context, testInfo);
    const marca = marcadorE2E();
    const ciclo = new CicloAuditoria({ page, request, limpieza, comoRol, testInfo, marca });
    await ciclo.crear();
    await ciclo.sembrarPorEjecutar();
    await ciclo.preinformeCompletoYEnviado();

    const motivoPreinforme = `${marca} El preinforme no precisa el criterio del hallazgo`;
    await ciclo.jefeRechazaInforme('Rechazar Informe', motivoPreinforme, EJEC.RECHAZADO_PREINFORME_JEFE);
    await ciclo.auditorVeElRechazoYReenvia('ejecucion', motivoPreinforme, EJEC.REVISION_PREINFORME_JEFE);
    await ciclo.jefeApruebaPreinforme();
    await ciclo.auditorAmpliaElPlazo();
    await ciclo.auditadoRevisaPreinforme(false);
    await ciclo.informeFinalCompletoYEnviado(false);

    const motivoFinal = `${marca} El informe final debe ampliar la conclusión`;
    await ciclo.jefeRechazaInforme('Rechazar Informe Final', motivoFinal, EJEC.RECHAZADO_INFORME_FINAL_JEFE);
    await ciclo.auditorVeElRechazoYReenvia('ejecucion', motivoFinal, EJEC.REVISION_INFORME_FINAL_JEFE);
  },
);
