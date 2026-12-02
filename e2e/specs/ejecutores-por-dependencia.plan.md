# Ejecutores por dependencia — Fase 4 (#941, #950)

Contexto: `ejecutor-dependencia` (listado, asignar) y el modal de ejecutores del plan en Registrar plan y Ver Plan.

## Datos semilla
- En el ambiente de pruebas el gateway no tiene registrada `plan_anual_auditoria_mid/v1/ejecutor-dependencia` (404 sin token; el navegador la ve como `net::ERR_FAILED`), aunque el MID del repo sí la tiene. El **listado se simula** (`tests/plan-mejoramiento/ejecutores.ts`); el modal del plan usa datos reales. Al registrarse la ruta, se pueden quitar las simulaciones.

## Escenarios

| Escenario | Rol | Etiquetas | Archivo |
|---|---|---|---|
| El jefe de dependencia consulta, busca y puede asignar o quitar | jefe-dependencia | `@lectura @simulado` | `tests/plan-mejoramiento/ejecutores-listado-jefe-dependencia.spec.ts` |
| Quien no es jefe ni asistente de dependencia solo consulta | auditor | `@lectura @simulado` | `tests/plan-mejoramiento/ejecutores-listado-solo-lectura-auditor.spec.ts` |
| Asignar un ejecutor exige encontrar primero al usuario; cancelar regresa | jefe-dependencia | `@lectura @simulado` | `tests/plan-mejoramiento/ejecutores-asignar-validaciones.spec.ts` |
| El auditado abre el modal para asignar ejecutores al plan | jefe-dependencia | `@lectura @simulado` | `tests/plan-mejoramiento/ejecutores-plan-modal-auditado.spec.ts` |
| El auditor experto ve los ejecutores del plan en solo lectura | auditor-experto | `@lectura` | `tests/plan-mejoramiento/ejecutores-plan-ver-auditor-experto.spec.ts` |
