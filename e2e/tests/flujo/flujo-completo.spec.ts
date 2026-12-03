// spec: e2e/specs/ciclo-auditoria.plan.md
import { test, expect } from '../../core/fixtures';
import { CicloAuditoria } from './ciclo-auditoria';
import { interceptarCorreos, marcadorE2E } from '../programacion/limpieza';

/**
 * Recorrido completo de una auditoría interna, sin sembrar nada: creación, Planeación (programa de trabajo, aprobación del
 * Jefe y del auditado), Ejecución (preinforme, observaciones del auditado, informe final aprobado) hasta el plan de
 * mejoramiento sin plan. Todo por la interfaz, con firma electrónica y gestor documental reales; la limpieza es lógica.
 */
test(
  'recorrido completo: de la auditoría asignada al informe final aprobado',
  { tag: ['@flujo', '@auditor-experto', '@escritura'] },
  async ({ page, context, request, limpieza, comoRol }, testInfo) => {
    test.setTimeout(75 * 60_000);
    const correos = await interceptarCorreos(context, testInfo);
    const ciclo = new CicloAuditoria({ page, request, limpieza, comoRol, testInfo, marca: marcadorE2E(), correos });
    await ciclo.crear();
    await ciclo.programaCompletoYEnviado();
    await ciclo.jefeApruebaPrograma();
    await ciclo.auditadoFirmaCartaYEnvia();
    await ciclo.auditorIniciaEjecucion();
    await ciclo.preinformeCompletoYEnviado();
    await ciclo.jefeApruebaPreinforme();
    await ciclo.auditadoRevisaPreinforme(true);
    await ciclo.informeFinalCompletoYEnviado(true);
    await ciclo.jefeApruebaInformeFinal();
    await ciclo.planDeMejoramientoVisible();
    await test.step('las transiciones armaron sus correos (interceptados, ninguno se envió)', async () => {
      await testInfo.attach('correos del recorrido', { body: correos.join('\n') || '(ninguno)', contentType: 'text/plain' });
      expect(correos.length, 'al menos una transición del recorrido genera correo').toBeGreaterThan(0);
    });
  },
);
