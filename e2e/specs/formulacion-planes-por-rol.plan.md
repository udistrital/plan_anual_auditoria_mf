# Formulación de planes por rol — Fase 4 (#907)

Contexto: `formulacion-planes`, la bandeja que cambia según el rol: «Registro de Planes de Mejoramiento» (auditado) y «Bandeja de Revisión y Dictamen de Planes» (auditor, auditor experto, Jefe OCI).

## Datos semilla
- Los listados reales del ambiente (plan 2026 de la auditoría 19). Los estados de la fila se simulan en `formulacion-acciones-por-estado-jefe-oci`.
- Menú por estado: `accionesPlanMejoramiento[JEFE]` de `shared/utils/accionesPorRolYEstado.ts`; en revisión, quien dictamina ve «Ver Plan» como «Dictaminar causas y acciones» (`vista-auditor.component.ts`).

## Escenarios

| Escenario | Rol | Etiquetas | Archivo |
|---|---|---|---|
| Bandeja del auditado: indicadores, filtros, chips, tabla y «Flujo del plan» | jefe-dependencia | `@lectura` | `tests/plan-mejoramiento/formulacion-auditado-bandeja.spec.ts` |
| Filtros del auditado: sin resultados, «Limpiar filtros» y chip «Aprobados» | jefe-dependencia | `@lectura` | `tests/plan-mejoramiento/formulacion-auditado-filtros.spec.ts` |
| Bandeja del auditor: indicadores, chips y solo las auditorías asignadas (`alcance=asignadas`) | auditor | `@lectura` | `tests/plan-mejoramiento/formulacion-auditor-bandeja.spec.ts` |
| Opciones del menú de cada plan según su estado para la Jefatura OCI | jefe-oci | `@lectura @simulado` | `tests/plan-mejoramiento/formulacion-acciones-por-estado-jefe-oci.spec.ts` |
| El auditor experto ve todas las auditorías (`alcance=todas`) y abre «Asignar Auditor(es)» sin guardar | auditor-experto | `@lectura` | `tests/plan-mejoramiento/formulacion-asignar-auditores-modal.spec.ts` |
| Plan sin auditores (simulado): «Asignar Auditor(es)» propone los de la auditoría y deja reasignar sin guardar (#978) | jefe-oci | `@lectura @simulado` | `tests/plan-mejoramiento/formulacion-asignar-auditores-herencia.spec.ts` |
| «Asignar Planes» abre su vista propia (AsignarPlanesComponent): título, miga de pan, chips «Auditores del plan» que filtran en la página y botón «Asignar» por plan; Formulación de planes no cambia (#978) | jefe-oci, auditor-experto | `@lectura` | `tests/plan-mejoramiento/asignar-planes-vista.spec.ts` |
