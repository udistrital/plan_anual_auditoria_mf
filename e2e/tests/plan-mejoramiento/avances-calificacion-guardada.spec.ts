// spec: e2e/specs/registro-avances-fase-4.plan.md
import { expect, test } from '../../core/fixtures';
import { resolverAlertas } from '../../pages/alertas';
import { RegistroAvancesPage } from '../../pages/registro-avances.page';
import { sembrarEscenario } from './correos';
import { sembrarAcciones } from './semilla-ciclo';

/**
 * Fase 4, calificación (#925): lo que el auditor califica queda GUARDADO en `calificacion-accion` y lo ve el auditado.
 * Cubre crear (POST) y actualizar (PUT de la anterior a `actual:false`): dos calificaciones seguidas dejan exactamente una
 * vigente. Los correos salen solo a los buzones de prueba (el build de pruebas los redirige). La acción se siembra por el
 * CRUD y se borra con el plan; las calificaciones se borran de forma lógica al final, aunque el escenario falle.
 */
test(
  'el auditor califica una acción dos veces: queda guardado, hay una sola calificación vigente y el auditado la ve con su historial',
  { tag: ['@plan-mejoramiento', '@jefe-oci', '@escritura'] },
  async ({ page, request, comoRol, limpieza }, testInfo) => {
    test.setTimeout(10 * 60_000);
    const { plan, api, asignadoPor, paginaAuditor } = await sembrarEscenario({ page, request, comoRol, limpieza });
    const [accion] = await sembrarAcciones(api, plan, asignadoPor);
    limpieza.registrar(`borrar las calificaciones de la acción ${accion._id}`, async () => {
      for (const c of await api.listar(`calificacion-accion?query=accion_mejora_id:${accion._id},activo:true&limit=0`)) await api.borrar('calificacion-accion', c._id);
    });
    const calificaciones = () => api.listar(`calificacion-accion?query=accion_mejora_id:${accion._id},activo:true&sortby=fecha_calificacion&order=desc&limit=0`);

    const auditor = new RegistroAvancesPage(paginaAuditor);
    await test.step('antes de calificar no hay ninguna calificación guardada', async () => {
      await auditor.abrir(accion._id, 'revisar');
      await auditor.esperarCarga();
      expect(await calificaciones()).toHaveLength(0);
    });

    await test.step('el auditor califica con 60 %: se guarda una calificación vigente «En progreso»', async () => {
      await auditor.iniciarCalificacion();
      await auditor.formulario.escribirPorcentaje(60);
      await auditor.formulario.analisis.fill(`${plan.marcador} Primera revisión: las evidencias del periodo muestran un avance parcial.`);
      await auditor.formulario.botonCalificar.click();
      await resolverAlertas(paginaAuditor);
      await expect.poll(async () => (await calificaciones()).length, { timeout: 60_000, message: 'la calificación debe quedar guardada' }).toBe(1);
      const [primera] = await calificaciones();
      expect(primera.calificacion).toBe(60);
      expect(primera.actual).toBe(true);
      expect(primera.observacion ?? '').toContain('Primera revisión');
      await testInfo.attach('calificación 60 % guardada', { body: await paginaAuditor.screenshot(), contentType: 'image/png' });
    });

    const auditado = await comoRol('jefe-dependencia');
    const registroAuditado = new RegistroAvancesPage(auditado);
    await test.step('el auditado abre la acción y ve la calificación vigente de 60 % con un historial de una calificación', async () => {
      await registroAuditado.abrir(accion._id, 'registrar-avances');
      await registroAuditado.esperarCarga();
      await expect(registroAuditado.calificacionVigente).toContainText('60');
      await expect(registroAuditado.botonHistorial).toHaveText(/Historial \(1\)/);
      await testInfo.attach('el auditado ve la calificación', { body: await auditado.screenshot(), contentType: 'image/png' });
    });

    await test.step('el auditor vuelve a calificar con 90 %: la anterior deja de ser vigente y queda una sola vigente', async () => {
      await auditor.abrir(accion._id, 'revisar');
      await auditor.esperarCarga();
      await auditor.iniciarCalificacion();
      await auditor.formulario.escribirPorcentaje(90);
      await auditor.formulario.analisis.fill(`${plan.marcador} Segunda revisión: la dependencia completó las actividades programadas.`);
      await auditor.formulario.botonCalificar.click();
      await resolverAlertas(paginaAuditor);
      await expect.poll(async () => (await calificaciones()).length, { timeout: 60_000 }).toBe(2);
      await expect
        .poll(async () => (await calificaciones()).filter((c) => c.actual).length, { timeout: 60_000, message: 'debe haber exactamente una calificación vigente' })
        .toBe(1);
      const todas = await calificaciones();
      const vigente = todas.find((c) => c.actual)!;
      const anterior = todas.find((c) => !c.actual)!;
      expect(vigente.calificacion).toBe(90);
      expect(anterior.calificacion).toBe(60);
    });

    await test.step('el auditado, al recargar, ve la vigente de 90 % y dos calificaciones en el historial', async () => {
      await registroAuditado.abrir(accion._id, 'registrar-avances');
      await registroAuditado.esperarCarga();
      await expect(registroAuditado.calificacionVigente).toContainText('90');
      await expect(registroAuditado.botonHistorial).toHaveText(/Historial \(2\)/);
      await testInfo.attach('historial con dos calificaciones', { body: await auditado.screenshot(), contentType: 'image/png' });
    });
  },
);
