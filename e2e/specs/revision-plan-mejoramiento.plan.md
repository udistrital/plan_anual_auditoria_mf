# Revisión del plan por el auditor — Fase 4 (Ver Plan, #906)

Contexto: `ver-plan/:auditoriaId` en revisión del auditor (dictaminar, aprobar, devolver) y en solo lectura. Todo es `@lectura`: ninguna escritura llega al backend; aprobar y devolver solo se llevan hasta su modal de confirmación.

## Datos semilla
- `E2E_AUDITORIA_FORMULACION`: auditoría con plan 2026 y 8 hallazgos (en pruebas, la auditoría 19, plan aprobado). Los estados del plan y de sus acciones se simulan con `simularGet` (@simulado): en pruebas no hay un plan en cada estado.
- Ids de estado de `environment` de pruebas, sobreescribibles por variable: `E2E_ESTADO_CREANDO` 7082, `E2E_ESTADO_REVISION` 7083, `E2E_ESTADO_APROBADO` 7084, `E2E_ESTADO_RECHAZADO` 7085, `E2E_ACCION_PENDIENTE` 7160, `E2E_ACCION_APROBADA` 7161, `E2E_ACCION_RECHAZADA` 7163.

## Escenarios

| Escenario | Rol | Etiquetas | Archivo |
|---|---|---|---|
| El auditor dictamina una acción: sentido y concepto obligatorios, concepto de 1000 caracteres | auditor | `@lectura @simulado` | `tests/plan-mejoramiento/revision-dictaminar-accion.spec.ts` |
| Solo se aprueba con todas las acciones conformes; el modal confirma y «Regresar» no escribe | jefe-oci | `@lectura @simulado` | `tests/plan-mejoramiento/revision-aprobar-plan.spec.ts` |
| Devolver exige todas revisadas y ≥1 no conforme; motivo obligatorio y de 1000 caracteres | auditor | `@lectura @simulado` | `tests/plan-mejoramiento/revision-devolver-plan.spec.ts` |
| Un plan sin acciones puede devolverse y no aprobarse | jefe-oci | `@lectura @simulado` | `tests/plan-mejoramiento/revision-devolver-plan-vacio.spec.ts` |
| Con el plan aprobado el dictamen es de consulta: sin aprobar, devolver ni dictaminar | auditor | `@lectura @simulado` | `tests/plan-mejoramiento/revision-ver-dictamen-solo-lectura.spec.ts` |
| El jefe de dependencia ve el plan en revisión solo para consultarlo | jefe-dependencia | `@lectura @simulado` | `tests/plan-mejoramiento/revision-permisos-jefe-dependencia.spec.ts` |
| «Ver formato» genera el PDF y «Ver expediente completo» abre los documentos | auditor | `@lectura` | `tests/plan-mejoramiento/revision-ver-formato-y-expediente.spec.ts` |

## Cubierto en otros planes
- Fecha de inicio del plan (Jefatura OCI, 12 meses): `mejoras-plan-mejoramiento-959.plan.md`.
- «Ver ejecutores» solo del auditor experto: `ejecutores-por-dependencia.plan.md`.
- «Exportar matriz» en Ver Plan: `mejoras-plan-mejoramiento-959.plan.md`.
