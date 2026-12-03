# Mejoras en plan de mejoramiento — Fase 1 (issue #959)

Contexto: Registrar plan / Ver Plan del módulo plan-mejoramiento. Todos los escenarios son `@lectura`: ninguna escritura llega al backend (el seguro del core las aborta y las anota).

## Datos semilla
- `E2E_AUDITORIA_FORMULACION`: auditoría con plan con hallazgos (en pruebas, plan 2026 con 8 hallazgos); el primer hallazgo debe tener `titulo`.
- El catálogo `parametro` (tipo 170) se lee en cada corrida: «Auditoría Interna» se busca por nombre y la «fuente guardada» es la primera distinta; no se fijan Ids.
- El plan se simula en Creando con `simularGet` (@simulado) como en los escenarios de #947.

## 1. Un plan sin fuente guardada parte con «Auditoría Interna»
- Rol: jefe-dependencia · `@plan-mejoramiento @jefe-dependencia @lectura @simulado`
- Pasos: simular plan en Creando con `fuente: null` → abrir Registrar plan.
- Esperado: el select de fuente muestra «Auditoría Interna»; la aplicación intenta un único `PUT plan-mejoramiento/{id}` con `{ fuente: <Id de Auditoría Interna> }` (bloqueado por @lectura).
- Archivo: `tests/plan-mejoramiento/fuente-por-defecto.spec.ts`

## 2. Un plan con fuente guardada la conserva
- Rol: jefe-dependencia · `@lectura @simulado`
- Pasos: simular plan en Creando con otra fuente → abrir Registrar plan.
- Esperado: el select muestra esa fuente, no «Auditoría Interna»; ninguna escritura.
- Archivo: `tests/plan-mejoramiento/fuente-existente-se-conserva.spec.ts`

## 3. El modal de acción muestra el título del hallazgo
- Rol: jefe-dependencia · `@lectura @simulado`
- Pasos: abrir Registrar plan → «Agregar Acción» en el primer hallazgo.
- Esperado: la sección 1 contiene el `titulo` del hallazgo y no el comienzo de su descripción larga.
- Archivo: `tests/plan-mejoramiento/titulo-hallazgo-modal-accion.spec.ts`
- Nota: el modal «Ver dictamen» (misma regla) no se automatiza aquí: no hay un plan en revisión con acciones en los datos de prueba.

## 4. «Exportar matriz» disponible en Ver Plan
- Rol: jefe-dependencia · `@lectura`
- Pasos: abrir Ver Plan → pulsar «Exportar matriz».
- Esperado: botón visible; se envía `POST cargue-masivo/exportar-excel` con la matriz (encabezado «Descripción del Hallazgo» y al menos una fila). El POST lo aborta el seguro @lectura, por eso no hay descarga; es la única escritura bloqueada esperada.
- Archivo: `tests/plan-mejoramiento/exportar-matriz-ver-plan.spec.ts`

## Escenarios existentes ajustados
- `planEnCreando` (formulacion.ts) asigna fuente al plan simulado para que no se dispare el PUT de la fuente por defecto: `formular-accion-causa`, `formular-accion-dependencias`.
- `hallazgos-rechazados-plan.spec.ts` no simula el plan: acepta únicamente el PUT de la fuente (`sinPutDeFuente`).

## No automatizado
- `en_revision: true` al crear una acción: requiere `@escritura` (POST real a `accion-mejora`); se verifica manualmente o con autorización explícita.
