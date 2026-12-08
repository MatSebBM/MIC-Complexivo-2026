# Matriz de trazabilidad — Sprint 3

Rama: `feat/sprint-3` · Historias: **SGC-HU-07**, **SGC-HU-08**, **SGC-HU-09** y **SGC-HU-12** · Requisitos **RF-47 a RF-63** y **RF-78 a RF-81**.

| Historia | Requisito SRS | Evidencia Backend / BD | Evidencia Frontend | Estado |
| --- | --- | --- | --- | --- |
| SGC-HU-07 | RF-47 | `ms-maintenance-dotnet`: `AmenitiesController` + `002_sprint3_operaciones.sql` (horarios, aforo, anticipación, costo, garantía, autorización) | `AmenitiesView.tsx` (pestaña Catálogo + modal Nuevo espacio) | Implementado |
| SGC-HU-07 | RF-48 | `ReservationsController.CreateReservation`: valida horario, anticipación, cruces, suspensión (`RF-52`) y restricción por mora (`RF-31` vía `finances-service`) | `AmenitiesView.tsx` (modal Solicitar reserva) | Implementado |
| SGC-HU-07 | RF-49 | `PATCH /api/v1/reservations/{id}/review`: aprueba/rechaza y exige pago confirmado para reservas con costo | `AmenitiesView.tsx` (Confirmar/Pago y Rechazar) | Implementado |
| SGC-HU-07 | RF-50 | `POST /api/v1/reservations/evento-comunitario`: desplaza reservas familiares solapadas y registra notificación | `AmenitiesView.tsx` (modal Evento comunitario) | Implementado |
| SGC-HU-07 | RF-51 | `POST /api/v1/reservations/{id}/inspection`: acta check-in/check-out y cargo automático de daños en `finances-service` (`RN-05`) | `AmenitiesView.tsx` (modal Entrega / Daños) | Implementado |
| SGC-HU-07 | RF-52 | `/api/v1/suspensiones-espacios` + tabla `suspensiones_espacios` (bloquea reservas, levantamiento sin borrado `RN-17`) | `AmenitiesView.tsx` (pestaña Suspensiones) | Implementado |
| SGC-HU-07 | RF-53 | `/api/v1/mudanzas` + tabla `avisos_mudanza` (mudanzas y parqueo prolongado >48h, límite 1 por vivienda `RN-15`, notificación) | `AmenitiesView.tsx` (pestaña Mudanzas y Parqueo >48h) | Implementado |
| SGC-HU-07 | RF-54 | `GET /api/v1/amenities/reporte-uso`: uso por espacio, ingresos alquiler, daños y costos de mantenimiento por rango de fechas | `AmenitiesView.tsx` (pestaña Reporte de uso) | Implementado |
| SGC-HU-08 | RF-55 | `InventarioController`: CRUD `categorias_inventario`, impide eliminar/desactivar categoría con bienes asignados | `MaintenanceInventoryView.tsx` (pestaña Categorías) | Implementado |
| SGC-HU-08 | RF-56 | `InventarioController`: CRUD `bienes_inventario` (cantidad/valor >= 0, baja lógica `RN-17`, reporte por categoría) | `MaintenanceInventoryView.tsx` (pestaña Inventario + Imprimir reporte) | Implementado |
| SGC-HU-08 | RF-57 | `MantenimientosController`: `mantenimientos_bienes` ligado obligatoriamente a un bien o espacio común | `MaintenanceInventoryView.tsx` (pestaña Mantenimientos) | Implementado |
| SGC-HU-08 | RF-58 | `MantenimientosController`: `danos_bienes` genera cargo automático en `finances-service` (`POST /sprint2/cargos-externos`, `RN-05`) | `MaintenanceInventoryView.tsx` (pestaña Daños por responsables) | Implementado |
| SGC-HU-09 | RF-59 | `ms-finances-springboot`: `MultasController` + `catalogo_multas` (`009_sprint3_multas.sql`) con valor fijo, % alícuota o # expensas | `MultasView.tsx` (pestaña Catálogo reglamentario) | Implementado |
| SGC-HU-09 | RF-60 | `POST /api/v1/multas`: evidencia obligatoria, cálculo reglamentario y obligación automática en `alicuota_obligations` | `MultasView.tsx` (modal Registrar multa) | Implementado |
| SGC-HU-09 | RF-61 | `/api/v1/multas/amonestaciones` + validación obligatoria cuando la infracción exige amonestación previa | `MultasView.tsx` (pestaña Amonestaciones previas) | Implementado |
| SGC-HU-09 | RF-62 | `POST /multas/{id}/justificaciones` y `PATCH /justificaciones/{id}/resolver`: justificación aprobada anula multa y obligación sin borrar historial | `MultasView.tsx` (modal Justificar + Aprobar/Rechazar) | Implementado |
| SGC-HU-09 | RF-63 | `GET /api/v1/multas` con filtros por vivienda, tipo y estado; obligaciones `ANULADO` excluidas de deuda y saldos | `MultasView.tsx` (filtros + tabla de multas) | Implementado |
| SGC-HU-12 | RF-78 | `SugerenciasController`: `POST /api/v1/sugerencias` con número único `SQ-YYYY-NNNN` (`RN-18`) | `SugerenciasView.tsx` (modal Nueva sugerencia/queja) | Implementado |
| SGC-HU-12 | RF-79 | `PATCH /api/v1/sugerencias/{id}/gestionar`: asignación a Administrador/Directorio y bloqueo de cierre sin respuesta | `SugerenciasView.tsx` (modal Gestionar) | Implementado |
| SGC-HU-12 | RF-80 | Estados `RECIBIDO`/`EN_REVISION`/`RESPONDIDO`/`CERRADO` y visibilidad filtrada por usuario para copropietarios | `SugerenciasView.tsx` + `ResidentView.tsx` | Implementado |
| SGC-HU-12 | RF-81 | `GET /api/v1/sugerencias/informe`: totales por tipo y estado con filtro por fechas | `SugerenciasView.tsx` (pestaña Informe para Directorio) | Implementado |
