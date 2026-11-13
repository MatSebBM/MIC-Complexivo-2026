# Inventario de Datos Existentes y Mapeo de Migración – Sprint 1

**Fecha de levantamiento:** 13 de noviembre de 2026  
**Rama:** `feat/sprint-1`  
**Objetivo:** Inventariar el estado de las bases de datos `user_db` y `properties_db`, establecer el mapeo determinista hacia el esquema del MER (10 tablas) y garantizar la preservación de los datos históricos y contraseñas.

---

## 1. Inventario de Usuarios y Roles (`user_db`)

Existen actualmente **8 usuarios** en la tabla `users` de PostgreSQL:

| ID (UUID) | Cédula | Username | Email | Teléfono | Rol Actual | Mapeo Conjunto (Los Pinos) |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| `f30b6e1f-bc0c...` | 1755998822 | `jordanoguaman` | `jordanoguaman09@gmail.com` | 0995551234 | `ADMIN` | `ADMIN` (Conjunto 1) |
| `ef77938b-db4f...` | 1755998844 | `msbm919` | `msbm919@gmail.com` | 0995554444 | `ADMIN` | `ADMIN` (Conjunto 1) |
| `2b57eafa-2b2c...` | 1755998833 | `mcreamer` | `mirandacreamer@gmail.com` | 0995559876 | `ADMIN` | `ADMIN` (Conjunto 1) |
| `eefbb427-8a60...` | 1712345678 | `jperez` | `jperez@example.com` | 0991000001 | `ADMIN` | `ADMIN` (Conjunto 1) |
| `3d1d1999-4a19...` | 1723456789 | `mgomez` | `mgomez@example.com` | 0991000002 | `ADMIN` | `PRESIDENTE` (Conjunto 1) |
| `85506316-ca54...` | 1734567890 | `cvega` | `cvega@example.com` | 0991000003 | `CLIENTE, OPERADOR` | `SECRETARIO` (Conjunto 1) |
| `93f244df-1122...` | 1102345673 | `amendoza` | `amendoza@example.com` | 0991000004 | `OPERADOR` | `TESORERO` (Conjunto 1) |
| `7a7c8ac0-34c8...` | 0912345675 | `lcastro` | `lcastro@example.com` | 0991000005 | `CLIENTE` | `RESIDENTE` (Conjunto 1) |

### Política de Preservación de Credenciales:
- El seeder de NestJS (`seed.ts`) se modifica para comprobar si `user.passwordHash` ya existe; en dicho caso, **no sobrescribirá** el hash de la contraseña, preservando las contraseñas cambiadas por los usuarios.
- `synchronize: false` se activa en `TypeOrmModule` para que el esquema no sea alterado automáticamente en arranque.

---

## 2. Inventario de Inmuebles, Ocupaciones y Censo (`properties_db`)

### A. Sectores / Bloques Actuales (`blocks`):
1. `224e88dc-f122...` | `MZN-A` | "Manzana A - Sector Los Ceibos"
2. `c59880f4-93ea...` | `MZN-B` | "Manzana B - Sector El Valle"
3. `f24d4e06-a2be...` | `TORRE-01` | "Torre Vista Hermosa"

### B. Unidades Habitacionales Actuales (`housing_units`):
1. `9c482d13-7c66...` | `LOTE-A01` | Catastro: `CAT-2026-A01` | Terreno Vacío | 250.00 m² | Alícuota: 0.0250 (2.5%)
2. `98f957bd-6f7f...` | `LOTE-A02` | Catastro: `CAT-2026-A02` | Casa Construida | 350.00 m² | Alícuota: 0.0350 (3.5%)
3. `1d4cdc57-8c1a...` | `LOTE-B01` | Catastro: `CAT-2026-B01` | En Construcción | 500.00 m² | Alícuota: 0.0500 (5.0%)
4. `e67e5a9f-21fe...` | `DPTO-101` | Catastro: `CAT-2026-T101` | Departamento | 95.50 m² | Alícuota: 0.0125 (1.25%)

### C. Ocupaciones Actuales (`occupancies`):
1. `a15b6719...` | Unidad `LOTE-A02` | `PROPIETARIO` | Habitado directamente por propietario titular.
2. `c7f5ffad...` | Unidad `DPTO-101` | `ARRENDATARIO` | Inquilino: Carlos Andrés Mendoza Silva (CI: 1102345673) | Contrato anual vigente.
3. `a6eccf31...` | Unidad `LOTE-A01` | `DESOCUPADO` | Terreno disponible.

### D. Vehículos Censados (`vehicles`):
1. `1d4f73fd...` | Unidad `LOTE-A02` | Placa: `PBA-1234` | Toyota Hilux Blanco | Tag: `TAG-GARITA-001`
2. `7c5828e9...` | Unidad `DPTO-101` | Placa: `GSB-8932` | Chevrolet Sail Gris | Tag: `TAG-GARITA-002`

---

## 3. Mapeo Hacia el Modelo Entidad-Relación (10 Tablas)

El nuevo MER exige una jerarquía formal con claves compuestas:

1. **`proyecto_habitacional`** (Conjunto):
   - `id = 1`
   - `nombre = 'Conjunto Residencial Los Pinos'`
   - `tipo_proyecto = 'MIXTO'`
   - `tipo_desarrollo = 'ETAPAS'`
   - `regimen_propiedad = 'PROPIEDAD_HORIZONTAL'`

2. **`etapa`**:
   - `id = 1`
   - `codigo = 'ET-01'`, `nombre = 'Etapa 1 - Los Pinos'`, `proyecto_habitacional_id = 1`

3. **`manzana`**:
   - `id = 1`, `codigo = 'MZN-A'`, `etapa_id = 1`, `etapa_proyecto_habitacional_id = 1`
   - `id = 2`, `codigo = 'MZN-B'`, `etapa_id = 1`, `etapa_proyecto_habitacional_id = 1`

4. **`bloque_torre`**:
   - `id = 1`, `codigo = 'TORRE-01'`, `manzana_id = 1`, `manzana_etapa_id = 1`, `manzana_etapa_proyecto_habitacional_id = 1`

5. **`piso_nivel`**:
   - `id = 1`, `numero_nivel = 1`, `bloque_torre_id = 1`, etc.

6. **`unidad_inmobiliaria`**:
   - Mapea las 4 viviendas existentes con sus códigos, área m² y alícuota en porcentaje (`2.50%`, `3.50%`, `5.00%`, `1.25%`).

7. **`persona`**:
   - Registra a los copropietarios e inquilinos existentes con identificación, nombres y correo.

8. **`titularidad`**:
   - Asocia a las personas como propietarios legítimos de las unidades con sus porcentajes (`100.00%`).

9. **`anexo`**:
   - Catálogo de parqueaderos y bodegas (`PARQ-01`, `BOD-01`).

10. **`area_comun`**:
    - Áreas comunales del conjunto (`Piscina Semi-Olímpica`, `Casa Comunal`).

### Tablas de Resguardo Histórico (`legacy_*`):
Debido a que el MER literal no incluye `ocupacion` ni `vehiculos`, se crean en `properties_db` las tablas:
- `legacy_occupancies`
- `legacy_vehicles`

De esta forma, **no se destruye ningún dato de censo vehicular ni contratos de arrendamiento**, garantizando continuidad operativa y cumplimiento de la auditoría.

