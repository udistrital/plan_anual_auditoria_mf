// spec: e2e/specs/registro-avances-fase-4.plan.md
import * as fs from 'node:fs';
import * as path from 'node:path';
import { expect, test } from '../../core/fixtures';
import { resolverAlertas } from '../../pages/alertas';
import { RegistroAvancesPage } from '../../pages/registro-avances.page';
import { sembrarEscenario } from './correos';
import { sembrarAcciones } from './semilla-ciclo';

/** PDF real de pruebas (el gestor documental valida el contenido: un PDF armado a mano responde «invalid file»). */
const PDF = path.resolve(__dirname, '../../fixtures/acta-e2e.pdf');

/**
 * Fase 4, evidencias (#924): el auditado sube un PDF a la acción (gestor documental + referencia `documento`), el auditor
 * lo ve y lo elimina (borrado lógico de la referencia). OJO: el archivo queda en Nuxeo y no se puede borrar desde aquí;
 * solo se desactiva su referencia. Es `fixtures/acta-e2e.pdf` (≈17 KB) con el marcador E2E en el nombre.
 */
test(
  'el auditado sube una evidencia PDF: queda guardada, el auditor la ve y la elimina',
  { tag: ['@plan-mejoramiento', '@jefe-oci', '@escritura'] },
  async ({ page, request, comoRol, limpieza }, testInfo) => {
    test.setTimeout(10 * 60_000);
    const { plan, api, asignadoPor, paginaAuditor } = await sembrarEscenario({ page, request, comoRol, limpieza });
    const [accion] = await sembrarAcciones(api, plan, asignadoPor);
    limpieza.registrar(`desactivar las evidencias de la acción ${accion._id}`, async () => {
      for (const d of await api.listar(`documento?query=referencia_id:${accion._id},activo:true&limit=0`)) await api.borrar('documento', d._id);
    });
    const evidencias = () => api.listar(`documento?query=referencia_id:${accion._id},activo:true&limit=0`);

    const nombre = `${plan.marcador}-evidencia.pdf`;
    const ruta = testInfo.outputPath(nombre);
    fs.copyFileSync(PDF, ruta);

    const auditado = await comoRol('jefe-dependencia');
    const registroAuditado = new RegistroAvancesPage(auditado);
    await test.step('antes de subir no hay evidencias guardadas', async () => {
      await registroAuditado.abrir(accion._id, 'registrar-avances');
      await registroAuditado.esperarCarga();
      expect(await evidencias()).toHaveLength(0);
      await expect(registroAuditado.botonAnadirDocumento).toBeEnabled();
    });

    await test.step('un archivo que no es PDF se rechaza: avisa, no queda seleccionado y no se guarda nada', async () => {
      const txt = testInfo.outputPath(`${plan.marcador}-nota.txt`);
      fs.writeFileSync(txt, 'no es un PDF');
      let aviso = '';
      auditado.once('dialog', async (d) => {
        aviso = d.message();
        await d.accept();
      });
      await registroAuditado.botonAnadirDocumento.click();
      await auditado.locator('mat-dialog-container input[type=file]').setInputFiles(txt);
      await expect.poll(() => aviso, { message: 'la aplicación debe avisar que el archivo no es válido' }).toContain('archivo válido');
      await expect(auditado.getByRole('button', { name: 'Sí, subir' })).toBeDisabled();
      await auditado.getByRole('button', { name: 'No, cerrar' }).click();
      await expect(auditado.locator('mat-dialog-container')).toBeHidden();
      expect(await evidencias()).toHaveLength(0);
    });

    await test.step('el auditado añade el PDF y lo guarda: queda la referencia activa en el CRUD', async () => {
      await registroAuditado.botonAnadirDocumento.click();
      await auditado.locator('mat-dialog-container input[type=file]').setInputFiles(ruta);
      await auditado.getByRole('button', { name: 'Sí, subir' }).click();
      await expect(auditado.getByText(nombre)).toBeVisible();
      await auditado.getByRole('button', { name: 'Guardar', exact: true }).click();
      await resolverAlertas(auditado);
      await expect.poll(async () => (await evidencias()).length, { timeout: 120_000, message: 'la evidencia debe quedar guardada' }).toBe(1);
      const [doc] = await evidencias();
      expect(doc.nuxeo_enlace, 'debe tener enlace al gestor documental').toBeTruthy();
      expect(doc.activo).toBe(true);
      await testInfo.attach('evidencia guardada (auditado)', { body: await auditado.screenshot(), contentType: 'image/png' });
    });

    const auditor = new RegistroAvancesPage(paginaAuditor);
    await test.step('el auditor abre la acción y ve la evidencia', async () => {
      await auditor.abrir(accion._id, 'revisar');
      await auditor.esperarCarga();
      await expect(paginaAuditor.getByText(nombre)).toBeVisible();
      await expect(paginaAuditor.getByText(/1 documento guardado/)).toBeVisible();
      await testInfo.attach('evidencia vista por el auditor', { body: await paginaAuditor.screenshot(), contentType: 'image/png' });
    });

    await test.step('el auditor elimina la evidencia: la referencia queda inactiva y desaparece de la lista', async () => {
      await paginaAuditor.getByRole('button', { name: `Eliminar ${nombre}` }).click();
      await resolverAlertas(paginaAuditor);
      await expect.poll(async () => (await evidencias()).length, { timeout: 60_000 }).toBe(0);
      await expect(paginaAuditor.getByText(nombre)).toBeHidden();
    });
  },
);
