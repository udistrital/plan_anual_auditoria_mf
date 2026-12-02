# Plan de pruebas — Notificaciones del plan de mejoramiento con envío real (#959, Fases 4 y 5)

## Contexto

Las notificaciones del plan de mejoramiento están **inactivas** en el código (`NOTIFICACIONES_HABILITADAS: false`). Estos
escenarios comprueban de punta a punta que cada evento dispara su correo, pero con el envío **encendido solo de forma
temporal en el equipo local** y con todos los correos dirigidos a un buzón de prueba, sin tocar a ningún tercero.

## Condiciones de la corrida (todas obligatorias)

1. `src/environments/environment.ts` (cambio local, **no se commitea**):
   - `NOTIFICACIONES_HABILITADAS: true`
   - `NOTIFICACIONES_DESTINATARIOS_DE_PRUEBA: ['sisifo-pm-pruebas-959@yopmail.com']`: con ella el servicio de notificaciones
     reemplaza Para, CC y CCO de todo envío por esos correos.
   - `PLAN_ANUAL_AUDITORIA_SERVICE` y `PLAN_ANUAL_AUDITORIA_MID` apuntando al gateway de pruebas (VPN).
2. MF en `localhost:4203` y root en `localhost:4200`, servidos después de ese cambio.
3. **Guarda automática:** cada escenario empieza con `exigirBuzonDePrueba` (`tests/plan-mejoramiento/correos.ts`), que descarga
   el bundle del MF y falla **antes de escribir** si no trae el buzón de prueba como destino y el envío encendido.
4. Cada correo capturado debe tener como único destinatario el buzón (Para exacto, CC y CCO vacíos); si no, el escenario falla.
5. Datos: vigencia dedicada de E2E (2010), una auditoría y un plan nuevos por corrida (marcador `E2E-AAAAMMDD-HHmm`) que se
   borran al terminar, incluida la bitácora `notificacion` de cada plan.

Comando (desde `e2e/`, con las cuentas sin acceso vaciadas):

```bash
E2E_SECRETARIO_USER= E2E_ADMIN_USER= npx playwright test <archivos> --grep @escritura --workers=1
```

`@escritura` solo corre con `--grep @escritura`; `npm test` nunca los incluye.

## Escenarios

| Notificación | Plantilla | Escenario | Rol | Dónde se simula |
|---|---|---|---|---|
| NOT-006 envío a revisión, NOT-007 devolución, NOT-008 aprobación | `SISIFO_PM_PLAN_ENVIADO_REVISION`, `_PLAN_RECHAZADO`, `_PLAN_APROBADO` | `ciclo-plan-mejoramiento.spec.ts` | jefe OCI + auditado + auditor | nada (acciones sembradas por el CRUD) |
| NOT-018 inicio del plan modificado | `SISIFO_PM_INICIO_PLAN_MODIFICADO` | `notificacion-inicio-plan-modificado-real.spec.ts` | jefe OCI | solo `PUT plan-mejoramiento/{id}` del MID (no registrado en el gateway) |
| NOT-002 auditor asignado | `SISIFO_PM_AUDITOR_ASIGNADO` | `notificacion-auditor-asignado-real.spec.ts` | auditor experto | nada |
| NOT-004 hallazgo remitido | `SISIFO_PM_HALLAZGO_REMITIDO` | `notificacion-hallazgo-remitido-real.spec.ts` | auditado | nada (la remisión se borra al terminar) |
| NOT-003 dependencia de apoyo | `SISIFO_PM_DEPENDENCIA_APOYO` | `notificacion-dependencia-apoyo-real.spec.ts` | auditado | solo `PUT accion-mejora/{id}` del MID (no registrado) |
| Ejecutor asignado | `SISIFO_PM_EJECUTOR_ASIGNADO` | `notificacion-ejecutor-asignado-real.spec.ts` | auditado | `ejecutor-dependencia` y `POST ejecutor-plan` (no registrados) |
| NOT-009 cargue bloqueado, NOT-010 cargue habilitado, NOT-011 calificación | `SISIFO_PM_CARGUE_BLOQUEADO`, `_CARGUE_HABILITADO`, `_CALIFICACION_REGISTRADA` | `notificacion-por-accion-real.spec.ts` | auditor del plan (desde jefe OCI) | nada |

## Fuera de alcance

- **NOT-001** (informe final aprobado): la dispara el secretario, cuya cuenta rechaza WSO2.
- **NOT-005** (rechazo de remisión): sin pantalla; solo existe su plantilla.
