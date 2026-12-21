// spec: e2e/specs/cargue-masivo.plan.md
import { test, expect } from '../../core/fixtures';
import { GestionAccionesPage } from '../../pages/gestion-acciones.page';

const CASOS = [
  { nombre: 'todas bloqueadas: solo «Habilitar cargue masivo»', estado: { total: 23, habilitadas: 0 }, bloquear: false, habilitar: true },
  { nombre: 'todas habilitadas: solo «Bloquear cargue masivo»', estado: { total: 23, habilitadas: 23 }, bloquear: true, habilitar: false },
  { nombre: 'mezcladas: los dos botones', estado: { total: 23, habilitadas: 5 }, bloquear: true, habilitar: true },
  { nombre: 'sin acciones: ninguno', estado: { total: 0, habilitadas: 0 }, bloquear: false, habilitar: false },
];

test(
  'los botones del cargue masivo se muestran según el estado global de las acciones',
  { tag: ['@plan-mejoramiento', '@jefe-oci', '@lectura', '@simulado'] },
  async ({ page, escriturasBloqueadas }, testInfo) => {
    const gestion = new GestionAccionesPage(page);
    let estado = CASOS[0].estado;
    // El MID decide el estado de TODAS las acciones visibles; aquí se simula cada combinación sin escribir nada
    await page.route(/gestion-accion\/cargue-avances/, (route) =>
      route.request().method() === 'GET'
        ? route.fulfill({ json: { Success: true, Status: 200, Message: 'Peticion Exitosa', Data: estado } })
        : route.fallback(),
    );

    for (const caso of CASOS) {
      await test.step(caso.nombre, async () => {
        estado = caso.estado;
        await gestion.abrir();
        await gestion.esperarCarga();
        await gestion.botonLimpiar.scrollIntoViewIfNeeded();
        if (caso.bloquear) await expect(gestion.botonBloquearMasivo).toBeVisible();
        else await expect(gestion.botonBloquearMasivo).toBeHidden();
        if (caso.habilitar) await expect(gestion.botonHabilitarMasivo).toBeVisible();
        else await expect(gestion.botonHabilitarMasivo).toBeHidden();
        await expect(gestion.botonLimpiar).toBeVisible();
        await testInfo.attach(caso.nombre, { body: await page.screenshot(), contentType: 'image/png' });
      });
    }

    expect(escriturasBloqueadas).toEqual([]);
  },
);
