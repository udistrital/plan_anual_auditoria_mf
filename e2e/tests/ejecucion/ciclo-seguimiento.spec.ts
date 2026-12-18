// spec: e2e/specs/ciclo-auditoria.plan.md
import { test } from '../../core/fixtures';
import { CicloAuditoria } from '../flujo/ciclo-auditoria';
import { interceptarCorreos, marcadorE2E } from '../programacion/limpieza';

/**
 * Seguimiento (solo informe final): el auditor redacta el informe de seguimiento con su PDF en el gestor documental y lo envía;
 * el Jefe lo rechaza con su motivo, el auditor lo ve y lo reenvía, y el Jefe lo aprueba con firma electrónica. A diferencia de la
 * auditoría interna, no hay preinforme ni nace plan de mejoramiento. Arranca de una auditoría de tipo «Seguimiento» creada por la
 * interfaz y llevada a «por ejecutar» por el CRUD.
 */
test(
  'seguimiento: el informe se envía, el Jefe lo rechaza y lo aprueba con firma, sin plan de mejoramiento',
  { tag: ['@ejecucion', '@auditor-experto', '@escritura'] },
  async ({ page, context, request, limpieza, comoRol }, testInfo) => {
    test.setTimeout(30 * 60_000);
    await interceptarCorreos(context, testInfo);
    const marca = marcadorE2E();
    const ciclo = new CicloAuditoria({ page, request, limpieza, comoRol, testInfo, marca, tipoEvaluacion: 'Seguimiento' });
    const motivo = `${marca} Falta sustentar las conclusiones del seguimiento`;
    await ciclo.crear();
    await ciclo.sembrarPorEjecutar();
    await ciclo.informeSeguimientoCompletoYEnviado();
    await ciclo.jefeRechazaSeguimiento(motivo);
    await ciclo.auditorVeElRechazoDelSeguimientoYReenvia(motivo);
    await ciclo.jefeApruebaSeguimiento();
  },
);
