// spec: e2e/specs/registrar-plan-mejoramiento.plan.md
import { expect, test } from '../../core/fixtures';
import { resolverAlertas } from '../../pages/alertas';
import { FormularPlanPage } from '../../pages/formular-plan.page';
import { sembrarEscenario } from './correos';

/**
 * Formulación (#905, #947, #959) con escritura REAL por el gateway de pruebas, sin simular nada: el auditado crea una acción
 * (POST accion-mejora del MID + responsable + estado), la edita (PUT del MID), cambia la fuente del plan (PUT plan-mejoramiento
 * del CRUD) y la elimina. Cada paso se comprueba contra el CRUD, no solo en pantalla. Los correos salen a los buzones de
 * prueba. El plan se siembra y se borra con todo lo que cuelga de él, incluidas las acciones creadas desde la interfaz.
 */
test(
  'el auditado crea, edita y elimina una acción y cambia la fuente del plan: todo queda guardado en el CRUD',
  { tag: ['@plan-mejoramiento', '@jefe-dependencia', '@escritura'] },
  async ({ page, request, comoRol, limpieza }, testInfo) => {
    test.setTimeout(10 * 60_000);
    const { plan, api } = await sembrarEscenario({ page, request, comoRol, limpieza });
    const acciones = () => api.listar(`accion-mejora?query=plan_mejoramiento_id:${plan.planId},activo:true&limit=0`);
    const planGuardado = async () => (await api.listar(`plan-mejoramiento?query=_id:${plan.planId}&limit=1`))[0];

    const registrar = new FormularPlanPage(page);
    await test.step('abre Registrar plan: el plan sembrado no tiene acciones', async () => {
      await registrar.abrir(plan.auditoriaId);
      expect(await acciones()).toHaveLength(0);
    });

    const causa1 = `${plan.marcador} Causa escrita por la dependencia en la prueba.`;
    await test.step('crea una acción con «Agregar Acción»: se guarda con su responsable líder y su estado', async () => {
      const modal = await registrar.abrirAgregarAccion(registrar.filasHallazgo.first());
      await modal.llenarObligatorios(causa1, `${plan.marcador} Acción planteada por la dependencia.`);
      await testInfo.attach('acción lista para guardar', { body: await page.screenshot(), contentType: 'image/png' });
      await modal.botonGuardar.click();
      await resolverAlertas(page);
      await expect(modal.dialogo).toBeHidden();
      await expect.poll(async () => (await acciones()).length, { timeout: 60_000, message: 'la acción debe quedar guardada' }).toBe(1);
      const [accion] = await acciones();
      expect(accion.causa).toBe(causa1);
      expect(accion.activo).toBe(true);
      expect(accion.en_revision, 'el cargue nace habilitado (#959)').toBe(true);
      const lideres = (await api.listar(`responsable-accion?query=accion_mejora_id:${accion._id},activo:true&limit=0`)).filter((r) => r.dependencia_lider);
      expect(lideres.length, 'la acción tiene al menos una dependencia líder').toBeGreaterThanOrEqual(1);
      const estados = await api.listar(`accion-mejora-estado?query=accion_mejora_id:${accion._id},activo:true&limit=0`);
      expect(estados.length, 'se registró el estado inicial de la acción').toBeGreaterThanOrEqual(1);
    });

    await test.step('la acción aparece en la tabla del hallazgo', async () => {
      await expect(registrar.filasAccion.first()).toBeVisible({ timeout: 60_000 });
      await expect(registrar.causaEnFila(registrar.filasAccion.first())).toContainText('Causa escrita por la dependencia');
    });

    const causa2 = `${plan.marcador} Causa corregida después de crear la acción.`;
    await test.step('edita la acción: el cambio queda guardado', async () => {
      const modal = await registrar.abrirEditarAccion(registrar.filasAccion.first());
      await modal.escribirCausa(causa2);
      await modal.botonGuardar.click();
      await resolverAlertas(page);
      await expect(modal.dialogo).toBeHidden();
      await expect.poll(async () => (await acciones())[0]?.causa, { timeout: 60_000, message: 'la causa editada debe quedar guardada' }).toBe(causa2);
      expect(await acciones(), 'editar no duplica la acción').toHaveLength(1);
    });

    await test.step('cambia la fuente del plan: queda guardada en el plan', async () => {
      const antes = (await planGuardado()).fuente;
      await registrar.selectFuente.click();
      const opciones = page.getByRole('option');
      await expect(opciones.first()).toBeVisible();
      const otra = opciones.and(page.locator('[aria-selected="false"]')).first();
      await otra.click();
      // Guardar la fuente no muestra alerta: solo avisa si falla
      await expect(page.locator('.swal2-popup.swal2-icon-error')).toBeHidden();
      await expect.poll(async () => (await planGuardado()).fuente, { timeout: 60_000, message: 'la fuente debe cambiar en el plan' }).not.toBe(antes);
      await testInfo.attach('fuente cambiada', { body: await page.screenshot(), contentType: 'image/png' });
    });

    await test.step('elimina la acción: pide confirmación y deja de estar activa', async () => {
      await registrar.elegirOpcionAccion(registrar.filasAccion.first(), /Eliminar Acción/);
      const aviso = page.locator('.swal2-popup');
      await expect(aviso).toContainText('¿Eliminar esta acción de mejora?');
      // Tras confirmar no hay aviso de éxito: se confirma a mano y el resultado se comprueba en el CRUD
      await aviso.locator('.swal2-confirm').click();
      await expect.poll(async () => (await acciones()).length, { timeout: 60_000, message: 'la acción eliminada no debe seguir activa' }).toBe(0);
      await expect(registrar.filasAccion).toHaveCount(0);
    });
  },
);
