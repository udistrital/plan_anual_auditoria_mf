// spec: e2e/specs/registro-avances-fase-4.plan.md
import { test, expect } from '../../core/fixtures';
import { abrirAccion } from './datos';

/** [porcentaje, criterio sugerido]: 0–20 Crítico, 21–79 En progreso, 80–100 Satisfactorio (fronteras incluidas). */
const FRONTERAS: [number, string][] = [
  [0, 'Crítico'],
  [20, 'Crítico'],
  [21, 'En progreso'],
  [79, 'En progreso'],
  [80, 'Satisfactorio'],
  [100, 'Satisfactorio'],
];

test(
  'el criterio de evaluación se sugiere según el porcentaje, incluidas las fronteras 20/21 y 79/80',
  { tag: ['@plan-mejoramiento', '@auditor', '@lectura'] },
  async ({ page, escriturasBloqueadas }, testInfo) => {
    const registro = await test.step('entra a una acción como auditor del plan y abre el formulario de calificación', async () => {
      const r = await abrirAccion(page, 'revisar');
      await r.iniciarCalificacion();
      return r;
    });
    const formulario = registro.formulario;

    for (const [porcentaje, criterio] of FRONTERAS) {
      await test.step(`${porcentaje} % sugiere «${criterio}»`, async () => {
        await formulario.escribirPorcentaje(porcentaje);
        await expect(formulario.criterioSeleccionado).toHaveText(criterio);
        // con el criterio sugerido no hay aviso de diferencia
        await expect(formulario.avisoCoherencia).toHaveCount(0);
      });
    }

    await test.step('un porcentaje por encima de 100 se acota a 100', async () => {
      await formulario.escribirPorcentaje(1000);
      await formulario.porcentaje.blur();
      await expect(formulario.porcentaje).toHaveValue('100');
      await expect(formulario.criterioSeleccionado).toHaveText('Satisfactorio');
      await testInfo.attach('porcentaje acotado a 100', { body: await page.screenshot(), contentType: 'image/png' });
    });

    expect(escriturasBloqueadas).toEqual([]);
  },
);
