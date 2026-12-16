// spec: e2e/specs/cargue-masivo.plan.md
import { expect, test } from '../../core/fixtures';
import { resolverAlertas } from '../../pages/alertas';
import { GestionAccionesPage } from '../../pages/gestion-acciones.page';
import { VIGENCIA_E2E } from '../programacion/datos';
import { environment } from '../../../src/environments/environment';
import { sembrarEscenario } from './correos';
import { sembrarAcciones } from './semilla-ciclo';

/**
 * #980 T5b: el Auditor Experto bloquea y habilita el cargue de TODAS las acciones que Gestión de Acciones puede
 * mostrar (sin importar plan, vigencia ni filtros) con los botones junto a Limpiar y Aplicar filtros.
 *
 * OJO: el masivo toca acciones AJENAS al escenario. Por eso, antes de sembrar, se respalda `en_revision` de todas las
 * acciones activas y la limpieza devuelve cada una a su valor original (aunque el escenario falle). Lo sembrado se
 * borra igual que en los demás escenarios. Una de las dos acciones sembradas parte bloqueada para comprobar el conteo.
 */
test(
  'el Auditor Experto bloquea y habilita el cargue de todas las acciones: queda guardado y se restituye lo ajeno',
  { tag: ['@plan-mejoramiento', '@auditor-experto', '@escritura'] },
  async ({ page, request, comoRol, limpieza }, testInfo) => {
    test.setTimeout(10 * 60_000);
    const { plan, api, asignadoPor } = await sembrarEscenario({ page, request, comoRol, limpieza });

    // Respaldo del cargue de lo que ya existía (antes de sembrar acciones): se restituye pase lo que pase
    const previas: { _id: string; en_revision: boolean }[] = (await api.listar('accion-mejora?query=activo:true&limit=0&fields=_id,en_revision')).map(
      (a: any) => ({ _id: String(a._id), en_revision: Boolean(a.en_revision) }),
    );
    limpieza.registrar(`devolver el cargue (en_revision) de ${previas.length} acciones a su valor original`, async () => {
      const actuales = new Map<string, boolean>(
        (await api.listar('accion-mejora?query=activo:true&limit=0&fields=_id,en_revision')).map((a: any) => [String(a._id), Boolean(a.en_revision)]),
      );
      for (const previa of previas) {
        if (actuales.has(previa._id) && actuales.get(previa._id) !== previa.en_revision) {
          await api.llamar('PUT', `accion-mejora/${previa._id}`, { en_revision: previa.en_revision });
        }
      }
    });

    const acciones = await sembrarAcciones(api, plan, asignadoPor);
    expect(acciones.length).toBeGreaterThanOrEqual(2);
    // Gestión de acciones solo lista planes aprobados
    await api.llamar('PUT', `plan-mejoramiento/${plan.planId}`, { estado_id: environment.AUDITORIA_ESTADO.PLAN_MEJORAMIENTO.APROBADO_PLAN_MEJORAMIENTO });
    await api.llamar('PUT', `accion-mejora/${acciones[1]._id}`, { en_revision: false });

    const cargue = async () => Promise.all(acciones.map(async (a) => (await api.listar(`accion-mejora?query=_id:${a._id}&limit=1`))[0]?.en_revision as boolean));
    expect(await cargue()).toEqual([true, false]);

    const gestion = new GestionAccionesPage(page);
    await test.step('el Auditor Experto abre Gestión de acciones y ve el plan sembrado y los botones del masivo', async () => {
      await gestion.abrir();
      await gestion.elegirVigencia(VIGENCIA_E2E);
      await expect(gestion.fila(plan.marcador)).toBeVisible({ timeout: 60_000 });
      await expect(gestion.botonBloquearMasivo).toBeVisible();
      await expect(gestion.botonHabilitarMasivo).toBeVisible();
    });

    const cuenta = (texto: string | undefined) => {
      const m = (texto ?? '').match(/(?:bloqueado|habilitado) el cargue de (\d+) de (\d+) acci/);
      return m ? { actualizadas: Number(m[1]), total: Number(m[2]) } : null;
    };

    await test.step('«Bloquear cargue de todas las acciones»: la confirmación aclara el alcance y las sembradas quedan bloqueadas', async () => {
      await gestion.botonBloquearMasivo.click();
      await expect(page.locator('.swal2-popup')).toContainText('Bloquear cargue de todas las acciones');
      await expect(page.locator('.swal2-popup')).toContainText('sin importar los filtros');
      await page.waitForTimeout(600); // fin de la animación de la alerta, solo para la captura
      await testInfo.attach('confirmación de bloquear', { body: await page.screenshot(), contentType: 'image/png' });
      const textos = await resolverAlertas(page);
      await testInfo.attach('mensaje al bloquear', { body: textos.join('\n'), contentType: 'text/plain' });
      const resultado = cuenta(textos.at(-1));
      expect(resultado, `mensaje inesperado: ${textos.at(-1)}`).not.toBeNull();
      expect(resultado!.total).toBeGreaterThanOrEqual(2); // al menos las dos sembradas (más las visibles de otros planes)
      expect(resultado!.actualizadas).toBeGreaterThanOrEqual(1); // la sembrada que estaba habilitada
      await expect.poll(cargue, { timeout: 60_000 }).toEqual([false, false]);
      await expect(gestion.chips.filter({ hasText: /Pendiente de habilitar/ })).toContainText('(2)');
      // todas bloqueadas: ya no tiene sentido «Bloquear», solo «Habilitar»
      await expect(gestion.botonBloquearMasivo).toBeHidden();
      await expect(gestion.botonHabilitarMasivo).toBeVisible();
      await gestion.esperarCarga();
      await testInfo.attach('listado con las 2 acciones pendientes de habilitar', { body: await page.screenshot(), contentType: 'image/png' });
    });

    await test.step('«Habilitar cargue de todas las acciones»: las sembradas quedan habilitadas', async () => {
      await gestion.botonHabilitarMasivo.click();
      await expect(page.locator('.swal2-popup')).toContainText('Habilitar cargue de todas las acciones');
      const textos = await resolverAlertas(page);
      await testInfo.attach('mensaje al habilitar', { body: textos.join('\n'), contentType: 'text/plain' });
      const resultado = cuenta(textos.at(-1));
      expect(resultado, `mensaje inesperado: ${textos.at(-1)}`).not.toBeNull();
      expect(resultado!.actualizadas).toBe(resultado!.total); // venían todas bloqueadas del paso anterior
      await expect.poll(cargue, { timeout: 60_000 }).toEqual([true, true]);
      await expect(gestion.chips.filter({ hasText: /Cargue abierto/ })).toContainText('(2)');
      // todas habilitadas: ya no tiene sentido «Habilitar», solo «Bloquear»
      await expect(gestion.botonHabilitarMasivo).toBeHidden();
      await expect(gestion.botonBloquearMasivo).toBeVisible();
      await gestion.esperarCarga();
      await testInfo.attach('listado con las 2 acciones con cargue abierto', { body: await page.screenshot(), contentType: 'image/png' });
    });

    await test.step('si alguien bloquea una acción a mano (queda mezclado), aparecen los dos botones', async () => {
      await api.llamar('PUT', `accion-mejora/${acciones[1]._id}`, { en_revision: false });
      await gestion.abrir();
      await gestion.elegirVigencia(VIGENCIA_E2E);
      await expect(gestion.fila(plan.marcador)).toBeVisible({ timeout: 60_000 });
      await expect(gestion.botonBloquearMasivo).toBeVisible();
      await expect(gestion.botonHabilitarMasivo).toBeVisible();
      await gestion.esperarCarga();
      await gestion.botonLimpiar.scrollIntoViewIfNeeded();
      await testInfo.attach('estado mezclado: los dos botones', { body: await page.screenshot(), contentType: 'image/png' });
    });
  },
);
