# Especificación Técnica Sprint 1: Contratos de API, Seguridad, Respaldos y Brechas del Modelo

**Fecha:** 13 de Noviembre de 2026  
**Rama de desarrollo:** `feat/sprint-1`  
**Historias de Usuario Cubiertas:** `SGC-HU-13` (Usuarios del sistema y Respaldo)  
**Requisitos Satisfechos:** `RF-82`, `RF-83`, `RF-84`, `RN-17`  

---

## 1. Alcance y Contexto del Sprint 1

Durante este sprint se implementó de forma completa la gestión de identidades, perfiles por conjunto habitacional, cambio seguro de contraseñas, y el subsistema de respaldo coherente y verificación de restauración en entorno aislado, integrando Kong API Gateway, NestJS (`ms-users-nestjs`), FastAPI (`ms-properties-fast-api`), Spring Boot (`ms-finances-springboot`), .NET (`ms-maintenance-dotnet`), bases de datos PostgreSQL y la interfaz web en React con Bootstrap 5.

---

## 2. Matriz Propuesta de Permisos por Rol y Conjunto (RF-82)

Una cuenta de usuario puede pertenecer a varios conjuntos habitacionales y poseer roles diferenciados en cada uno de ellos. El token JWT y el contexto de sesión (`/auth/me`) delimitan las operaciones al `conjuntoId` activo.

| Módulo / Funcionalidad | ADMIN | PRESIDENTE | SECRETARIO | TESORERO | RESIDENTE | OPERADOR |
| :--- | :---: | :---: | :---: | :---: | :---: | :---: |
| **Viviendas y Catastro (MER)** | Total | Lectura/Admin | Lectura/Admin | Denegado | Solo titular | Solo Garita |
| **Usuarios y Roles (HU-13)** | Total | Total | Lectura | Denegado | Denegado | Denegado |
| **Cambio de Contraseña (RF-83)** | Propia | Propia | Propia | Propia | Propia | Propia |
| **Finanzas y Alícuotas** | Total | Total | Denegado | Total | Solo propias | Denegado |
| **Incidencias y Mantenimiento** | Total | Total | Total | Denegado | Propias | Operativo |
| **Áreas Comunes y Reservas** | Total | Total | Total | Denegado | Propias | Control |
| **Generar Respaldo (RF-84)** | Autorizado | Autorizado | Denegado | Denegado | Denegado | Denegado |
| **Verificar Respaldo (Sandbox)** | Autorizado | Autorizado | Denegado | Denegado | Denegado | Denegado |

---

## 3. Contratos de API REST

Todos los microservicios son consumidos exclusivamente a través de Kong API Gateway en `http://localhost:8000/api/v1/`.

### 3.1. Autenticación y Multitenancy (`ms-users-nestjs`)

- **`POST /api/v1/auth/login`**
  - **Body:** `{ "identifier": "string", "password": "string" }`
  - **Respuesta:** `{ "accessToken": "jwt", "user": { "userId", "username", "email", "roles", "activeConjunto", "conjuntos" } }`
- **`POST /api/v1/auth/google`**
  - **Body:** `{ "credential": "jwt_id_token_google" }`
  - **Respuesta:** Mismo contrato de inicio de sesión con resolución automática de cuenta o aprovisionamiento.
- **`POST /api/v1/auth/select-conjunto`**
  - **Headers:** `Authorization: Bearer <jwt>`
  - **Body:** `{ "conjuntoId": number }`
  - **Respuesta:** Reemisión de JWT con scope del nuevo conjunto activo y permisos específicos.
- **`GET /api/v1/auth/me`**
  - **Headers:** `Authorization: Bearer <jwt>`
  - **Respuesta:** Perfil autenticado, conjunto actual y roles vigentes.
- **`POST /api/v1/auth/change-password` (RF-83)**
  - **Headers:** `Authorization: Bearer <jwt>`
  - **Body:** `{ "currentPassword": "str", "newPassword": "str", "confirmPassword": "str" }`
  - **Comportamiento:** Comprueba la clave actual con Argon2, verifica la complejidad, actualiza el hash e incrementa `token_version` invalidando de inmediato las sesiones anteriores. Para cuentas puramente de Google, rechaza el cambio y orienta a asignación administrativa.
- **`POST /api/v1/auth/logout`**
  - **Headers:** `Authorization: Bearer <jwt>`
  - **Comportamiento:** Incrementa `token_version` en base de datos.

### 3.2. Administración de Cuentas y Trazabilidad (RN-17)

- **`GET /api/v1/users/conjunto/:conjuntoId`**
  - Lista todos los usuarios con roles vigentes en el conjunto activo.
- **`POST /api/v1/users/:id/roles/assign`**
  - **Body:** `{ "roleName": "ADMIN|PRESIDENTE|SECRETARIO|TESORERO|RESIDENTE", "conjuntoId": number, "observaciones"?: string }`
- **`POST /api/v1/users/:id/roles/revoke` (RN-17)**
  - **Body:** `{ "roleName": string, "conjuntoId": number, "motivo": string }`
  - **Comportamiento:** Baja lógica registrando `revoked_at = NOW()`, `motivo_baja` y `baja_por`. Invalida los tokens del usuario.
- **`POST /api/v1/users/:id/deactivate` (RN-17)**
  - **Body:** `{ "motivo": string }`
  - **Comportamiento:** Desactivación lógica de la cuenta del usuario (`is_active = false`), registro de motivo y revocación general de sesiones.

### 3.3. Respaldos y Restauración Coherente (RF-84)

- **`POST /api/v1/backups/export`**
  - **Restricción:** Exclusivo `ADMIN` y `PRESIDENTE`.
  - **Body:** `{ "conjuntoId": number }`
  - **Comportamiento:**
    1. Activa semáforo de pausa de escrituras para el conjunto.
    2. Espera drenaje de peticiones activas.
    3. Extrae snapshot relacional de usuarios, roles, catastro MER (10 tablas) y datos heredados legacy.
    4. Serializa canónicamente según RFC 8785 y genera checksum SHA-256.
    5. Libera la pausa incondicionalmente en bloque `finally`.
  - **Respuesta:** `{ "manifest": { ... }, "data": { ... } }`.
- **`GET /api/v1/backups/status/:conjuntoId`**
  - Consulta en tiempo real el estado del semáforo (`writingPaused: boolean`).
- **`POST /api/v1/backups/verify-restore`**
  - **Restricción:** Exclusivo `ADMIN` y `PRESIDENTE`.
  - **Body:** Paquete `{ manifest, data }`.
  - **Comportamiento:** Sandbox de verificación relacional y criptográfica:
    - Recalcula SHA-256 canónico y lo compara con el manifiesto.
    - Valida claves foráneas internas (personas vs titularidades, unidades vs titularidades).
    - Comprueba consistencia de conteos.
    - Emite informe de integridad sin modificar las bases de datos de producción.

---

## 4. Brechas Técnicas Identificadas con el MER Literal

El modelo de datos aprobado para el Sprint 1 (`document.mwb.xml` / `Diccionario_de_Datos_Sprint1.docx`) contiene **10 tablas**:
1. `proyecto_habitacional`
2. `etapa`
3. `manzana`
4. `bloque_torre`
5. `piso_nivel`
6. `unidad_inmobiliaria`
7. `persona`
8. `titularidad`
9. `anexo`
10. `area_comun`

### Discrepancias Formalmente Aceptadas y Brechas de Negocio:

1. **Ausencia de tabla `ocupacion`:**
   - *Brecha:* El MER oficial no posee una entidad que relacione a los arrendatarios o residentes temporales con su vivienda. La tabla `titularidad` modela únicamente al copropietario/dueño legal.
   - *Mitigación:* Se preservaron los registros en la tabla de archivo `legacy_occupancies`. Las historias SGC-HU-01 y HU-02 quedan limitadas al registro de titularidad; el acceso residencial para inquilinos queda documentado como pendiente para un sprint posterior donde se incorpore la entidad de ocupación.

2. **Ausencia de tabla `asignacion_anexo`:**
   - *Brecha:* Los anexos (estacionamientos, bodegas) hacen referencia directa a `proyecto_habitacional_id`, pero no existe una relación en el MER para vincularlos a una `unidad_inmobiliaria` o a una `persona`.
   - *Mitigación:* Se implementó la tabla `anexo` tal como consta en el MER, catalogando los anexos por proyecto.

3. **Jerarquía obligatoria de Viviendas (`unidad_inmobiliaria`):**
   - *Brecha:* La clave primaria de `unidad_inmobiliaria` exige `(id, manzana_id, piso_nivel_id)`. Para casas unifamiliares o villas que no poseen un piso formal o que pertenecen a una urbanización horizontal, el modelo obliga a asignar un `piso_nivel_id`.
   - *Mitigación:* Se creó un nivel base por omisión (`piso_nivel_id = 1`) para garantizar la integridad referencial y satisfacer el MER estricto.

4. **Preservación de Datos Heredados:**
   - Los datos históricos existentes previos al Sprint 1 (ocupaciones y censo de vehículos) no se eliminaron de la base de datos PostgreSQL, garantizando conformidad con la directriz de cero pérdida de datos mediante las tablas `legacy_occupancies` y `legacy_vehicles`.

---

## 5. Procedimiento de Despliegue y Pruebas de Aceptación

1. **Migraciones:**
   - `users-postgres`: `001_initial_schema_inventory.sql` y `002_conjuntos_and_roles_sprint1.sql`.
   - `properties-postgres`: `001_legacy_inventory.sql` y `002_mer_sprint1_and_migration.sql`.
2. **Reinicio de Servicios:**
   - Kong API Gateway recarga de forma automática las rutas declarativas en `docker-compose.yml`.
   - NestJS y FastAPI operan en producción con `synchronize: false` y validación estricta de DTOs.
3. **Frontend Web:**
   - Construcción con Vite y TypeScript (`tsc -b && vite build`) garantizando cero errores de tipado, cero emojis y 100% Bootstrap 5 con Bootstrap Icons.

