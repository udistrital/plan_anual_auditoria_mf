// spec: e2e/specs/registro-avances-fase-4.plan.md
import { expect, test } from '../../core/fixtures';
import { resolverAlertas } from '../../pages/alertas';
import { RegistroAvancesPage } from '../../pages/registro-avances.page';
import { sembrarEscenario } from './correos';
import { sembrarAcciones } from './semilla-ciclo';

/**
 * Fase 4, cargue de evidencias (#924): el auditor bloquea y habilita el cargue y el cambio queda GUARDADO en
 * `accion-mejora.en_revision`; el auditado lo ve reflejado (puede o no añadir documentos). Los correos de aviso salen
 * solo a los buzones de prueba. La acción se siembra por el CRUD y se borra con el plan.
 */
test(
  'el auditor bloquea y habilita el cargue: queda guardado y el auditado puede o no añadir documentos',
  { tag: ['@plan-mejoramiento', '@jefe-oci', '@escritura'] },
  async ({ page, request, comoRol, limpieza }, testInfo) => {
    test.setTimeout(10 * 60_000);
    const { plan, api, asignadoPor, paginaAuditor } = await sembrarEscenario({ page, request, comoRol, limpieza });
    const [accion] = await sembrarAcciones(api, plan, asignadoPor);
    const enRevision = async () => (await api.listar(`accion-mejora?query=_id:${accion._id}&limit=1`))[0]?.en_revision as boolean;

    const auditor = new RegistroAvancesPage(paginaAuditor);
    await auditor.abrir(accion._id, 'revisar');
    await auditor.esperarCarga();
    // En la semilla el cargue parte habilitado; se comprueba para no suponerlo.
    const inicial = await enRevision();
    const alternar = async (esperado: boolean) => {
      await auditor.botonCargue.click();
      await resolverAlertas(paginaAuditor);
      await expect.poll(enRevision, { timeout: 60_000, message: `en_revision debe quedar en ${esperado}` }).toBe(esperado);
    };

    const auditado = await comoRol('jefe-dependencia');
    const registroAuditado = new RegistroAvancesPage(auditado);
    const puedeAnadir = async () => {
      await registroAuditado.abrir(accion._id, 'registrar-avances');
      await registroAuditado.esperarCarga();
      const boton = registroAuditado.botonAnadirDocumento;
      return (await boton.isVisible()) && (await boton.isEnabled());
    };

    await test.step(`el auditado ${inicial ? 'puede' : 'no puede'} añadir documentos con el estado inicial`, async () => {
      expect(await puedeAnadir()).toBe(inicial);
    });

    await test.step(`el auditor ${inicial ? 'bloquea' : 'habilita'} el cargue: queda guardado y el auditado lo ve`, async () => {
      await alternar(!inicial);
      await testInfo.attach('cargue alternado', { body: await paginaAuditor.screenshot(), contentType: 'image/png' });
      expect(await puedeAnadir()).toBe(!inicial);
      await testInfo.attach('vista del auditado', { body: await auditado.screenshot(), contentType: 'image/png' });
    });

    await test.step('el auditor lo devuelve al estado inicial: queda guardado y el auditado lo ve', async () => {
      await alternar(inicial);
      expect(await puedeAnadir()).toBe(inicial);
    });
  },
);
