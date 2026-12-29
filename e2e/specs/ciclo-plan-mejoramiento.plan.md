# Ciclo del plan de mejoramiento — Fase 4 (`@escritura`)

Contexto: recorrido real entre auditado, auditor y Jefatura OCI con escrituras en la vigencia dedicada de E2E (2010). Cada corrida crea su propia auditoría con marcador `E2E-AAAAMMDD-HHmm` y la borra de forma lógica al terminar (el aprobar numera las acciones y no se deshace, por eso no se reutiliza una semilla fija). Solo corre con `--grep @escritura` o `E2E_ESCRITURA=1`, y de a uno.

## Datos semilla (`tests/plan-mejoramiento/semilla-ciclo.ts`)
- Auditoría padre + auditoría + auditor asignado + historial hasta «Informe final aprobado» + informe con fecha de aprobación + tema, subtema y dos hallazgos + el plan en «Sin plan» (payload de `crearCascaronPlanMejoramiento`) + auditor del plan.
- La dependencia es la de `E2E_AUDITORIA_FORMULACION` (la que ve el jefe de dependencia de prueba).
- Las dos acciones se siembran por el CRUD: el gateway de pruebas aún no tiene registrados `POST/PUT accion-mejora` del MID (#959 F2, responde 405), por donde las crea y edita la interfaz.

## Escenarios

| Escenario | Rol | Etiquetas | Archivo |
|---|---|---|---|
| La semilla deja un plan «Sin plan» visible para el auditado y el auditor, y se limpia | jefe-oci | `@escritura` | `tests/plan-mejoramiento/ciclo-semilla.spec.ts` |
| Enviar (por la semilla: desde #979 el plan interno llega al auditor con la firma electrónica de las dependencias), dictaminar (conforme / no conforme), devolver, reenviar (por la semilla), cambiar el dictamen y aprobar; el plan queda aprobado y las acciones numeradas | jefe-oci (+ auditado y auditor con `comoRol`) | `@escritura` | `tests/plan-mejoramiento/ciclo-plan-mejoramiento.spec.ts` |

## Verificación posterior a cada corrida
Consulta de solo lectura: 0 auditorías, padres y planes activos con marcador `E2E-` en 2010 (las 5 `SEMILLA-E2E` fijas de Ejecución siguen). Lo que la API no borra queda informado en el adjunto «limpieza» del reporte.

## Pendiente
- Formular y editar la acción desde el modal con escritura real: falta que WSO2 registre `POST/PUT accion-mejora` y `PUT plan-mejoramiento/{id}` del MID (#959 F2). Mientras tanto lo cubren los escenarios simulados `registrar-*`, `formular-accion-*` y `fecha-limite-modal-accion`.
- Registrar avances, habilitar cargue y calificar con escritura real (Gestión de acciones): requiere el plan aprobado de este ciclo; es la ampliación natural del escenario.
