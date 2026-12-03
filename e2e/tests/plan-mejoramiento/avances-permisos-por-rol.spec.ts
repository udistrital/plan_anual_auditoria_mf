// spec: e2e/specs/registro-avances-fase-4.plan.md
import { expect, test } from '../../core/fixtures';
import { RegistroAvancesPage } from '../../pages/registro-avances.page';
import { sembrarEscenario } from './correos';
import { sembrarAcciones } from './semilla-ciclo';

/**
 * Fase 4, permisos (#924, #925) sobre una acción real sembrada: solo el auditor asignado al plan ve el cargue y la calificación;
 * el auditado no puede calificar ni bloquear el cargue, y un auditor que NO es el asignado tampoco. Se comprueba además que
 * ninguno de los dos escribió nada: la acción conserva su cargue y no hay calificaciones. Se escribe solo para sembrar el plan.
 */
test(
  'solo el auditor asignado califica y controla el cargue: el auditado y un auditor no asignado no pueden y no escriben nada',
  { tag: ['@plan-mejoramiento', '@jefe-oci', '@escritura'] },
  async ({ page, request, comoRol, limpieza }, testInfo) => {
    test.setTimeout(10 * 60_000);
    const { plan, api, asignadoPor, paginaAuditor } = await sembrarEscenario({ page, request, comoRol, limpieza });
    const [accion] = await sembrarAcciones(api, plan, asignadoPor);
    const calificaciones = () => api.listar(`calificacion-accion?query=accion_mejora_id:${accion._id},activo:true&limit=0`);
    const enRevision = async () => (await api.listar(`accion-mejora?query=_id:${accion._id}&limit=1`))[0]?.en_revision as boolean;
    const inicial = await enRevision();

    await test.step('control: el auditor asignado sí ve el cargue y puede calificar', async () => {
      const auditor = new RegistroAvancesPage(paginaAuditor);
      await auditor.abrir(accion._id, 'revisar');
      await auditor.esperarCarga();
      await expect(auditor.botonCargue).toBeVisible();
      await expect(auditor.formulario.raiz).toBeVisible();
    });

    const sinPoder = async (rol: string, variante: 'revisar' | 'registrar-avances') => {
      const pagina = await comoRol(rol);
      const registro = new RegistroAvancesPage(pagina);
      await registro.abrir(accion._id, variante);
      await registro.esperarCarga();
      await expect(registro.botonCargue, `${rol} no controla el cargue`).toHaveCount(0);
      await expect(registro.formulario.raiz, `${rol} no ve el formulario de calificación`).toHaveCount(0);
      await expect(registro.botonNuevaCalificacion, `${rol} no puede iniciar una calificación`).toHaveCount(0);
      await testInfo.attach(`vista de ${rol} (${variante})`, { body: await pagina.screenshot(), contentType: 'image/png' });
    };

    await test.step('el auditado, abriendo incluso la variante del auditor, no controla el cargue ni califica', () => sinPoder('jefe-dependencia', 'revisar'));
    await test.step('el auditado, en su propia variante, tampoco', () => sinPoder('jefe-dependencia', 'registrar-avances'));
    await test.step('un auditor experto no asignado al plan no controla el cargue ni califica', () => sinPoder('auditor-experto', 'revisar'));

    await test.step('ninguno escribió: sin calificaciones y el cargue sigue como estaba', async () => {
      expect(await calificaciones()).toHaveLength(0);
      expect(await enRevision()).toBe(inicial);
    });
  },
);
