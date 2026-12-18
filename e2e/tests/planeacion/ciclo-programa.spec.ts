// spec: e2e/specs/ciclo-auditoria.plan.md
import { test } from '../../core/fixtures';
import { environment } from '../../../src/environments/environment.development';
import { CicloAuditoria } from '../flujo/ciclo-auditoria';
import { interceptarCorreos, marcadorE2E } from '../programacion/limpieza';

const PLAN = environment.AUDITORIA_ESTADO.PLANEACION;
const EJEC = environment.AUDITORIA_ESTADO.EJECUCION;

/**
 * Planeación (fase 2) de una auditoría interna, con escritura real y sin sembrar nada: el auditor experto crea una auditoría
 * especial (no necesita el PAA ni al secretario), la edita para generar su concreta y le asigna al auditor de prueba; desde
 * ahí todo es el flujo de Planeación por la interfaz, con firma electrónica y gestor documental reales. Cada transición se
 * comprueba contra `auditoria-estado` en el CRUD.
 */
test(
  'planeación: del auditor asignado al programa de trabajo aprobado por el Jefe y el auditado, hasta iniciar la ejecución',
  { tag: ['@planeacion', '@auditor-experto', '@escritura'] },
  async ({ page, context, request, limpieza, comoRol }, testInfo) => {
    test.setTimeout(30 * 60_000);
    await interceptarCorreos(context, testInfo);
    const ciclo = new CicloAuditoria({ page, request, limpieza, comoRol, testInfo, marca: marcadorE2E() });
    await ciclo.crear();
    await ciclo.programaCompletoYEnviado();
    await ciclo.jefeApruebaPrograma();
    await ciclo.auditadoFirmaCartaYEnvia();
    await ciclo.auditorIniciaEjecucion();
  },
);
