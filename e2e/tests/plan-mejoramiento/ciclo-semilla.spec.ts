// spec: e2e/specs/ciclo-plan-mejoramiento.plan.md
import { test, expect } from '../../core/fixtures';
import { FormulacionPlanesPage } from '../../pages/formulacion-planes.page';
import { personaDe, tokenDe } from '../programacion/limpieza';
import { sembrarPlanDelCiclo } from './semilla-ciclo';

/**
 * Comprueba la semilla del ciclo: la auditoría que crea la corrida aparece al auditado en «Sin plan» y al auditor en su
 * bandeja, y todo lo que se creó se borra al terminar (la limpieza corre aunque falle). Escribe en la vigencia de E2E.
 */
test(
  'la semilla del ciclo deja un plan «Sin plan» visible para el auditado y el auditor, y se limpia al terminar',
  { tag: ['@plan-mejoramiento', '@jefe-oci', '@escritura'] },
  async ({ page, request, comoRol, limpieza }, testInfo) => {
    test.setTimeout(5 * 60_000);
    await page.goto('/');
    await expect.poll(() => personaDe(page), { message: 'la cuenta de prueba tiene persona_id', timeout: 60_000 }).toBeDefined();
    const asignadoPor = (await personaDe(page))!;
    const auditor = await comoRol('auditor');
    await auditor.goto('/');
    await expect.poll(() => personaDe(auditor), { timeout: 60_000 }).toBeDefined();
    const auditorId = (await personaDe(auditor))!;

    const plan = await test.step('siembra la auditoría con informe final aprobado y su plan en «Sin plan»', () =>
      sembrarPlanDelCiclo({ request, token: () => tokenDe(page), auditorId, asignadoPor, registrarLimpieza: limpieza.registrar }));
    await testInfo.attach('semilla', { body: JSON.stringify(plan, null, 2), contentType: 'application/json' });

    await test.step('el auditado la ve en su bandeja con el plan «Sin plan»', async () => {
      const auditado = await comoRol('jefe-dependencia');
      const bandeja = new FormulacionPlanesPage(auditado);
      await bandeja.abrirConVigencia('Registro de Planes de Mejoramiento', '2010');
      const fila = bandeja.filas.filter({ hasText: plan.titulo });
      await expect(fila).toHaveCount(1, { timeout: 60_000 });
      await expect(fila).toContainText(/Sin plan|Sin formular|Sin Plan/i);
      await testInfo.attach('bandeja del auditado con la semilla', { body: await auditado.screenshot(), contentType: 'image/png' });
    });

    await test.step('el auditor la ve en su bandeja de revisión', async () => {
      const bandeja = new FormulacionPlanesPage(auditor);
      await bandeja.abrirConVigencia('Bandeja de Revisión y Dictamen de Planes', '2010');
      await expect(bandeja.filas.filter({ hasText: plan.titulo })).toHaveCount(1, { timeout: 60_000 });
    });
  },
);
