// spec: e2e/specs/registro-avances-fase-4.plan.md
import { test, expect } from '../../core/fixtures';
import { abrirAccion } from './datos';

test(
  'el auditado solo puede añadir documentos mientras el cargue de la acción está habilitado',
  { tag: ['@plan-mejoramiento', '@jefe-dependencia', '@lectura', '@simulado'] },
  async ({ page, escriturasBloqueadas, simularGet }, testInfo) => {
    // El cargue (en_revision) se simula en la respuesta de la acción: nada se escribe en el backend
    let cargueHabilitado = false;
    await simularGet(/\/accion-mejora\?query=_id:/, (data) =>
      Array.isArray(data) ? data.map((accion) => ({ ...accion, en_revision: cargueHabilitado })) : data,
    );

    const registro = await test.step('entra a una acción del auditado con el cargue bloqueado (simulado)', () => abrirAccion(page, 'registrar-avances'));

    await test.step('«Añadir documento» está deshabilitado y el cargue figura como bloqueado', async () => {
      await expect(registro.tituloEvidencias).toHaveText('Evidencias de avance');
      await expect(registro.botonAnadirDocumento).toBeDisabled();
      await expect(registro.botonCargue).toHaveCount(0); // bloquear o habilitar es solo del auditor del plan
      await testInfo.attach('cargue bloqueado: sin añadir documentos', { body: await page.screenshot(), contentType: 'image/png' });
    });

    await test.step('con el cargue habilitado (simulado) «Añadir documento» se activa', async () => {
      cargueHabilitado = true;
      await page.reload();
      await registro.esperarCarga();
      await expect(registro.botonAnadirDocumento).toBeEnabled();
      await testInfo.attach('cargue habilitado: puede añadir documentos', { body: await page.screenshot(), contentType: 'image/png' });
    });

    expect(escriturasBloqueadas).toEqual([]);
  },
);
