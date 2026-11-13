# Ampliación implementada del modelo de datos — HU-02

La migración `004_hu02_viviendas_y_personas.sql` incorpora un modelo incremental junto al MER original. Las tablas y registros anteriores se conservan hasta contar con un mapeo revisado; no se trasladan datos por inferencia.

- `vivienda_sprint1`: vivienda identificada dentro de un proyecto, sin obligar a asignar un piso a una casa.
- `persona_conjunto`: datos de la persona y su eventual referencia lógica a una cuenta de usuarios.
- `titularidad_sprint1`: períodos de propiedad, porcentaje y mandatario.
- `ocupacion_sprint1`: períodos de propietario o arrendatario, contrato y responsable de expensas.
- `asignacion_anexo_sprint1`: períodos de uso de un anexo por vivienda.
- `vehiculo_sprint1`: vehículos asociados a vivienda y persona.
- `autorizacion_visita_sprint1`: períodos autorizados de vehículos de visita.

Las relaciones incluyen el identificador del proyecto en la clave foránea. Las bajas y finalizaciones registran fecha, motivo y responsable. La base evita superposiciones de arriendos y visitas, duplicados de matrícula activa y más de un mandatario vigente; la aplicación valida la suma de propiedad y la existencia de un mandatario cuando corresponde.

El enlace `usuario_id` se valida contra `ms-users` antes de habilitar su edición. Las rutas de transferencia y baja consultan un contrato financiero fail-closed; si el saldo no está disponible, no mutan el catastro. La conciliación de viviendas y personas heredadas requiere revisión. El diccionario en Word ya documenta las tablas incrementales; el MER binario todavía requiere actualización para reflejar estas relaciones y resolver estructuralmente las casas sin piso.
