// spec: e2e/specs/remision-hallazgos.plan.md
import { expect, test } from '../../core/fixtures';
import { environment } from '../../../src/environments/environment';
import { resolverAlertas } from '../../pages/alertas';
import { FormulacionPlanesPage } from '../../pages/formulacion-planes.page';
import { FormularPlanPage } from '../../pages/formular-plan.page';
import { VerPlanPage } from '../../pages/ver-plan.page';
import { esperarCorreo, sembrarEscenario, vigilarCorreos } from './correos';
import { ESTADO_REVISION } from './revision';
import {
  PLANTILLA_REMITIDO,
  PLANTILLA_REMITIDO_TERMINADO,
  abrirRevisionRemision,
  dependenciaDeCuenta,
  responderRemision,
  limpiarRemisiones,
  nombreDependencia,
  remitidosDelPlan, evidencia } from './remision';
import { sembrarAcciones } from './semilla-ciclo';

/**
 * Remisión de hallazgos entre dos dependencias reales (#987), con todo el stack local (las rutas de #987 no están desplegadas):
 * la dependencia auditada (jefe-dependencia) remite un hallazgo a la dependencia del asistente-dependencia, que formula su
 * acción y marca la formulación como terminada; mientras no lo hace, el origen no puede enviar el plan al auditor.
 * Escribe en la vigencia 2010 y borra todo al final; los correos salen solo a los buzones de prueba.
 */
test(
  'remisión real entre dos dependencias: el destino formula y marca terminado, y el origen recién entonces envía al auditor',
  { tag: ['@plan-mejoramiento', '@jefe-dependencia', '@escritura', '@notificaciones'] },
  async ({ page, request, comoRol, limpieza }, testInfo) => {
    test.setTimeout(20 * 60_000);
    const { plan, api, asignadoPor, paginaAuditor } = await sembrarEscenario({ page, request, comoRol, limpieza });
    limpiarRemisiones(api, plan, limpieza);
    const [h1, h2] = plan.hallazgos;
    // El hallazgo 2 queda formulado por el origen: el plan se puede enviar cuando el remitido esté terminado
    await sembrarAcciones(api, { ...plan, hallazgos: [h2] }, asignadoPor);

    const destino = await comoRol('asistente-dependencia');
    await destino.goto('/');
    const dependenciaDestino = await dependenciaDeCuenta(request, destino, plan.planId, environment.CARGO.ASISTENTE_DEPENDENCIA_ID);
    expect(dependenciaDestino, 'el asistente de prueba debe ser de otra dependencia que la auditada').not.toBe(plan.dependenciaId);
    const nombreDestino = await nombreDependencia(request, page, dependenciaDestino);
    const enviados = vigilarCorreos(page, destino);
    const estadoDelPlan = async () => (await api.listar(`plan-mejoramiento?query=_id:${plan.planId}&limit=1`))[0]?.estado_id;
    const remitidoH1 = async () => (await remitidosDelPlan(request, page, plan.planId)).find((r) => r.hallazgo_id === h1._id);
    const alerta = (pagina: typeof page) => pagina.locator('.swal2-popup');
    const cerrarAlerta = async (pagina: typeof page) => {
      await pagina.locator('.swal2-confirm').click();
      await expect(alerta(pagina)).toBeHidden();
    };

    // ── Origen: remite el hallazgo 1 ─────────────────────────────────────────────────────────────
    const origen = new FormularPlanPage(page);
    const modalRemitir = page.locator('mat-dialog-container').filter({ has: page.locator('app-modal-remitir-hallazgo') });
    await test.step('origen: un hallazgo con acciones no se puede remitir (aviso y «Confirmar remisión» deshabilitado)', async () => {
      await origen.abrir(plan.auditoriaId);
      await origen.elegirOpcionHallazgo(origen.filaHallazgo(h2.titulo), /Remitir Hallazgo/);
      await expect(modalRemitir).toContainText('El hallazgo tiene 1 acción(es) formulada(s)', { timeout: 30_000 });
      await expect(modalRemitir.getByRole('button', { name: /Confirmar remisión/ })).toBeDisabled();
      await modalRemitir.getByRole('button', { name: /Cancelar/ }).click();
      await expect(modalRemitir).toBeHidden();
    });

    await test.step(`origen: remite el hallazgo 1 a «${nombreDestino}» y sale el correo de remisión solo al buzón`, async () => {
      await origen.elegirOpcionHallazgo(origen.filaHallazgo(h1.titulo), /Remitir Hallazgo/);
      await modalRemitir.getByRole('combobox', { name: /Dependencia destino/ }).click();
      await page.getByRole('option', { name: nombreDestino, exact: true }).click();
      await modalRemitir.getByPlaceholder('Observaciones').fill(`${plan.marcador} remisión entre dependencias`);
      await modalRemitir.getByRole('button', { name: /Confirmar remisión/ }).click();
      await resolverAlertas(page);
      await expect(modalRemitir).toBeHidden();
      await esperarCorreo(enviados, PLANTILLA_REMITIDO);
      const r = await remitidoH1();
      expect(r?.dependencia_responsable_id, 'el hallazgo queda a cargo de la dependencia destino').toEqual([dependenciaDestino]);
      expect(r?.formulacion_terminada).toBe(false);
      expect(r?.estado_remision, 'la remisión nace pendiente de aceptación').toBe('pendiente');
    });

    await test.step('origen: el histórico de remisiones dice «Remitido por», la justificación y el traslado a la dependencia destino', async () => {
      await origen.abrir(plan.auditoriaId);
      await origen.elegirOpcionHallazgo(origen.filaHallazgo(h1.titulo), /Histórico de Remisiones/);
      const historico = page.locator('mat-dialog-container').last();
      await expect(historico).toContainText('Remitido por:', { timeout: 60_000 });
      await expect(historico).toContainText(`${plan.marcador} remisión entre dependencias`);
      await expect(historico).toContainText(nombreDestino);
      await expect(historico).toContainText('Pendiente de aceptación');
      await evidencia(page, testInfo, 'origen: histórico de la remisión');
      await historico.getByRole('button', { name: /Regresar/ }).click();
      await expect(page.locator('mat-dialog-container')).toHaveCount(0);
    });

    await test.step('origen: chip «Remitido a … · Pendiente de aceptación» y sin opciones para formular el remitido', async () => {
      const chip = origen.chipRemitido(origen.filaHallazgo(h1.titulo));
      await expect(chip).toContainText(`Remitido a ${nombreDestino}`);
      await expect(chip).toContainText('Pendiente de aceptación');
      expect(await origen.opcionesMenuHallazgo(origen.filaHallazgo(h1.titulo))).not.toContain('Agregar Acción');
      await evidencia(page, testInfo, 'origen: hallazgo remitido pendiente de aceptación');
    });

    await test.step('origen: «Enviar a auditor» se bloquea con el remitido pendiente y el plan no cambia', async () => {
      const antes = await estadoDelPlan();
      await origen.botonEnviar.click();
      await expect(alerta(page)).toContainText('Hallazgos remitidos sin formulación terminada');
      await expect(alerta(page)).toContainText(nombreDestino);
      await evidencia(page, testInfo, 'origen: envío bloqueado por el remitido');
      await cerrarAlerta(page);
      expect(await estadoDelPlan()).toBe(antes);
    });

    // ── Destino: lo encuentra en su bandeja y lo formula ─────────────────────────────────────────
    const bandeja = new FormulacionPlanesPage(destino);
    await test.step('destino: la bandeja muestra «Hallazgos remitidos» y la auditoría con su hallazgo remitido', async () => {
      await bandeja.abrirConVigencia('Registro de Planes de Mejoramiento', '2010');
      await bandeja.chipsAccesoRapido.filter({ hasText: 'Hallazgos remitidos' }).click();
      const fila = bandeja.filas.filter({ hasText: plan.marcador });
      await expect(fila).toBeVisible({ timeout: 60_000 });
      await expect(fila).toContainText('1 hallazgo remitido a su dependencia');
      await evidencia(destino, testInfo, 'destino: bandeja con el remitido');
    });

    const registrarDestino = new FormularPlanPage(destino);
    const filaDestino = registrarDestino.filaHallazgo(h1.titulo);
    await test.step('destino: Registrar plan muestra solo el hallazgo remitido «Pendiente de aceptación», sin formular ni enviar', async () => {
      await registrarDestino.abrir(plan.auditoriaId);
      await expect(registrarDestino.filasHallazgo).toHaveCount(1);
      await expect(filaDestino).toBeVisible();
      // sin aceptar: solo revisa la remisión o consulta el histórico (decisión 22)
      await expect(registrarDestino.chipPendienteAceptacion(filaDestino)).toContainText('Pendiente de aceptación');
      await expect(registrarDestino.botonFormularPrimeraAccion).toHaveCount(0);
      expect(await registrarDestino.opcionesMenuHallazgo(filaDestino)).toEqual(['Revisar remisión', 'Histórico de Remisiones']);
      for (const oculto of [registrarDestino.avance, registrarDestino.selectFuente, registrarDestino.botonAsignarEjecutores,
        registrarDestino.botonVistaPrevia, registrarDestino.botonGuardarBorrador, registrarDestino.botonEnviar]) {
        await expect(oculto).toHaveCount(0);
      }
      await expect(registrarDestino.mensajeBarra).toContainText('Formule las acciones de los hallazgos remitidos a su dependencia');
      await evidencia(destino, testInfo, 'destino: remitido pendiente de aceptación');
    });

    await test.step('destino: «Revisar remisión» muestra quién la envió y la justificación; la acepta y ya puede formular', async () => {
      const modal = await abrirRevisionRemision(destino, filaDestino, registrarDestino.elegirOpcionHallazgo.bind(registrarDestino));
      await expect(modal).toContainText(`${plan.marcador} remisión entre dependencias`);
      await expect(modal.getByRole('button', { name: /Rechazar remisión/ }), 'rechazar exige motivo').toBeDisabled();
      await evidencia(destino, testInfo, 'destino: revisar la remisión');
      await responderRemision(destino, modal, { aceptar: true });
      await expect.poll(async () => (await remitidoH1())?.estado_remision, { timeout: 60_000 }).toBe('aceptada');
      // sin acciones todavía: «Pendiente de formulación» y «Formular primera acción» (el chip del remitido llega con la primera acción)
      await expect(filaDestino).toContainText('Pendiente de formulación', { timeout: 60_000 });
      await expect(registrarDestino.botonFormularPrimeraAccion).toBeVisible();
      await evidencia(destino, testInfo, 'destino: remisión aceptada');
    });

    const putsFormulacion: string[] = [];
    destino.on('request', (r) => { if (r.method() === 'PUT' && r.url().includes('hallazgo-remision/formulacion/')) putsFormulacion.push(r.url()); });
    await test.step('destino: «Marcar formulación terminada» sin acciones avisa y no escribe', async () => {
      await registrarDestino.elegirOpcionHallazgo(filaDestino, /Marcar formulación terminada/);
      await expect(alerta(destino)).toContainText('Sin acciones formuladas');
      await cerrarAlerta(destino);
      expect(putsFormulacion).toEqual([]);
    });

    await test.step('destino: agrega una acción al hallazgo remitido', async () => {
      const modal = await registrarDestino.abrirAgregarAccion(filaDestino);
      await modal.llenarObligatorios(`${plan.marcador} Causa formulada por la dependencia destino.`, `${plan.marcador} Acción de la dependencia destino.`);
      await modal.botonGuardar.click();
      await resolverAlertas(destino);
      await expect(modal.dialogo).toBeHidden();
      await expect.poll(async () => (await remitidoH1())?.acciones, { timeout: 60_000, message: 'la acción del remitido queda guardada' }).toBe(1);
      await expect(registrarDestino.chipRemitido(filaDestino)).toContainText('Remitido · En formulación', { timeout: 60_000 });
      const [accion] = await api.listar(`accion-mejora?query=hallazgo_id:${h1._id},activo:true&limit=0`);
      const lideres = (await api.listar(`responsable-accion?query=accion_mejora_id:${accion._id},activo:true&limit=0`)).filter((r) => r.dependencia_lider);
      expect(lideres.map((r) => r.dependencia_id), 'la líder de la acción es la dependencia destino').toEqual([dependenciaDestino]);
    });

    const marcarTerminada = async () => {
      await registrarDestino.elegirOpcionHallazgo(filaDestino, /Marcar formulación terminada/);
      await resolverAlertas(destino);
      await expect(registrarDestino.chipRemitido(filaDestino)).toContainText('Formulación terminada', { timeout: 60_000 });
      await expect.poll(async () => (await remitidoH1())?.formulacion_terminada, { timeout: 60_000 }).toBe(true);
    };
    await test.step('destino: marca la formulación terminada, sale NOT-019 solo al buzón y la acción ya no se edita', async () => {
      await marcarTerminada();
      const correo = await esperarCorreo(enviados, PLANTILLA_REMITIDO_TERMINADO);
      expect(correo.variables['dependency_name']).toBe(nombreDestino);
      expect(String(correo.variables['finding_number'])).toBeTruthy();
      await registrarDestino.asegurarExpandido(filaDestino);
      // el menú de la acción solo conserva «Ver observaciones»
      expect(await registrarDestino.opcionesMenuAccion(registrarDestino.filasAccion.first())).toEqual(['Ver observaciones']);
      await evidencia(destino, testInfo, 'destino: formulación terminada');
    });

    await test.step('destino: «Reabrir formulación» la deja en formulación y el origen vuelve a quedar bloqueado', async () => {
      await registrarDestino.elegirOpcionHallazgo(filaDestino, /Reabrir formulación/);
      await resolverAlertas(destino);
      await expect(registrarDestino.chipRemitido(filaDestino)).toContainText('Remitido · En formulación', { timeout: 60_000 });
      await expect.poll(async () => (await remitidoH1())?.formulacion_terminada, { timeout: 60_000 }).toBe(false);
      await origen.abrir(plan.auditoriaId);
      await origen.botonEnviar.click();
      await expect(alerta(page)).toContainText('Hallazgos remitidos sin formulación terminada');
      await cerrarAlerta(page);
    });

    await test.step('destino: vuelve a marcar la formulación terminada', marcarTerminada);

    // ── Origen: envía; auditor: lo revisa ────────────────────────────────────────────────────────
    await test.step('origen: el chip dice «Terminado» y «Enviar a auditor» deja el plan en revisión', async () => {
      await origen.abrir(plan.auditoriaId);
      const chip = origen.chipRemitido(origen.filaHallazgo(h1.titulo));
      await expect(chip).toContainText('Terminado');
      await expect(chip).toContainText('1 acción');
      await evidencia(page, testInfo, 'origen: remitido terminado');
      await origen.botonEnviar.click();
      await resolverAlertas(page);
      await expect.poll(estadoDelPlan, { timeout: 60_000 }).toBe(ESTADO_REVISION);
    });

    await test.step('auditor: en Ver plan ve los dos hallazgos y el chip del remitido', async () => {
      const verPlan = new VerPlanPage(paginaAuditor);
      await verPlan.abrir(plan.auditoriaId);
      await expect(verPlan.filasHallazgo).toHaveCount(2);
      await expect(verPlan.filasHallazgo.filter({ hasText: h1.titulo }).locator('.estado-remitido')).toContainText(`Remitido a ${nombreDestino}`);
      await evidencia(paginaAuditor, testInfo, 'auditor: plan con el remitido');
    });
  },
);
