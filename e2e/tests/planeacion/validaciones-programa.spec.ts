// spec: e2e/specs/ciclo-auditoria.plan.md
import { test } from '../../core/fixtures';
import { CicloAuditoria } from '../flujo/ciclo-auditoria';
import { interceptarCorreos, marcadorE2E } from '../programacion/limpieza';

/** Planeación, validaciones: el programa de trabajo con la información vacía no guarda ni avanza de estado. */
test(
  'planeación: el programa de trabajo vacío no avanza',
  { tag: ['@planeacion', '@auditor-experto', '@escritura'] },
  async ({ page, context, request, limpieza, comoRol }, testInfo) => {
    test.setTimeout(15 * 60_000);
    await interceptarCorreos(context, testInfo);
    const ciclo = new CicloAuditoria({ page, request, limpieza, comoRol, testInfo, marca: marcadorE2E() });
    await ciclo.crear();
    await ciclo.programaVacioNoAvanza();
  },
);
