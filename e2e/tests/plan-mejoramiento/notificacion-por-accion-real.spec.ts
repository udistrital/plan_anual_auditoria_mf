// spec: e2e/specs/notificaciones-plan-mejoramiento-959.plan.md
import { expect, test } from '../../core/fixtures';
import { resolverAlertas } from '../../pages/alertas';
import { RegistroAvancesPage } from '../../pages/registro-avances.page';
import { esperarCorreo, sembrarEscenario, vigilarCorreos } from './correos';
import { sembrarAcciones } from './semilla-ciclo';

/**
 * NOT-009, NOT-010 y NOT-011 con envío real (las que se disparan por acción): el auditor del plan bloquea el cargue de una acción,
 * lo habilita de nuevo y la califica; cada paso manda su correo al buzón de prueba. La acción se siembra por el CRUD (el gateway
 * de pruebas aún no registra `POST/PUT accion-mejora` del MID) y se borra con el plan; el cargue se alterna por el CRUD, como lo
 * hace la interfaz.
 */
test(
  'el auditor bloquea y habilita el cargue y califica una acción, y salen los tres correos solo al buzón de prueba',
  { tag: ['@plan-mejoramiento', '@jefe-oci', '@escritura', '@notificaciones'] },
  async ({ page, request, comoRol, limpieza }, testInfo) => {
    test.setTimeout(10 * 60_000);
    const { plan, api, asignadoPor, paginaAuditor } = await sembrarEscenario({ page, request, comoRol, limpieza });
    const [accion] = await sembrarAcciones(api, plan, asignadoPor);
    limpieza.registrar(`borrar las calificaciones de la acción ${accion._id}`, async () => {
      for (const c of await api.listar(`calificacion-accion?query=accion_mejora_id:${accion._id},activo:true&limit=0`)) await api.borrar('calificacion-accion', c._id);
    });
    const enviados = vigilarCorreos(paginaAuditor);

    const registro = new RegistroAvancesPage(paginaAuditor);
    await test.step('el auditor abre la acción desde su ruta de revisión', async () => {
      await registro.abrir(accion._id, 'revisar');
      await registro.esperarCarga();
      await expect(registro.botonCargue).toBeVisible({ timeout: 60_000 });
    });

    await test.step('«Bloquear cargue para revisar» manda el aviso de cargue bloqueado', async () => {
      await expect(registro.botonCargue).toHaveText(/Bloquear cargue para revisar/);
      await registro.botonCargue.click();
      await resolverAlertas(paginaAuditor);
      const correo = await esperarCorreo(enviados, 'SISIFO_PM_CARGUE_BLOQUEADO');
      await testInfo.attach('correo enviado (cargue bloqueado)', { body: JSON.stringify({ ...correo, variables: Object.keys(correo.variables) }, null, 2), contentType: 'application/json' });
    });

    await test.step('«Habilitar cargue» manda el aviso de cargue habilitado', async () => {
      await expect(registro.botonCargue).toHaveText(/Habilitar cargue/, { timeout: 60_000 });
      await registro.botonCargue.click();
      await resolverAlertas(paginaAuditor);
      const correo = await esperarCorreo(enviados, 'SISIFO_PM_CARGUE_HABILITADO');
      await testInfo.attach('correo enviado (cargue habilitado)', { body: JSON.stringify({ ...correo, variables: Object.keys(correo.variables) }, null, 2), contentType: 'application/json' });
    });

    await test.step('calificar la acción manda el aviso de calificación registrada', async () => {
      await registro.iniciarCalificacion();
      await registro.formulario.escribirPorcentaje(60);
      await registro.formulario.analisis.fill(`${plan.marcador} Se revisaron las evidencias del periodo y el avance es acorde con lo programado.`);
      await testInfo.attach('formulario de calificación diligenciado', { body: await paginaAuditor.screenshot(), contentType: 'image/png' });
      await registro.formulario.botonCalificar.click();
      await resolverAlertas(paginaAuditor);
      const correo = await esperarCorreo(enviados, 'SISIFO_PM_CALIFICACION_REGISTRADA');
      await testInfo.attach('correo enviado (calificación registrada)', { body: JSON.stringify({ ...correo, variables: Object.keys(correo.variables) }, null, 2), contentType: 'application/json' });
    });
  },
);
