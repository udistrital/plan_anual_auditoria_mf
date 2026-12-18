// spec: e2e/specs/foro-accion.plan.md
import { test, expect } from '../../core/fixtures';
import { RegistroAvancesPage } from '../../pages/registro-avances.page';
import { sembrarEscenario } from './correos';
import { sembrarAcciones } from './semilla-ciclo';

// Control Interno comenta aunque no esté asignado al plan (como en Sísifo v1). La cuenta de Jefe OCI no tiene acciones propias
// en su listado, así que el escenario siembra un plan con su acción (se borra al terminar) y abre esa acción; no escribe en el foro.
test(
  'el Jefe de Control Interno ve el área de redacción del foro de una acción',
  { tag: ['@plan-mejoramiento', '@jefe-oci', '@escritura'] },
  async ({ page, request, comoRol, limpieza }, testInfo) => {
    test.setTimeout(10 * 60_000);
    const { plan, api, asignadoPor } = await sembrarEscenario({ page, request, comoRol, limpieza });
    const [accion] = await sembrarAcciones(api, plan, asignadoPor);
    const registro = new RegistroAvancesPage(page);
    await registro.abrir(accion._id, 'revisar');
    await registro.esperarCarga();
    const foro = registro.foro;

    await test.step('el foro abre y lee los mensajes', async () => {
      await registro.abrirForo();
      await expect(foro.titulo).toBeVisible();
    });

    await test.step('el rol de Control Interno puede redactar, esté o no asignado al plan', async () => {
      await expect(foro.campo).toBeVisible();
      await expect(foro.soloLectura).toHaveCount(0);
      await foro.campo.fill('Mensaje de prueba sin enviar');
      await expect(foro.botonEnviar).toBeEnabled();
      await testInfo.attach('foro con redacción para Control Interno', { body: await page.screenshot(), contentType: 'image/png' });
    });
  },
);
