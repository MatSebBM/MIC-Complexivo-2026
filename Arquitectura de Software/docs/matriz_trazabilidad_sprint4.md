# Matriz de trazabilidad — Sprint 4

Rama: `feat/sprint-4` · Historias: **SGC-HU-10** y **SGC-HU-11** · Requisitos **RF-64 a RF-77**.

| Historia | Requisito SRS | Evidencia Backend / BD (`ms-properties-fast-api`) | Evidencia Frontend | Estado |
| --- | --- | --- | --- | --- |
| SGC-HU-10 | RF-64 | `POST /api/v1/asambleas` + `007_sprint4_asambleas_directorio.sql`: valida plazo mínimo de convocatoria configurado en `configuracion_conjunto` (`RF-04`) y registra notificación | `AsambleasView.tsx` (modal Convocar asamblea) | Implementado |
| SGC-HU-10 | RF-65 | `PATCH /asambleas/{id}`, `POST /asambleas/{id}/cancelar`, `POST /asambleas/{id}/recordatorio`: bloquea recordatorios en asambleas canceladas y notifica cambios | `AsambleasView.tsx` (Recordatorio y Cancelar) | Implementado |
| SGC-HU-10 | RF-66 | `POST /asambleas/{id}/representaciones` + índice único `uq_asamblea_representante_unico`: rechaza segunda representación de la misma persona | `AsambleasView.tsx` (modal Representación) | Implementado |
| SGC-HU-10 | RF-67 | `POST /asambleas/{id}/asistencia` y `POST /asambleas/{id}/instalar`: cálculo en vivo de quórum por alícuota/persona y segunda convocatoria sin alterar orden del día (`RN-09`) | `AsambleasView.tsx` (pestaña Sala: Quórum y Votaciones) | Implementado |
| SGC-HU-10 | RF-68 | `POST /asambleas/{id}/votaciones` y `POST /votaciones/{vid}/votar`: valida estar al día vía `finances-service /elegibilidad` (`RN-04`), pondera voto y calcula aprobación | `AsambleasView.tsx` (Votaciones y modal Emitir voto) | Implementado |
| SGC-HU-10 | RF-69 | `POST /resoluciones`, `POST /acta`, `PATCH /actas/{id}/firmar`, `PATCH /actas/{id}/aprobar`: acta en `PENDIENTE_APROBACION`, firmas Presidente/Secretario y aprobación en siguiente Asamblea (`RN-10`) | `AsambleasView.tsx` (pestaña Actas + Imprimir/PDF) | Implementado |
| SGC-HU-10 | RF-70 | `POST /asambleas/{id}/multas-inasistencia`: genera cargos en `finances-service` (`ING-06`) solo para ausentes sin representante ni justificación | `AsambleasView.tsx` (botón Multar inasistencia) | Implementado |
| SGC-HU-10 | RF-71 | `GET /api/v1/asambleas?tipo=&estado=` y `GET /api/v1/asambleas/{id}` con filtros y detalle completo | `AsambleasView.tsx` (pestaña Convocatorias e Historial) | Implementado |
| SGC-HU-11 | RF-72 | `POST /api/v1/directorio/periodos` y `POST /periodos/{id}/miembros`: valida cargo permitido por `configuracion_conjunto` (`RF-07`) y pagos al día vía `finances-service` (`RN-11`) | `DirectorioView.tsx` (pestaña Períodos e Integrantes) | Implementado |
| SGC-HU-11 | RF-73 | `GET /api/v1/directorio/turnos`: proyecta el grupo rotativo de casas del año actual y siguiente | `DirectorioView.tsx` (pestaña Turnos por casas) | Implementado |
| SGC-HU-11 | RF-74 | `GET/POST /api/v1/directorio/sesiones`: sesiones ordinarias y extraordinarias con convocatoria, asistentes y resoluciones | `DirectorioView.tsx` (pestaña Sesiones del Directorio) | Implementado |
| SGC-HU-11 | RF-75 | `GET/POST/PATCH /api/v1/directorio/administradores` + índice único `uq_admin_titular_vigente`: garantiza un único Administrador titular vigente y soporta reemplazo temporal | `DirectorioView.tsx` (pestaña Administrador) | Implementado |
| SGC-HU-11 | RF-76 | `PATCH /miembros/{id}/estado` y `POST /miembros/{id}/reemplazar`: renuncias, suspensiones y reemplazos preservando historial (`RN-17`) | `DirectorioView.tsx` (acciones Reemplazar y Renuncia) | Implementado |
| SGC-HU-11 | RF-77 | `GET /api/v1/directorio/periodos` con historial por año e impresión formateada | `DirectorioView.tsx` (botón Imprimir reporte) | Implementado |
