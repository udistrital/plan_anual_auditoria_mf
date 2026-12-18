# Plan: ciclo de la auditoría con escritura real (Planeación, Ejecución y recorrido completo)

Solo ambiente de pruebas (gateway WSO2). Todos los escenarios son `@escritura`: corren con `--grep @escritura`, de a uno, y comparten datos.
Firma electrónica y gestor documental reales (los PDF de Nuxeo no se pueden borrar); correos interceptados.

## Datos y limpieza

- La auditoría se crea por la interfaz (especial, concreta y auditor asignado) con marcador `E2E-AAAAMMDD-HHmm`; dependencia auditada
  ADMINISTRACION AMBIENTAL (`E2E_DEPENDENCIA_AUDITADO`), para que el jefe de dependencia de prueba la vea.
- Escenarios de Ejecución: la auditoría llega a «por ejecutar» sembrada por el CRUD (`sembrarHastaPorEjecutar`); la Planeación ya la prueba otro escenario.
- Limpieza lógica registrada apenas se crea cada cosa (`borrarLoDeLaAuditoria`: plan de mejoramiento, informe/tema/subtema, observaciones,
  documentos, actividades, hallazgos, estados y auditores). Verificar por API tras cada corrida.
- Correos: `CicloAuditoria.pagina()` intercepta los correos de cada rol que abre (cada rol tiene su propio contexto de navegador); sin eso salen de verdad.
- Roles: la página principal es `auditor-experto`; el resto vía `comoRol` (jefe-oci, auditor, jefe-dependencia). Una sesión ociosa >15 min la cierra el core-mf:
  `CicloAuditoria.pagina()` mueve el mouse en todas las páginas en cada paso.

## Escenarios

| Archivo | Cubre |
|---|---|
| `tests/planeacion/ciclo-programa.spec.ts` | Programa de trabajo (info, actividad, recursos, oficio, compromiso ético) → Jefe firma y aprueba → auditado firma carta → auditor inicia ejecución |
| `tests/planeacion/ciclo-rechazo.spec.ts` | Jefe rechaza el programa con motivo; el auditor ve el rechazo y reenvía |
| `tests/planeacion/ciclo-seguimiento.spec.ts` | Planeación de seguimiento: programa → Jefe firma y aprueba → auditado aprueba (sin cartas) → auditor inicia ejecución |
| `tests/ejecucion/ciclo-informe.spec.ts` | Preinforme → Jefe aprueba → auditado observa → informe final → Jefe aprueba con firma; se crea el plan de mejoramiento (sin plan) |
| `tests/ejecucion/ciclo-rechazos.spec.ts` | Rechazo de preinforme y reenvío; ampliar plazo; auditado acepta; rechazo del informe final y reenvío |
| `tests/ejecucion/ciclo-seguimiento.spec.ts` | Informe de seguimiento, rechazo, reenvío y aprobación firmada (sin plan de mejoramiento) |
| `tests/auditorias-externas/registro-real.spec.ts` | Auditoría externa: información general, PDF y un hallazgo → Continuar sube el informe y crea auditoría, hallazgo, documento y plan de mejoramiento (limpieza lógica por código de entidad con marcador) |
| `tests/flujo/flujo-completo.spec.ts` | Recorrido: crear → Planeación → Ejecución → informe final aprobado, sin sembrar nada; el plan «Sin plan» aparece al auditado y al auditor; las transiciones arman correos (interceptados) |
| `tests/flujo/permisos-visibilidad.spec.ts` | Permisos por rol: quién ve la auditoría y qué acciones tiene según el estado (Jefe OCI, auditor, jefe y asistente de dependencia) |
| `tests/ejecucion/ciclo-rechazo-hallazgo.spec.ts` | El auditor rechaza un hallazgo observado por el auditado; queda marcado y no se rechaza dos veces |
| `tests/planeacion/validaciones-programa.spec.ts` | Programa de trabajo con la información vacía: no guarda ni cambia el estado |

Cada transición se comprueba contra `auditoria-estado` en el CRUD.

## Fuera de alcance / pendiente

- Plan de mejoramiento posterior al informe final: lo cubren los planes `ciclo-plan-mejoramiento` y `registrar-plan-mejoramiento`.
- Por ahora: secretario (sin usuario de prueba), «Ver historial» del plan de mejoramiento y nombre de archivo en `nuxeo.service` (hallazgos aparte).
