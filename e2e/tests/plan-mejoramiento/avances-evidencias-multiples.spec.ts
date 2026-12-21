// spec: e2e/specs/registro-avances-fase-4.plan.md
import { expect, test } from '../../core/fixtures';
import { RegistroAvancesPage } from '../../pages/registro-avances.page';
import { archivoPesado, archivosDePrueba } from './evidencias';
import { sembrarEscenario } from './correos';
import { sembrarAcciones } from './semilla-ciclo';

/**
 * #980: el auditado carga varios archivos de distintos formatos a la vez. Se validan al elegirlos (formato y tamaño), se
 * suben de a uno con un modal de progreso y cada uno queda guardado y referenciado en la acción. OJO: los archivos
 * quedan en el gestor documental de pruebas y no se pueden borrar desde aquí; solo se desactivan sus referencias.
 */
test(
  'el auditado carga varios archivos: se validan al elegirlos, se suben de a uno y quedan guardados',
  { tag: ['@plan-mejoramiento', '@jefe-oci', '@escritura'] },
  async ({ page, request, comoRol, limpieza }, testInfo) => {
    test.setTimeout(10 * 60_000);
    const { plan, api, asignadoPor, paginaAuditor } = await sembrarEscenario({ page, request, comoRol, limpieza });
    const [accion] = await sembrarAcciones(api, plan, asignadoPor);
    limpieza.registrar(`desactivar las evidencias de la acción ${accion._id}`, async () => {
      for (const d of await api.listar(`documento?query=referencia_id:${accion._id},activo:true&limit=0`)) await api.borrar('documento', d._id);
    });
    const evidencias = () => api.listar(`documento?query=referencia_id:${accion._id},activo:true&limit=0`);

    const archivos = archivosDePrueba(testInfo.outputPath('archivos'), plan.marcador);
    const pesado = archivoPesado(testInfo.outputPath('archivos', `${plan.marcador}-pesado.pdf`), 11);

    const auditado = await comoRol('jefe-dependencia');
    const registro = new RegistroAvancesPage(auditado);
    await test.step('antes de cargar no hay evidencias y el auditado puede añadir documentos', async () => {
      await registro.abrir(accion._id, 'registrar-avances');
      await registro.esperarCarga();
      expect(await evidencias()).toHaveLength(0);
      await expect(registro.botonAnadirDocumento).toBeEnabled();
    });

    await test.step('un formato no permitido y un archivo de más de 10 MB se rechazan al elegirlos, con su motivo', async () => {
      await registro.elegirArchivos([archivos.txt, archivos.exe, pesado]);
      await expect(registro.erroresSeleccion).toContainText('-nota.txt');
      await expect(registro.erroresSeleccion).toContainText('-programa.exe');
      await expect(registro.erroresSeleccion).toContainText('-pesado.pdf');
      await expect(registro.botonSubir).toBeDisabled();
      await testInfo.attach('archivos rechazados con su motivo', { body: await auditado.screenshot(), contentType: 'image/png' });
      await auditado.getByRole('button', { name: 'No, cerrar' }).click();
      await expect(auditado.locator('mat-dialog-container')).toBeHidden();
      expect(await evidencias()).toHaveLength(0);
    });

    const nombres = [archivos.pdf, archivos.xlsx, archivos.png, archivos.zip, archivos.docx].map((r) => r.split('/').pop()!);
    await test.step('elige cinco formatos permitidos: quedan en la lista y se pueden quitar', async () => {
      await registro.elegirArchivos([archivos.pdf, archivos.xlsx, archivos.png, archivos.zip, archivos.docx, archivos.txt]);
      await expect(registro.listaSeleccion.locator('li')).toHaveCount(5);
      await expect(registro.erroresSeleccion).toContainText('-nota.txt');
      await auditado.getByRole('button', { name: `Quitar ${nombres[4]}` }).click();
      await expect(registro.listaSeleccion.locator('li')).toHaveCount(4);
      await registro.inputArchivos.setInputFiles([archivos.docx]); // lo vuelve a sumar
      await expect(registro.listaSeleccion.locator('li')).toHaveCount(5);
      await testInfo.attach('archivos elegidos antes de subir', { body: await auditado.screenshot(), contentType: 'image/png' });
    });

    await test.step('confirma: el modal muestra el avance y cada archivo queda guardado en el CRUD', async () => {
      await registro.botonSubir.click();
      await expect(registro.estadoArchivos).toHaveCount(5);
      await expect(registro.resumenCargue).toHaveText('Se guardaron 5 de 5 archivos.', { timeout: 180_000 });
      await testInfo.attach('resumen del cargue', { body: await auditado.screenshot(), contentType: 'image/png' });
      const guardadas = await evidencias();
      expect(guardadas).toHaveLength(5);
      expect(guardadas.every((d: any) => !!d.nuxeo_enlace && d.activo)).toBe(true);
      expect(guardadas.map((d: any) => d.metadatos?.nombre).sort()).toEqual([...nombres].sort());
      await registro.botonCerrarCargue.click();
      await expect(auditado.locator('mat-dialog-container')).toBeHidden();
    });

    await test.step('la lista muestra cada archivo con su ícono; el PDF y la imagen tienen «Ver»; el resto, «Ver» deshabilitado, y todos se descargan', async () => {
      for (const nombre of nombres) await expect(registro.evidencia(nombre)).toBeVisible();
      await expect(auditado.getByText(/5 documentos guardados/)).toBeVisible();
      for (const nombre of [nombres[0], nombres[2]]) await expect(registro.evidencia(nombre).getByRole('button', { name: /Ver/ })).toBeEnabled();
      for (const nombre of [nombres[1], nombres[3], nombres[4]]) {
        await expect(registro.evidencia(nombre).getByTestId('sin-vista-previa').getByRole('button')).toBeDisabled();
      }
      for (const nombre of nombres) await expect(registro.evidencia(nombre).getByRole('button', { name: `Descargar ${nombre}` })).toBeVisible();
      await testInfo.attach('evidencias guardadas', { body: await auditado.screenshot(), contentType: 'image/png' });
    });

    await test.step('el Auditor Experto abre la acción: ve las evidencias y no tiene «Añadir documentos»', async () => {
      const experto = await comoRol('auditor-experto');
      const registroExperto = new RegistroAvancesPage(experto);
      await registroExperto.abrir(accion._id, 'registrar-avances');
      await registroExperto.esperarCarga();
      await expect(registroExperto.evidencia(nombres[0])).toBeVisible();
      await expect(registroExperto.botonAnadirDocumento).toHaveCount(0);
    });

    const auditor = new RegistroAvancesPage(paginaAuditor);
    await test.step('el auditor asignado ve las cinco evidencias de la dependencia', async () => {
      await auditor.abrir(accion._id, 'revisar');
      await auditor.esperarCarga();
      for (const nombre of nombres) await expect(auditor.evidencia(nombre)).toBeVisible();
      await expect(paginaAuditor.getByText(/5 documentos guardados/)).toBeVisible();
    });
  },
);
