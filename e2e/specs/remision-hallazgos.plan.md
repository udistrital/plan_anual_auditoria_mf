# Plan de pruebas — Remisión de hallazgos entre dependencias (#987)

## Contexto

Un hallazgo del plan de mejoramiento se remite a otra dependencia (`POST hallazgo-remision` del MID). Desde ahí:

- la **dependencia destino** (Jefe o Asistente de dependencia) ve solo los hallazgos que le remitieron, formula sus acciones y
  marca la formulación como terminada, o la reabre (`PUT hallazgo-remision/formulacion/:hallazgo_id`). Al marcarla sale el
  correo NOT-019 (`SISIFO_PM_REMITIDO_TERMINADO`) a las dependencias de la auditoría (con re-remisión A → D → E le llega a A; la cadena se cubre en pruebas unitarias del MID y del MF);
- la **dependencia de origen** ve en cada remitido el chip «Remitido a <dependencia> · N acciones · En formulación/Terminado»
  y, en el panel de confirmación y firma (#979), no puede «Confirmar acciones» mientras haya remitidos sin formulación terminada;
- la **bandeja de Formulación** del auditado tiene el acceso rápido «Hallazgos remitidos (N)» (`solo_remitidos=true` en el MID).

Las rutas nuevas del MID no están desplegadas en el ambiente de pruebas: estos escenarios se corren con **todo el stack local**.

## Stack de la corrida

| Pieza | Dónde | Notas |
|---|---|---|
| root | `localhost:4200` | `pnpm start` |
| MF | `localhost:4203` | rama de la issue; `environment.ts` local apuntando al proxy (no se commitea) |
| MID | `localhost:8081` | rama de la issue, Node 24, `PLAN_AUDITORIA_CRUD_SERVICE` = CRUD local |
| CRUD | `localhost:8080` | rama de la issue, Node 24; mismo Mongo que el ambiente de pruebas (VPN) |
| proxy | `localhost:8082` | conserva el prefijo del gateway: `/plan_anual_auditoria_mid/v1` → 8081 y `/plan_anual_auditoria_crud/v1` → 8080, para que los escenarios existentes que esperan esas rutas funcionen en local |

Las semillas escriben por el CRUD del gateway de pruebas; el CRUD local lee la misma base (comprobado leyendo el mismo
registro por las dos vías).

## Cuentas

| Rol | Dependencia | Papel |
|---|---|---|
| `jefe-dependencia` | 121, la de la auditoría semilla | origen |
| `asistente-dependencia` | 165 | destino (cuenta real de otra dependencia) |
| `auditor` | — | auditor asignado al plan sembrado |

`asistente-dependencia` se agrega a `ROLES` en `playwright.config.ts` (cargo `ASISTENTE_DEPENDENCIA_ID`).

## Datos semilla

- Escenario real: `sembrarEscenario` (`correos.ts`) crea en la vigencia 2010 una auditoría y su plan «Sin plan» con 2 hallazgos,
  el marcador `E2E-AAAAMMDD-HHmm` y el auditor de prueba. Al hallazgo 2 se le siembra una acción por el CRUD. Todo se borra al
  final (borrado lógico), incluidas las remisiones, las acciones creadas desde la interfaz y la bitácora `notificacion`.
- Escenarios simulados: el plan de `E2E_AUDITORIA_FORMULACION` (dependencia 121). Se reescriben con `simularGet` las respuestas de
  `plan-mejoramiento/alcance/auditado/...`, `hallazgo-remision/formulacion` y `hallazgo`; ninguna escritura llega al backend.

## Escenarios nuevos

### 1. Flujo real entre dos dependencias — `remision-hallazgos-flujo-real.spec.ts`
Rol: jefe-dependencia + asistente-dependencia + auditor (`comoRol`) · `@plan-mejoramiento @jefe-dependencia @escritura @notificaciones`

1. Origen remite el hallazgo 1 a la dependencia 165 desde «Registrar plan» → sale NOT-004 solo al buzón; el MID lista el remitido
   con `dependencia_responsable_id: [165]` y `formulacion_terminada: false`.
2. Origen: chip «Remitido a … · Pendiente de aceptación» (la remisión nace `pendiente`) y el histórico lo dice; el hallazgo
   remitido no tiene acciones de edición.
3. Origen: el panel de firma avisa el remitido pendiente y deshabilita «Confirmar acciones»; el plan no cambia de estado.
4. Destino: en la bandeja de Formulación, el acceso rápido «Hallazgos remitidos (N)» muestra la auditoría sembrada con
   «1 hallazgo remitido a su dependencia».
5. Destino: en «Registrar plan» ve solo el hallazgo 1 con el chip «Pendiente de aceptación», sin «Formular primera acción» y con
   el menú «Revisar remisión» · «Histórico de Remisiones»; sin avance, fuente, «Asignar ejecutores», «Vista previa», «Guardar
   borrador» ni «Generar documento». En «Revisar remisión» ve la justificación, «Rechazar remisión» está deshabilitado sin motivo,
   y la acepta: queda «Pendiente de formulación» con «Formular primera acción».
6. Destino: «Marcar formulación terminada» sin acciones muestra el aviso y no escribe.
7. Destino: agrega una acción (POST real del MID) y marca la formulación terminada → chip «Formulación terminada», sale NOT-019 solo
   al buzón con `finding_number` y `dependency_name`, y la acción queda sin opciones de edición.
8. Destino: «Reabrir formulación» → vuelve a «En formulación»; el origen queda bloqueado otra vez. Marca de nuevo.
9. Origen: chip «Terminado · 1 acción», sin aviso de remitidos, y confirma sus acciones (`POST plan-mejoramiento/confirmaciones`); el plan
   sigue en formulación porque faltan las demás confirmaciones y la firma (#979). No se genera ni firma el documento: dejaría un PDF
   en Nuxeo que no se puede limpiar. La vista del auditor queda en el escenario simulado `hallazgo-remitido-auditor`.

### 2. Origen con un remitido (simulado) — `hallazgo-remitido-origen.spec.ts`
Rol: jefe-dependencia · `@plan-mejoramiento @jefe-dependencia @lectura @simulado`
- El hallazgo remitido muestra el chip con el nombre de la dependencia, el conteo de acciones y el estado; su menú no ofrece
  agregar ni editar acciones; los demás hallazgos siguen igual.

### 3. Destino (simulado) — `hallazgo-remitido-destino.spec.ts`
Rol: jefe-dependencia como destino (alcance simulado con `es_dependencia_auditoria: false`) · `@plan-mejoramiento @jefe-dependencia @lectura @simulado`
- Solo se listan los hallazgos remitidos a su dependencia; no ve avance, fuente, vista previa, guardar ni enviar; con formulación
  terminada la acción no se edita y el menú ofrece «Reabrir formulación». Las escrituras quedan bloqueadas.

### 4. Bloqueo de la confirmación (simulado) — `hallazgo-remitido-enviar.spec.ts`
Rol: jefe-dependencia · `@plan-mejoramiento @jefe-dependencia @lectura @simulado`
- Con un remitido en formulación, el panel de firma (#979, resumen simulado) muestra el aviso con la dependencia y deshabilita
  «Confirmar acciones»; no escribe. La barra menciona los remitidos pendientes.

### 5. Auditor (simulado) — `hallazgo-remitido-auditor.spec.ts`
Rol: auditor · `@plan-mejoramiento @auditor @lectura @simulado`
- El auditor ve el plan completo, con el chip del remitido; no se consulta el alcance del auditado.

### 6. Re-remisión en cadena y vuelta — `remision-hallazgos-cadena.spec.ts`

Rol: jefe-dependencia (A, auditada) + asistente-dependencia (D) · `@escritura` `@notificaciones`

1. A remite los dos hallazgos a D (NOT-004 por cada uno). D acepta las dos remisiones (sin aceptar no puede remitir).
2. D remite el hallazgo 1 a una tercera dependencia E (la primera del selector que no es A ni D, o `E2E_DEPENDENCIA_TERCERA`): el selector excluye a D y ofrece a A; sale NOT-004.
3. D deja de ver el hallazgo 1 (Registrar plan con un solo hallazgo).
4. A: el histórico muestra los dos saltos (A → D y D → E); chip «Remitido a E · Pendiente de aceptación»; menú solo «Histórico de Remisiones»; «Confirmar acciones» bloqueado nombrando a E.
5. D devuelve el hallazgo 2 a A y deja de tener remitidos en la bandeja.
6. A acepta la vuelta (también es una remisión), formula el hallazgo 2 y marca terminado: el PUT responde `notificar: false` y no sale NOT-019.

### 7. Ida y vuelta del mismo hallazgo — `remision-hallazgos-ida-vuelta.spec.ts`

Rol: jefe-dependencia (A) + asistente-dependencia (D) · `@escritura` `@notificaciones`

1. A → D, D → A y A → D otra vez (el hallazgo no tiene acciones, se puede remitir de nuevo); cada destino acepta antes del salto
   siguiente.
2. El histórico conserva los tres saltos.
3. D formula y marca terminado: un solo NOT-019, cuya bitácora (`destinatarios_to`, antes del buzón de prueba) tiene exactamente los correos de las dependencias de la auditoría y ninguno propio de D.
4. A ve «Terminado» y envía el plan al auditor.

### 8. Rechazo de la remisión — `remision-hallazgos-rechazo.spec.ts`

Rol: jefe-dependencia (A) + asistente-dependencia (D) · `@escritura` `@notificaciones`

1. A remite el hallazgo 1 a D (NOT-004).
2. D abre «Revisar remisión»: «Rechazar remisión» está deshabilitado vacío o con solo espacios; con el motivo lo rechaza.
3. El hallazgo vuelve a A (`dependencia_responsable_id: []`), la remisión queda `rechazada` con el motivo y quién respondió, y ya no
   es un remitido del plan.
4. Sale NOT-005 (`SISIFO_PM_REMISION_RECHAZADA`) solo al buzón, con `target_dependency_name` = D y `rejection_reason` = el motivo; la
   bitácora tiene exactamente los correos de la auditada.
5. D ya no tiene el remitido en la bandeja; A lo ve sin chip, puede formularlo o remitirlo, y el histórico muestra «Rechazada por»
   con el motivo.

No se automatiza el rechazo en cadena (E rechaza un A → D → E y vuelve a D): no hay cuenta de prueba de una tercera dependencia;
lo cubren las pruebas del MID.

## Escenarios existentes que se ajustan

Los que marque el análisis de impacto (`impacto-e2e`) por los cambios de `registrar-plan`, `tabla-hallazgos` y los modales de
remisión e historial: `registrar-remitir-hallazgo.spec.ts`, `registrar-historico-remisiones.spec.ts`,
`notificacion-hallazgo-remitido-real.spec.ts` y `pages/dialogos-plan.page.ts`.

## Comandos (desde `e2e/`)

```bash
# lectura y simulados del módulo (dos veces seguidas en verde)
E2E_SECRETARIO_USER= E2E_ADMIN_USER= npx playwright test --grep @plan-mejoramiento
# el flujo real (escribe en la vigencia 2010; de a uno)
E2E_SECRETARIO_USER= E2E_ADMIN_USER= npx playwright test tests/plan-mejoramiento/remision-hallazgos-flujo-real.spec.ts --grep @escritura --workers=1
# re-remisión (escriben en la vigencia 2010; de a uno)
E2E_SECRETARIO_USER= E2E_SECRETARIO_PASS= npx playwright test tests/plan-mejoramiento/remision-hallazgos-cadena.spec.ts --grep @escritura --project=jefe-dependencia --retries=1
E2E_SECRETARIO_USER= E2E_SECRETARIO_PASS= npx playwright test tests/plan-mejoramiento/remision-hallazgos-ida-vuelta.spec.ts --grep @escritura --project=jefe-dependencia --retries=1
```

Tras el escenario real se verifica por API que no quedó nada activo con el marcador.

## Fuera de alcance

- La reapertura automática por rechazo del auditor: cubierta por las pruebas unitarias del MID.
