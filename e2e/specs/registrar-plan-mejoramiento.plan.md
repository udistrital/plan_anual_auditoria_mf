# Registrar plan de mejoramiento — Fase 4 (#905, #947, #959)

Contexto: `registrar-plan/:auditoriaId` en modo edición (plan en Creando) y en solo lectura. Todo es `@lectura`; los avisos, menús y modales se recorren sin confirmar nada.

## Datos semilla
- `E2E_AUDITORIA_FORMULACION`: auditoría con plan 2026 y 8 hallazgos (en pruebas, la auditoría 19, plan aprobado). Los estados del plan y de sus acciones se simulan con `simularGet` (@simulado): en pruebas no hay un plan en cada estado.
- Ids de estado de `environment` de pruebas, sobreescribibles por variable: `E2E_ESTADO_CREANDO` 7082, `E2E_ESTADO_REVISION` 7083, `E2E_ESTADO_APROBADO` 7084, `E2E_ESTADO_RECHAZADO` 7085, `E2E_ACCION_PENDIENTE` 7160, `E2E_ACCION_APROBADA` 7161, `E2E_ACCION_RECHAZADA` 7163.

## Escenarios

| Escenario | Rol | Etiquetas | Archivo |
|---|---|---|---|
| Encabezado, avance de la formulación, contadores y barra inferior; ocultar y mostrar la información | jefe-dependencia | `@lectura @simulado` | `tests/plan-mejoramiento/registrar-resumen-y-barra.spec.ts` |
| Sin acciones formuladas el panel de firma (#979) lo indica y no ofrece confirmar ni generar | jefe-dependencia | `@lectura @simulado` | `tests/plan-mejoramiento/registrar-enviar-sin-acciones.spec.ts` |
| No se puede enviar a revisión sin un auditor asignado | jefe-dependencia | `@lectura @simulado` | `tests/plan-mejoramiento/registrar-enviar-sin-auditor.spec.ts` |
| Editar y eliminar una acción: el menú, el modal precargado y la confirmación cancelada | jefe-dependencia | `@lectura @simulado` | `tests/plan-mejoramiento/registrar-editar-eliminar-accion.spec.ts` |
| Remitir hallazgo: dependencia y justificación obligatorias, aviso de irreversibilidad | jefe-dependencia | `@lectura @simulado` | `tests/plan-mejoramiento/registrar-remitir-hallazgo.spec.ts` |
| Histórico de Remisiones del hallazgo | jefe-dependencia | `@lectura @simulado` | `tests/plan-mejoramiento/registrar-historico-remisiones.spec.ts` |
| Paginación por hallazgo: 10 por defecto, 5 con `limit=5`, página siguiente con `offset=5` | jefe-dependencia | `@lectura @simulado` | `tests/plan-mejoramiento/registrar-paginacion-hallazgos.spec.ts` |
| Con el plan aprobado queda en solo lectura | jefe-dependencia | `@lectura @simulado` | `tests/plan-mejoramiento/registrar-plan-aprobado-solo-lectura.spec.ts` |
| «Exportar matriz» pide al MID la matriz del plan completo | jefe-dependencia | `@lectura @simulado` | `tests/plan-mejoramiento/registrar-exportar-matriz.spec.ts` |
| «Vista previa» genera el PDF y lo muestra en el visor | jefe-dependencia | `@lectura @simulado` | `tests/plan-mejoramiento/registrar-vista-previa.spec.ts` |

## Cubierto en otros planes
- Fuente por defecto, título del hallazgo, fecha límite de ejecución, causa y dependencias líderes: `mejoras-plan-mejoramiento-959.plan.md` y `formulacion-dependencias-hallazgos.plan.md`.
- Notificación de envío a revisión y de ejecutor asignado: `notificacion-*.spec.ts`.

## No automatizado aquí
- Crear, editar y eliminar la acción de verdad, y enviar el plan: `@escritura`, ver `ciclo-plan-mejoramiento.plan.md`.
