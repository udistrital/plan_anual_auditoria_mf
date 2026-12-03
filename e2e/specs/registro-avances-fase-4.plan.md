# Registro de avances — Fase 4 (#924, #925, #947)

Contexto: `gestion-acciones/registrar-avances/:id`, la vista única del auditado y del auditor. Complementa `registro-avances.plan.md` (variantes, ficha, foro, bloqueo de escrituras).

## Datos semilla
- Acciones reales de 2026 (se entra desde el listado, como lo haría el usuario); `en_revision` y el fallo de la API se simulan.

## Escenarios

| Escenario | Rol | Etiquetas | Archivo |
|---|---|---|---|
| El criterio de evaluación se sugiere según el porcentaje, con fronteras 20/21 y 79/80, y se acota a 100 | auditor | `@lectura` | `tests/plan-mejoramiento/avances-criterio-sugerido-porcentaje.spec.ts` |
| Con el cargue bloqueado «Añadir documento» está deshabilitado; habilitado, se activa | jefe-dependencia | `@lectura @simulado` | `tests/plan-mejoramiento/avances-cargue-bloqueado-auditado.spec.ts` |
| Error de carga con «Reintentar» y recuperación | jefe-dependencia | `@lectura @simulado` | `tests/plan-mejoramiento/avances-error-de-carga-reintentar.spec.ts` |
| Acción calificada: calificación vigente e historial de calificaciones en línea de tiempo | jefe-dependencia | `@lectura` | `tests/plan-mejoramiento/avances-historial-calificaciones.spec.ts` |
