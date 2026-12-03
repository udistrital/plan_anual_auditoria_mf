# Gestión de acciones — Fase 4 (#916)

Contexto: `gestion-acciones`, el listado de acciones de planes aprobados por vigencia, con vista del auditado y del auditor.

## Datos semilla
- Listados reales (el auditor tiene 6 acciones asignadas en 2026; el jefe de dependencia, 3). Los grupos de la fila (`grupo`, `auditor_plan_asignado`) se simulan para recorrer los botones.

## Escenarios

| Escenario | Rol | Etiquetas | Archivo |
|---|---|---|---|
| Vista del auditado: indicadores, chips (Todas = Acciones aprobadas), filas y menú | jefe-dependencia | `@lectura` | `tests/plan-mejoramiento/gestion-acciones-auditado-listado.spec.ts` |
| Vista del auditor: solo acciones asignadas (`alcance=asignadas`) | auditor | `@lectura` | `tests/plan-mejoramiento/gestion-acciones-auditor-alcance.spec.ts` |
| El auditor experto ve todos los planes (`alcance=todas`) | auditor-experto | `@lectura` | `tests/plan-mejoramiento/gestion-acciones-auditor-experto-todas.spec.ts` |
| Opción principal del auditor según estado y asignación (Habilitar Cargue, Calificar, Ver Calificación, Ver Acción) | auditor | `@lectura @simulado` | `tests/plan-mejoramiento/gestion-acciones-boton-por-estado-auditor.spec.ts` |
| Opción principal del auditado según estado (Registrar Avances solo con cargue abierto) | jefe-dependencia | `@lectura @simulado` | `tests/plan-mejoramiento/gestion-acciones-boton-por-estado-auditado.spec.ts` |
| «Exportar tabla» descarga un .xlsx | jefe-dependencia | `@lectura` | `tests/plan-mejoramiento/gestion-acciones-exportar.spec.ts` |
| «Ver historial» abre el historial de la acción desde el listado | auditor | `@lectura` | `tests/plan-mejoramiento/gestion-acciones-historial-accion.spec.ts` |

## Hallazgo abierto
- «Ver historial» del listado consulta `GET plan_anual_auditoria_mid/v1/calificacion-accion?…` y el MID no tiene ese controlador (`net::ERR_FAILED`, 404 en el gateway): el modal abre y dice «No se encontraron observaciones.» aunque la acción tenga calificaciones. El registro de avances ya no usa esa ruta (lee `calificacion-accion` del CRUD). El escenario `gestion-acciones-historial-accion` falla por esto hasta que se decida: corregir el origen del historial o cambiar el criterio.
