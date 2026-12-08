# Especificación técnica del sprint 1: contratos, seguridad y brechas

**Fecha:** 13 de noviembre de 2026  
**Rama:** `feat/sprint-1`  
**Alcance:** `SGC-HU-13`, `HU-01` y `HU-02;` requisitos `RF-82`, `RF-83`, `RF-84` y `RN-17`.

Este documento describe el estado implementado en la rama. La matriz de permisos es una decisión de implementación basada en el SRS; no se atribuye al documento de arquitectura cuando este no la detalla.

## Estado de las historias

| Historia | Estado verificable | Observación |
| --- | --- | --- |
| HU-13 — usuarios, roles y respaldo | Implementada para datos aislados del sprint | El respaldo se habilita solo para `ADMIN`, incluye hashes y requiere restauración CLI en sandbox. |
| HU-01 — configuración del conjunto | Implementada | Datos generales, cobros, asamblea, cargos, límites, numeración y versiones futuras se conservan en PostgreSQL. |
| HU-02 — copropietarios y viviendas | Implementada con modelo incremental | Ocupaciones, anexos, vehículos, visitas, titularidad e historial ya tienen tablas y API separadas del MER literal. |

Las relaciones heredadas no se asignan por inferencia. Las tablas históricas quedan preservadas hasta aprobar un mapeo revisado.

## Seguridad por conjunto

Una cuenta puede tener varias pertenencias activas y varios roles en cada conjunto. El JWT siempre contiene el conjunto activo; `GET /api/v1/auth/me` vuelve a consultar la pertenencia y los roles vigentes. Revocar un rol o una pertenencia incrementa `token_version`, por lo que las sesiones anteriores dejan de ser válidas.

| Capacidad | ADMIN | PRESIDENTE | SECRETARIO | TESORERO | RESIDENTE |
| --- | :---: | :---: | :---: | :---: | :---: |
| Consultar catastro del conjunto activo | Sí | Sí | Sí | Sí | Solo registros vinculados |
| Administrar cuentas y roles | Sí | No | No | No | No |
| Configurar conjunto | Sí | Consulta | Consulta | Consulta | No |
| Generar/verificar respaldo | Sí | No | No | No | No |
| Cambiar su propia contraseña | Sí | Sí | Sí | Sí | Sí |

Las operaciones que reciben un identificador de conjunto comprueban que coincida con `activeConjunto.id`; no se confía en un `conjuntoId` enviado por el cliente.

## Contratos de usuarios y autenticación

- `POST /api/v1/auth/login`: autentica credenciales locales y entrega el contexto inicial.
- `POST /api/v1/auth/select-conjunto`: reemite el JWT únicamente si existe pertenencia activa.
- `GET /api/v1/auth/me`: devuelve identidad, conjunto activo, conjuntos disponibles y todos los roles vigentes del contexto.
- `POST /api/v1/auth/change-password`: exige contraseña actual, valida la nueva, guarda Argon2id e invalida sesiones anteriores.
- `GET /api/v1/users/conjunto/:conjuntoId`: lista solamente el conjunto activo.
- `POST /api/v1/users/conjunto/:conjuntoId/membership`: el administrador del conjunto vincula una cuenta existente y registra `asignado_por`.
- `POST /api/v1/users/:id/roles/assign`: crea una nueva asignación histórica; no reactiva silenciosamente una fila anterior.
- `POST /api/v1/users/:id/roles/revoke`: baja lógica con fecha, motivo y responsable.
- `POST /api/v1/users/:id/deactivate`: desactiva la pertenencia del conjunto, registra el motivo y revoca sesiones.

La creación del primer administrador se realiza con `scripts/README.md` y `npm run bootstrap:admin`; no se ejecuta automáticamente al arrancar.

## Contratos de HU-01

- `GET /api/v1/configuracion`: devuelve datos del proyecto y todas las versiones de parámetros.
- `PUT /api/v1/configuracion/proyecto`: administra dirección, representante, reglamento, tipos y régimen.
- `POST /api/v1/configuracion/parametros`: crea una versión con vigencia el primer día del mes; después de la primera versión solo acepta un mes futuro. Valida cobro, asamblea, cargos sin duplicados, límites y numeración de recibos, egresos y cheques.
- `GET /api/v1/catastro/alicuotas`: informa la suma vigente de alícuotas y si completa el 100 %.

Las versiones no se actualizan destructivamente, de modo que los períodos cerrados conservan su configuración.

## Contratos de HU-02

Las rutas publicadas bajo `/api/v1/catastro` filtran siempre por el proyecto del conjunto activo:

- `GET/POST /viviendas`, `GET /viviendas/:id/historial` y `POST /viviendas/:id/titularidades`.
- `POST /viviendas/:id/transferir`: cierra la titularidad vigente, registra nuevos titulares y conserva el historial.
- `POST /viviendas/:id/deshabilitar`: baja lógica con fecha, motivo y responsable.
- `GET/POST/PATCH /personas` y `POST /personas/:id/vinculo-usuario`.
- `GET/POST /ocupaciones` y `POST /ocupaciones/:id/finalizar`; los arriendos solapados se rechazan por exclusión temporal.
- `GET/POST /vehiculos` y `POST /vehiculos/:id/finalizar`; las placas activas son únicas y se conservan las bajas.
- `GET/POST /anexos`, `POST /asignaciones-anexo` y su finalización.
- `GET/POST /visitas` y cancelación; las autorizaciones superpuestas se rechazan.

Un residente solo puede consultar viviendas, ocupaciones y vehículos vinculados a su cuenta mediante `persona_conjunto.usuario_id`. El vínculo se valida contra la pertenencia activa y la identificación en `ms-users`.

## Transferencias y saldos

Antes de transferir o deshabilitar una vivienda, FastAPI llama al contrato interno:

`GET /api/v1/deudas/viviendas/:viviendaId/saldo` → `{ "saldo_pendiente": boolean }`

Si el servicio no responde, devuelve un formato no verificable o informa deuda, la operación se rechaza sin modificar el catastro (`503`, `502` o `409`). Spring Boot obtiene el conjunto de la sesión vigente, comprueba la vivienda en propiedades y calcula el saldo con comprobantes aprobados. Si hay obligaciones heredadas sin conjunto o vivienda verificados, devuelve `503`; la migración no asigna equivalencias automáticamente. La comprobación también se utiliza antes de registrar arriendos.

La creación financiera de alícuotas exige el UUID `viviendaId` y autentica al administrador; el conjunto se obtiene de la sesión. Bloquea la fila de vivienda hasta confirmar la obligación, coordinándose con transferencia, baja y arriendo. La consulta no devuelve saldo cero para una obligación no liquidada. Las rutas de alícuotas, pagos, egresos y resumen están expuestas por Kong y filtran el conjunto activo.

## Respaldos y restauración

- `POST /api/v1/backups/export` — solo `ADMIN`, exige que el cuerpo corresponda al conjunto activo y coordina NestJS/FastAPI con el token de la sesión.
- `GET /api/v1/backups/status/:conjuntoId` — solo `ADMIN` y únicamente para el conjunto activo.
- `POST /api/v1/backups/verify-restore` — valida checksum, tablas y conteos del paquete del conjunto activo; no restaura.

La exportación toma bloqueos advisory exclusivos en usuarios, propiedades, finanzas y mantenimiento. Los servicios rechazan nuevas escrituras con `503`, esperan las operaciones en curso y liberan las conexiones. El paquete versión 6 contiene manifiesto UTC, solicitante, conteos y SHA-256 canónico, registros de los cuatro servicios y la secuencia de comprobantes por conjunto. Los errores de una exportación obligatoria hacen fallar la copia; los datos heredados de mantenimiento sin conjunto verificable impiden exportar.

La restauración real solo existe como `npm run restore:sandbox -- <paquete.json>` en `ms-users-nestjs/scripts/restore-sandbox.mjs`. La versión 6 exige cuatro bases nuevas con nombre `restore_*`, un marcador explícito, migraciones aplicadas y tablas vacías; restaura en transacciones separadas y verifica filas y secuencias. Si falla la confirmación entre bases, se deben descartar todas las sandboxes. Las versiones anteriores siguen siendo restaurables con sus respectivos servicios.

## Modelo y migraciones

El MER oficial de diez tablas se mantiene sin modificar en sus tablas originales. `004_hu02_viviendas_y_personas.sql` agrega las tablas incrementales `vivienda_sprint1`, `persona_conjunto`, `titularidad_sprint1`, `ocupacion_sprint1`, `asignacion_anexo_sprint1`, `vehiculo_sprint1` y `autorizacion_visita_sprint1`, con claves de proyecto, períodos y auditoría. `legacy_occupancies` y `legacy_vehicles` conservan los datos anteriores.

La jerarquía literal del MER (`etapa`, `manzana`, `bloque_torre`, `piso_nivel`) sigue disponible en sus tablas originales. El modelo incremental incorpora sectores de tipo etapa, manzana o bloque y su vínculo opcional con viviendas. Las viviendas previas conservan `ubicacion` y requieren una asignación revisada. El archivo binario `.mwb` y el diccionario Word aún requieren actualizarse para reflejar `sector_sprint1`.

Las migraciones se registran con SHA-256 en `schema_migrations`; usuarios tiene `synchronize=false` y finanzas valida su esquema sin modificarlo. Los datos existentes y sus contraseñas se conservan.

## Evidencia de aceptación

- `npm run build` de NestJS y React pasa sin errores.
- Pruebas automatizadas NestJS: 19 unitarias y 6 e2e verdes, incluyendo bloqueo, revocación, aislamiento, vinculación multiconjunto y paquete alterado.
- Pruebas FastAPI con PostgreSQL aislado: 11 casos verdes, incluyendo configuración, duplicados, ocupaciones, vehículos, anexos, visitas, transferencia, baja fail-closed y respaldo por conjunto.
- Recorrido aislado verificado: login, `/auth/me`, exportación real NestJS→FastAPI, checksum, caída de FastAPI con liberación del bloqueo, rechazo de escritura durante pausa y restauración en cuatro bases `restore_*`.
- Diccionario Word y MER binario actualizados con las tablas incrementales de HU-02, sus períodos, cierres lógicos y relaciones por conjunto; el render visual del DOCX queda pendiente de un entorno con LibreOffice.

## Pendientes explícitos

1. Revisar las obligaciones financieras heredadas antes de habilitar la consulta en instalaciones con datos previos; no se infieren correspondencias.
2. Revisar y ejecutar el mapeo de `housing_units`, `occupancies` y `vehicles` heredados hacia las tablas incrementales; ninguna equivalencia de rol o vivienda se supone automáticamente.
3. Integrar por conjunto los módulos posteriores de Asambleas, Directorio, Reservas y reportes. Las rutas del sprint de propiedades, finanzas y usuarios ya aplican el conjunto activo; el respaldo de mantenimiento rechaza datos sin conjunto verificado y su migración no asigna registros automáticamente.
