# Migraciones del sprint 1

Las migraciones son independientes por base. Antes de actualizar una instalación existente, obtener una copia de seguridad verificada y revisar el inventario y el mapeo de usuarios y propiedades. Los scripts no asignan automáticamente roles ni conjuntos a los datos heredados.

El ejecutor requiere Python y `psycopg` 3. Defina `DATABASE_URL` con la conexión de la base correspondiente y ejecute desde `Arquitectura de Software`:

```powershell
python scripts/migrate.py ms-users-nestjs/src/database/migrations
python scripts/migrate.py ms-properties-fast-api/migrations
```

Cambie `DATABASE_URL` para apuntar a la base de cada servicio antes de cada comando. El ejecutor registra nombre y SHA-256 en `schema_migrations`, utiliza una transacción y detiene la ejecución si una migración registrada cambió. Las migraciones no son un mecanismo para decidir a qué conjunto pertenece un registro; eso requiere un mapeo revisado. El inicio del contenedor ya no ejecuta la siembra de demostración automáticamente.

En instalaciones anteriores a este registro, probar primero las migraciones y el mapeo en una copia aislada. No modificar una migración ya registrada: agregar una nueva. El primer administrador debe crearse con una pertenencia explícita y revisada antes de habilitar el acceso.

## Administrador inicial

Con las migraciones de usuarios aplicadas, ejecute `npm run bootstrap:admin` dentro del entorno del servicio, suministrando por entrada estándar un objeto JSON con `conjunto` (`codigo` y `nombre`) y `usuario` (los campos obligatorios de creación, incluida la contraseña). También puede usar `usuarioId` en lugar de `usuario` para asignar un usuario activo ya existente. No coloque contraseñas en argumentos de línea de comandos ni en archivos versionados; protéjalas si usa un archivo temporal.

El comando crea el conjunto si no existe y asigna el primer rol ADMIN en una transacción. Rechaza la operación si el conjunto ya cuenta con un administrador activo. El identificador del conjunto devuelto se utiliza como referencia en el servicio de propiedades.

## Verificación de restauración aislada

Crear dos bases PostgreSQL **nuevas y desechables**, con nombres que empiecen por `restore_`; aplicar las migraciones correspondientes a cada una. En ambas bases crear explícitamente el marcador mediante `CREATE TABLE restore_sandbox_marker (confirmado boolean NOT NULL); INSERT INTO restore_sandbox_marker VALUES (TRUE);`.

En el directorio de `ms-users-nestjs`, compilar el servicio y definir `RESTORE_SANDBOX=confirmado`, `RESTORE_USERS_URL` y `RESTORE_PROPERTIES_URL` con las dos conexiones aisladas. Después ejecutar `npm run restore:sandbox -- <archivo.json>`. Las conexiones deben apuntar a bases distintas y vacías. El script verifica el checksum, las tablas y conteos, carga los registros en transacciones, comprueba su contenido y ajusta las secuencias. No restaura sobre producción ni borra datos de negocio existentes.

El archivo incluye hashes de contraseñas y datos personales: protegerlo como información sensible. Si ocurre una interrupción o falla de conexión durante la confirmación entre las dos bases, descartar ambas bases sandbox y repetir desde cero; la confirmación entre bases no constituye una transacción distribuida.
