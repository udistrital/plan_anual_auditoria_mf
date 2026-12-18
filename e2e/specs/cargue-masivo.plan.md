# Bloqueo y habilitación masivos del cargue de avances (#980, T5b)

Módulo: `plan-mejoramiento` · Pantalla: Gestión de acciones (fila de acciones de «Filtros de Búsqueda y Localización Rápida», junto a «Limpiar filtros» y «Aplicar filtros»).

El masivo aplica a **todas** las acciones que Gestión de Acciones puede mostrar (planes aprobados o finalizados, todas las vigencias y tipos), sin importar los filtros ni el plan.

## Datos semilla
Cualquier fila del listado de la vigencia `E2E_VIGENCIA` (por defecto 2026) o de la primera vigencia con acciones.

## Escenarios
1. **Jefe OCI ve los botones** (`@jefe-oci @lectura`): «Bloquear cargue masivo» y «Habilitar cargue masivo» (el tooltip y la confirmación dicen que son de todas las acciones), junto a «Limpiar filtros» y «Aplicar filtros»; el menú de la fila ya no ofrece opciones «del plan».
2. **Auditor Experto ve los botones** (`@auditor-experto @lectura`): igual que el anterior.
3. **Auditor del plan no los ve** (`@auditor @lectura`).
4. **Auditado no los ve** (`@jefe-dependencia @lectura`).
5. **Bloquear y habilitar todas** (`@auditor-experto @escritura`, solo con autorización): siembra un plan propio, confirma la alerta; `total` cuenta las acciones visibles y las sembradas cambian; al terminar se devuelve cada acción ajena a su valor original (se respalda antes) y se borra lo sembrado.
