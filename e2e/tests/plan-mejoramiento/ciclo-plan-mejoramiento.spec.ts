// spec: e2e/specs/ciclo-plan-mejoramiento.plan.md
import { expect, test } from '../../core/fixtures';
import { resolverAlertas } from '../../pages/alertas';
import { ModalDictamenAccion, ModalDevolucionPlan } from '../../pages/dictamen-plan.page';
import { FormularPlanPage } from '../../pages/formular-plan.page';
import { VerPlanPage } from '../../pages/ver-plan.page';
import { personaDe, tokenDe } from '../programacion/limpieza';
import { ACCION, ESTADO_RECHAZADO, ESTADO_REVISION } from './revision';
import { ApiCrud, pasarARevision, sembrarAcciones, sembrarPlanDelCiclo } from './semilla-ciclo';

const ESTADO_APROBADO = Number(process.env['E2E_ESTADO_APROBADO'] || 7084);

/**
 * Ciclo del plan de mejoramiento entre los tres roles, con escrituras reales en la vigencia dedicada de E2E: el plan
 * llega al auditor con dos acciones (por la semilla: desde #979 el envío del plan interno exige firma electrónica), el auditor dictamina una conforme y otra no conforme y devuelve el plan, el auditado lo
 * reenvía, y el auditor cambia el dictamen de la no conforme y aprueba el plan. Cada corrida crea su propia auditoría (con
 * marcador) y la borra al terminar; los correos salen solo a los buzones de prueba (`NOTIFICACIONES_DESTINATARIOS_DE_PRUEBA`), no a terceros.
 *
 * Las dos acciones se siembran por el CRUD: el gateway de pruebas aún no tiene registrados `POST/PUT accion-mejora` del MID
 * (#959 F2, responde 405), por donde las crea y edita la interfaz. Formular y editar la acción desde el modal se cubre con
 * los escenarios simulados `registrar-*` y `formular-accion-*`; falta el recorrido real cuando se registre esa ruta.
 */
test(
  'ciclo del plan: enviar, dictaminar, devolver, reenviar, cambiar el dictamen y aprobar',
  { tag: ['@plan-mejoramiento', '@jefe-oci', '@escritura'] },
  async ({ page, request, comoRol, limpieza }, testInfo) => {
    test.setTimeout(15 * 60_000);
    await page.goto('/');
    await expect.poll(() => personaDe(page), { message: 'la cuenta de prueba tiene persona_id', timeout: 60_000 }).toBeDefined();
    const asignadoPor = (await personaDe(page))!;
    const paginaAuditor = await comoRol('auditor');
    await paginaAuditor.goto('/');
    await expect.poll(() => personaDe(paginaAuditor), { timeout: 60_000 }).toBeDefined();
    const auditorId = (await personaDe(paginaAuditor))!;

    const plan = await sembrarPlanDelCiclo({ request, token: () => tokenDe(page), auditorId, asignadoPor, registrarLimpieza: limpieza.registrar });
    const api = new ApiCrud(request, () => tokenDe(page));
    const estadoDelPlan = async () => (await api.listar(`plan-mejoramiento?query=_id:${plan.planId}&limit=1`))[0]?.estado_id;
    const acciones = () => api.listar(`accion-mejora?query=plan_mejoramiento_id:${plan.planId},activo:true&sortby=fecha_creacion&order=asc&limit=0`);

    // ── 1. El auditado envía el plan con sus acciones ──────────────────────────────────────────
    await sembrarAcciones(api, plan, asignadoPor);
    const auditado = await comoRol('jefe-dependencia');
    const registrar = new FormularPlanPage(auditado);
    await test.step('auditado: abre Registrar plan y ve las dos acciones formuladas', async () => {
      await registrar.abrir(plan.auditoriaId);
      await expect(registrar.valorAvance).toContainText('100% completado');
      await expect(registrar.valorAvance).toContainText('(2 de 2 hallazgos con acciones)');
      await testInfo.attach('auditado: las dos acciones formuladas', { body: await auditado.screenshot(), contentType: 'image/png' });
    });

    // Desde #979 el plan interno llega al auditor con la firma electrónica de las dependencias: se envía por la semilla
    await test.step('el plan pasa a revisión del auditor (semilla: la firma electrónica no se automatiza)', async () => {
      await pasarARevision(api, plan, asignadoPor, ESTADO_REVISION);
      await expect.poll(estadoDelPlan, { timeout: 60_000 }).toBe(ESTADO_REVISION);
    });

    // ── 2. El auditor dictamina y devuelve el plan ────────────────────────────────────────────
    const verPlanAuditor = new VerPlanPage(paginaAuditor);
    const dictaminar = async (pagina: typeof paginaAuditor, boton: ReturnType<VerPlanPage['botonesDictaminar']['first']>, conforme: boolean, concepto: string) => {
      await boton.click();
      const modal = new ModalDictamenAccion(pagina);
      await modal.esperarAbierto();
      await (conforme ? modal.opcionConforme : modal.opcionNoConforme).click();
      await modal.concepto.fill(concepto);
      await modal.botonRegistrar.click();
      await resolverAlertas(pagina);
      await expect(modal.dialogo).toBeHidden();
    };

    await test.step('auditor: dictamina la primera acción conforme y la segunda no conforme', async () => {
      await verPlanAuditor.abrir(plan.auditoriaId);
      await expect(paginaAuditor.getByRole('heading', { name: 'Revisión y Evaluación del Plan de Mejoramiento' })).toBeVisible();
      await dictaminar(paginaAuditor, verPlanAuditor.botonesDictaminar.first(), true, 'La acción ataca la causa del hallazgo.');
      await expect(verPlanAuditor.avanceDictamen).toContainText('50% dictaminado', { timeout: 60_000 });
      await dictaminar(paginaAuditor, verPlanAuditor.botonesDictaminar.first(), false, 'La acción planteada no es verificable; debe precisarse.');
      await expect(verPlanAuditor.avanceDictamen).toContainText('100% dictaminado', { timeout: 60_000 });
      await testInfo.attach('auditor: dictamen completo con una acción no conforme', { body: await paginaAuditor.screenshot(), contentType: 'image/png' });
    });

    await test.step('auditor: «Devolver con observaciones» deja el plan devuelto', async () => {
      await expect(verPlanAuditor.botonAprobar).toBeDisabled();
      await verPlanAuditor.botonDevolver.click();
      const modal = new ModalDevolucionPlan(paginaAuditor);
      await modal.esperarAbierto();
      await modal.motivo.fill('Precisar la acción del segundo hallazgo para que sea verificable.');
      await modal.botonConfirmar.click();
      await resolverAlertas(paginaAuditor);
      await expect.poll(estadoDelPlan, { timeout: 60_000 }).toBe(ESTADO_RECHAZADO);
    });

    // ── 3. El auditado ve el plan devuelto y lo reenvía ───────────────────────────────────────
    await test.step('auditado: ve el plan devuelto; vuelve a revisión por la semilla', async () => {
      await registrar.abrir(plan.auditoriaId);
      await expect(registrar.chipEstado).toContainText(/devuelto|rechazado|observaciones/i);
      await pasarARevision(api, plan, asignadoPor, ESTADO_REVISION);
      await expect.poll(estadoDelPlan, { timeout: 60_000 }).toBe(ESTADO_REVISION);
    });

    // ── 4. El auditor cambia el dictamen de la no conforme y aprueba el plan ───────────────────
    await test.step('auditor: cambia el dictamen de la acción no conforme a conforme y aprueba el plan', async () => {
      await verPlanAuditor.abrir(plan.auditoriaId);
      await expect(verPlanAuditor.botonesCambiarDictamen).toHaveCount(2, { timeout: 60_000 });
      const filaNoConforme = paginaAuditor.locator('tr.mat-mdc-row').filter({ has: paginaAuditor.locator('td.mat-column-estadoDictamen .estado-chip', { hasText: 'No conforme' }) });
      await dictaminar(paginaAuditor, filaNoConforme.getByRole('button', { name: 'Cambiar dictamen' }), true, 'La dependencia atendió la observación: la acción es conforme.');
      await expect(verPlanAuditor.botonAprobar).toBeEnabled({ timeout: 60_000 });
      await testInfo.attach('auditor: todas las acciones conformes', { body: await paginaAuditor.screenshot(), contentType: 'image/png' });
      await verPlanAuditor.botonAprobar.click();
      await paginaAuditor.getByRole('button', { name: /Confirmar y aprobar plan/ }).click();
      await resolverAlertas(paginaAuditor);
      await expect.poll(estadoDelPlan, { timeout: 90_000 }).toBe(ESTADO_APROBADO);
    });

    await test.step('el plan aprobado numeró sus acciones y quedaron conformes', async () => {
      const finales = await acciones();
      expect(finales).toHaveLength(2);
      for (const a of finales) {
        expect(a.estado_id).toBe(ACCION.APROBADA);
        expect(String(a.no_accion ?? ''), 'la aprobación del plan numera las acciones').not.toBe('');
      }
    });
  },
);
