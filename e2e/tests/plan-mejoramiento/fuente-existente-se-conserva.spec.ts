// spec: e2e/specs/mejoras-plan-mejoramiento-959.plan.md
import { test, expect } from '../../core/fixtures';
import { FormularPlanPage } from '../../pages/formular-plan.page';
import { AUDITORIA_FORMULACION, GET_FUENTES, GET_PLAN, planConFuente } from './formulacion';

type Fuente = { Id: number; Nombre: string };

test(
  'un plan con fuente guardada la conserva y no se sobrescribe',
  { tag: ['@plan-mejoramiento', '@jefe-dependencia', '@lectura', '@simulado'] },
  async ({ page, escriturasBloqueadas }, testInfo) => {
    // Los Ids del catálogo cambian entre ambientes: la fuente «guardada» se toma del propio catálogo (la primera
    // que no es «Auditoría Interna»). El GET del plan espera a que llegue el catálogo para poder simularla.
    let publicarCatalogo!: (catalogo: Fuente[]) => void;
    const catalogoLeido = new Promise<Fuente[]>((resolver) => (publicarCatalogo = resolver));
    await page.route(GET_FUENTES, async (route) => {
      if (route.request().method() !== 'GET') return route.fallback();
      const respuesta = await route.fetch();
      const cuerpo = await respuesta.json().catch(() => null);
      publicarCatalogo(cuerpo?.Data ?? []);
      await route.fulfill({ response: respuesta });
    });
    await page.route(GET_PLAN, async (route) => {
      if (route.request().method() !== 'GET') return route.fallback();
      const respuesta = await route.fetch();
      const cuerpo = await respuesta.json().catch(() => null);
      const otra = (await catalogoLeido).find((f) => !/auditor[ií]a interna/i.test(f.Nombre));
      if (!cuerpo || !otra) return route.fulfill({ response: respuesta });
      await route.fulfill({ response: respuesta, json: { ...cuerpo, Data: planConFuente(otra.Id)(cuerpo.Data) } });
    });

    const plan = new FormularPlanPage(page);
    await test.step('abre Registrar plan de un plan en Creando con otra fuente (simulado)', () => plan.abrir(AUDITORIA_FORMULACION));
    const catalogo = await catalogoLeido;
    const otra = catalogo.find((f) => !/auditor[ií]a interna/i.test(f.Nombre));
    expect(otra, 'el catálogo de fuentes debe tener una fuente distinta de «Auditoría Interna»').toBeTruthy();

    await test.step('el select conserva la fuente guardada y no cambia a «Auditoría Interna»', async () => {
      await expect(plan.selectFuente).toContainText(otra!.Nombre);
      await expect(plan.selectFuente).not.toContainText('Auditoría Interna');
      await testInfo.attach('fuente conservada', { body: await page.screenshot(), contentType: 'image/png' });
    });

    // No hay PUT: la aplicación no escribe nada al cargar un plan que ya tiene fuente
    expect(escriturasBloqueadas).toEqual([]);
  },
);
