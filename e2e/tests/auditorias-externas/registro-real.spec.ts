// spec: e2e/specs/auditorias-externas.plan.md
import path from 'node:path';
import { test, expect } from '../../core/fixtures';
import { AuditoriasExternasPage } from '../../pages/auditorias-externas.page';
import { resolverAlertas } from '../../pages/alertas';
import { ApiCrud, borrarLoDelPlan } from '../plan-mejoramiento/semilla-ciclo';
import { interceptarCorreos, marcadorE2E, tokenDe } from '../programacion/limpieza';
import { VIGENCIA_E2E } from '../programacion/datos';

const PDF = path.resolve(__dirname, '../../fixtures/acta-e2e.pdf');
const DEPENDENCIA = process.env['E2E_DEPENDENCIA_AUDITADO'] || 'ADMINISTRACION AMBIENTAL';

/** Borrado lógico de todo lo que el registro de una auditoría externa deja en el CRUD (ubicada por el código de entidad con marcador). */
async function borrarAuditoriaExterna(api: ApiCrud, codigo: string): Promise<string> {
  let n = 0;
  for (const a of await api.listar(`auditoria-externa?query=codigo_entidad:${codigo},activo:true&limit=0`)) {
    for (const plan of await api.listar(`plan-mejoramiento?query=auditoria_externa_id:${a._id},activo:true&limit=0`)) {
      n += await borrarLoDelPlan(api, plan._id);
      await api.borrar('plan-mejoramiento', plan._id);
      n++;
    }
    for (const [coleccion, campo] of [['auditoria-externa-hallazgo', 'auditoria_externa_id'], ['auditoria-externa-estado', 'auditoria_externa_id'], ['documento', 'referencia_id']]) {
      for (const r of await api.listar(`${coleccion}?query=${campo}:${a._id},activo:true&limit=0`)) { await api.borrar(coleccion, r._id); n++; }
    }
    await api.borrar('auditoria-externa', a._id);
    n++;
  }
  return `${n} registros`;
}

test(
  'auditoría externa: registro real con informe PDF y un hallazgo crea la auditoría y su plan de mejoramiento',
  { tag: ['@auditorias-externas', '@auditor-experto', '@escritura'] },
  async ({ page, context, request, limpieza }, testInfo) => {
    test.setTimeout(10 * 60_000);
    await interceptarCorreos(context, testInfo);
    const marca = marcadorE2E();
    const codigo = marca; // único por corrida: el MID rechaza duplicados por ente y fecha
    const api = new ApiCrud(request, () => tokenDe(page));
    limpieza.registrar(`borrar la auditoría externa ${codigo} y lo suyo`, () => borrarAuditoriaExterna(api, codigo));
    const registro = new AuditoriasExternasPage(page);

    await test.step('el auditor experto llena la información general, adjunta el PDF y agrega un hallazgo', async () => {
      await registro.abrirRegistro();
      await registro.llenarInformacionGeneral({ codigo, entidad: `${marca} Ente de control`, nombre: `${marca} auditoría externa`, fecha: '10/03/2010', vigencia: VIGENCIA_E2E });
      await registro.adjuntarInforme(PDF);
      await expect(registro.seccionInforme).toContainText('acta-e2e.pdf');
      await registro.agregarHallazgo({ vigencia: VIGENCIA_E2E, codigo: `${marca}-PAD`, numeral: '1', descripcion: `${marca} hallazgo de la auditoría externa`, dependencia: DEPENDENCIA });
      await expect(registro.seccionHallazgos).toContainText(`${marca} hallazgo`);
    });

    await test.step('Continuar sube el informe al gestor y registra: queda la auditoría con su plan de mejoramiento', async () => {
      await registro.pulsarContinuar();
      await resolverAlertas(page, { hasta: /quedó registrada/i, timeout: 240_000 });
      const auditorias = await api.listar(`auditoria-externa?query=codigo_entidad:${codigo},activo:true&limit=0`);
      expect(auditorias).toHaveLength(1);
      const id = auditorias[0]._id;
      expect(await api.listar(`auditoria-externa-hallazgo?query=auditoria_externa_id:${id},activo:true&limit=0`)).toHaveLength(1);
      expect(await api.listar(`plan-mejoramiento?query=auditoria_externa_id:${id},activo:true&limit=0`)).toHaveLength(1);
      expect(await api.listar(`documento?query=referencia_id:${id},activo:true&limit=0`)).toHaveLength(1);
    });
  },
);
