// spec: e2e/specs/ciclo-auditoria.plan.md
import { test, expect } from '../../core/fixtures';
import { CicloAuditoria } from './ciclo-auditoria';
import { interceptarCorreos, marcadorE2E } from '../programacion/limpieza';

/**
 * Permisos por rol sobre una auditoría real: quién la ve y qué acciones le ofrece el menú según el estado. El auditado (jefe y
 * asistente de dependencia) solo la ve cuando llega a su revisión, y nunca puede editarla ni iniciar la ejecución; el Jefe OCI y el
 * auditor experto la ven siempre; el auditor asignado la ve y la gestiona. No escribe nada salvo la auditoría de prueba.
 */
test(
  'permisos por rol: quién ve la auditoría y qué acciones tiene según el estado',
  { tag: ['@flujo', '@auditor-experto', '@escritura'] },
  async ({ page, context, request, limpieza, comoRol }, testInfo) => {
    test.setTimeout(20 * 60_000);
    await interceptarCorreos(context, testInfo);
    const ciclo = new CicloAuditoria({ page, request, limpieza, comoRol, testInfo, marca: marcadorE2E() });
    await ciclo.crear();

    await test.step('con el auditor asignado: el equipo OCI la ve y el auditado todavía no', async () => {
      expect(await ciclo.accionesVisibles('jefe-oci', 'planeacion'), 'el Jefe OCI la ve').not.toBeNull();
      expect(await ciclo.accionesVisibles('auditor', 'planeacion'), 'el auditor asignado la ve').not.toBeNull();
      expect(await ciclo.accionesVisibles('jefe-dependencia', 'planeacion'), 'el jefe de la dependencia aún no la ve').toBeNull();
      expect(await ciclo.accionesVisibles('asistente-dependencia', 'planeacion'), 'el asistente de la dependencia aún no la ve').toBeNull();
    });

    await ciclo.sembrarPorEjecutar();

    await test.step('por ejecutar: el auditado la ve pero sin acciones de edición ni de inicio', async () => {
      const jefeDep = await ciclo.accionesVisibles('jefe-dependencia', 'planeacion');
      expect(jefeDep, 'el jefe de la dependencia la ve ya aprobada por él').not.toBeNull();
      expect(jefeDep!.join('|'), 'no puede editar ni iniciar la ejecución').not.toMatch(/Editar Auditor|Iniciar Ejecuci/i);
      const asistente = await ciclo.accionesVisibles('asistente-dependencia', 'planeacion');
      if (asistente) expect(asistente.join('|')).not.toMatch(/Editar Auditor|Iniciar Ejecuci/i);
    });

    await test.step('el auditor asignado y el Jefe la ven en Ejecución; el auditado no puede crear el preinforme', async () => {
      const auditor = await ciclo.accionesVisibles('auditor', 'ejecucion');
      expect(auditor, 'el auditor la ve en Ejecución').not.toBeNull();
      expect(auditor!.join('|'), 'el auditor puede crear el preinforme').toMatch(/Preinforme/i);
      expect(await ciclo.accionesVisibles('jefe-oci', 'ejecucion'), 'el Jefe OCI la ve en Ejecución').not.toBeNull();
      const jefeDep = await ciclo.accionesVisibles('jefe-dependencia', 'ejecucion');
      if (jefeDep) expect(jefeDep.join('|'), 'el auditado no edita el preinforme').not.toMatch(/Editar Preinforme|Enviar a Jefe/i);
    });
  },
);
