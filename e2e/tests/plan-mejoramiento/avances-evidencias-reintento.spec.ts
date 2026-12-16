// spec: e2e/specs/registro-avances-fase-4.plan.md
import { expect, test } from '../../core/fixtures';
import { RegistroAvancesPage } from '../../pages/registro-avances.page';
import { archivosDePrueba } from './evidencias';
import { sembrarEscenario } from './correos';
import { sembrarAcciones } from './semilla-ciclo';

/**
 * #980: si un archivo falla (aquí se corta la conexión de la subida del segundo), los demás igual se guardan, el modal
 * lo informa y «Reintentar fallidos» solo vuelve a subir el que falló, sin duplicar los ya guardados.
 */
test(
  'un archivo que falla no frena a los demás y «Reintentar fallidos» sube solo ese',
  { tag: ['@plan-mejoramiento', '@jefe-oci', '@escritura'] },
  async ({ page, request, comoRol, limpieza }, testInfo) => {
    test.setTimeout(10 * 60_000);
    const { plan, api, asignadoPor } = await sembrarEscenario({ page, request, comoRol, limpieza });
    const [accion] = await sembrarAcciones(api, plan, asignadoPor);
    limpieza.registrar(`desactivar las evidencias de la acción ${accion._id}`, async () => {
      for (const d of await api.listar(`documento?query=referencia_id:${accion._id},activo:true&limit=0`)) await api.borrar('documento', d._id);
    });
    const evidencias = () => api.listar(`documento?query=referencia_id:${accion._id},activo:true&limit=0`);
    const archivos = archivosDePrueba(testInfo.outputPath('archivos'), plan.marcador);
    const nombres = [archivos.pdf, archivos.xlsx, archivos.png].map((r) => r.split('/').pop()!);

    const auditado = await comoRol('jefe-dependencia');
    const registro = new RegistroAvancesPage(auditado);
    let peticiones = 0;
    let cortar = true;
    // Se corta la subida del segundo archivo (simula una caída de la conexión); no se escribe nada en el gestor
    await auditado.route(/document\/uploadAnyFormat/, async (ruta) => {
      peticiones++;
      if (cortar && peticiones === 2) return ruta.abort('connectionreset');
      return ruta.continue();
    });

    await registro.abrir(accion._id, 'registrar-avances');
    await registro.esperarCarga();

    await test.step('sube tres archivos y el segundo falla: los otros dos quedan guardados', async () => {
      await registro.elegirArchivos([archivos.pdf, archivos.xlsx, archivos.png]);
      await registro.botonSubir.click();
      await expect(registro.resumenCargue).toContainText('Se guardaron 2 de 3 archivos. 1 no se pudo guardar', { timeout: 180_000 });
      await expect(registro.botonReintentar).toBeVisible();
      await expect(registro.estadoArchivos.nth(1)).toContainText('conexión');
      expect((await evidencias()).map((d: any) => d.metadatos?.nombre).sort()).toEqual([nombres[0], nombres[2]].sort());
      await testInfo.attach('un archivo falló', { body: await auditado.screenshot(), contentType: 'image/png' });
    });

    await test.step('«Reintentar fallidos» sube solo el que falló y no duplica los ya guardados', async () => {
      cortar = false;
      const antes = peticiones;
      await registro.botonReintentar.click();
      await expect(registro.resumenCargue).toHaveText('Se guardaron 3 de 3 archivos.', { timeout: 180_000 });
      expect(peticiones - antes, 'solo se vuelve a subir el fallido').toBe(1);
      const guardadas = (await evidencias()).map((d: any) => d.metadatos?.nombre);
      expect(guardadas.sort()).toEqual([...nombres].sort());
      await testInfo.attach('tras reintentar: tres guardados', { body: await auditado.screenshot(), contentType: 'image/png' });
      await registro.botonCerrarCargue.click();
      for (const nombre of nombres) await expect(registro.evidencia(nombre)).toBeVisible();
    });
  },
);
