// spec: e2e/specs/registro-avances-fase-4.plan.md
import * as fs from 'node:fs';
import { expect, test } from '../../core/fixtures';
import { RegistroAvancesPage } from '../../pages/registro-avances.page';
import { archivoPesado } from './evidencias';
import { sembrarEscenario } from './correos';
import { sembrarAcciones } from './semilla-ciclo';

/** Límite del gateway: pasados ~30 s responde 500. Cada petición debe quedar bien por debajo. */
const LIMITE_PETICION_MS = 25_000;
const ARCHIVOS = 10;
/** Un poco menos de 10 MB: el límite del selector es de 10 MB por archivo. */
const MEGAS = 9.9;

/**
 * #980, carga pesada: 10 archivos de ~10 MB en una sola carga (el máximo permitido). Como se suben de a uno, cada petición
 * debe terminar mucho antes del límite del gateway (subirlos juntos fallaba con 500). Se mide cada petición y se
 * comprueba que, si el usuario recarga a mitad, lo ya subido sigue en la lista. OJO: ~100 MB quedan en el gestor
 * documental de pruebas y no se pueden borrar desde aquí; solo se desactivan sus referencias.
 */
test(
  'carga de 10 archivos de 10 MB: cada petición termina a tiempo y lo ya subido sobrevive a una recarga',
  { tag: ['@plan-mejoramiento', '@jefe-oci', '@escritura', '@carga-pesada'] },
  async ({ page, request, comoRol, limpieza }, testInfo) => {
    test.setTimeout(20 * 60_000);
    const { plan, api, asignadoPor } = await sembrarEscenario({ page, request, comoRol, limpieza });
    const [accion] = await sembrarAcciones(api, plan, asignadoPor);
    limpieza.registrar(`desactivar las evidencias de la acción ${accion._id}`, async () => {
      for (const d of await api.listar(`documento?query=referencia_id:${accion._id},activo:true&limit=0`)) await api.borrar('documento', d._id);
    });
    const evidencias = () => api.listar(`documento?query=referencia_id:${accion._id},activo:true&limit=0`);

    const carpeta = testInfo.outputPath('pesados');
    fs.mkdirSync(carpeta, { recursive: true });
    const rutas = Array.from({ length: ARCHIVOS }, (_, i) => archivoPesado(`${carpeta}/${plan.marcador}-carga-${String(i + 1).padStart(2, '0')}.pdf`, MEGAS));

    const auditado = await comoRol('jefe-dependencia');
    const registro = new RegistroAvancesPage(auditado);
    const tiempos: { nombre: string; ms: number; estado: number }[] = [];
    const inicios = new Map<unknown, number>();
    auditado.on('request', (r) => {
      if (r.method() === 'POST' && r.url().includes('document/uploadAnyFormat')) inicios.set(r, Date.now());
    });
    auditado.on('requestfinished', async (r) => {
      const inicio = inicios.get(r);
      if (inicio === undefined) return;
      const respuesta = await r.response();
      tiempos.push({ nombre: `petición ${tiempos.length + 1}`, ms: Date.now() - inicio, estado: respuesta?.status() ?? 0 });
    });
    auditado.on('requestfailed', (r) => {
      const inicio = inicios.get(r);
      if (inicio !== undefined) tiempos.push({ nombre: `petición ${tiempos.length + 1}`, ms: Date.now() - inicio, estado: 0 });
    });

    await test.step('el auditado elige 10 archivos de ~10 MB y los confirma', async () => {
      await registro.abrir(accion._id, 'registrar-avances');
      await registro.esperarCarga();
      await registro.elegirArchivos(rutas);
      await expect(registro.listaSeleccion.locator('li')).toHaveCount(ARCHIVOS);
      await expect(registro.erroresSeleccion).toHaveCount(0);
      await registro.botonSubir.click();
      await expect(registro.estadoArchivos).toHaveCount(ARCHIVOS);
    });

    await test.step('lo ya guardado queda en la lista aunque se recargue a mitad de la carga', async () => {
      auditado.on('dialog', (d) => void d.accept()); // aviso del navegador antes de recargar
      await expect.poll(async () => (await evidencias()).length, { timeout: 5 * 60_000, intervals: [1000] }).toBeGreaterThanOrEqual(3);
      await testInfo.attach('cargando (3 o más guardados)', { body: await auditado.screenshot(), contentType: 'image/png' });
      await auditado.reload();
      await registro.esperarCarga();
      const guardadas = (await evidencias()).length;
      expect(guardadas).toBeGreaterThanOrEqual(3);
      await expect(auditado.locator('li.evidencia')).toHaveCount(guardadas);
      const nombres = (await evidencias()).map((d: any) => d.metadatos?.nombre);
      expect(new Set(nombres).size, 'sin documentos duplicados').toBe(nombres.length);
      await testInfo.attach('tras recargar: lo ya subido aparece', { body: await auditado.screenshot(), contentType: 'image/png' });
    });

    await test.step('tiempos: cada petición de subida quedó por debajo del límite del gateway', async () => {
      await auditado.waitForTimeout(500);
      const resumen = tiempos.map((t) => `${t.nombre}: ${(t.ms / 1000).toFixed(1)} s (HTTP ${t.estado})`).join('\n');
      await testInfo.attach('tiempos por petición', { body: resumen, contentType: 'text/plain' });
      const exitosas = tiempos.filter((t) => t.estado === 200);
      expect(exitosas.length).toBeGreaterThanOrEqual(3);
      for (const t of exitosas) expect(t.ms, `${t.nombre} debe terminar antes de ${LIMITE_PETICION_MS / 1000} s`).toBeLessThan(LIMITE_PETICION_MS);
    });
  },
);
