# Reglas de Negocio: Codificación Secuencial y Jerarquía Inmobiliaria

Este documento define las reglas de negocio obligatorias para la estructura jerárquica, codificación estandarizada y registro masivo dentro del microservicio `ms-properties-fast-api` y el frontend `frontend-condominio-web`.

## 1. RN-COD-01 — Formato Estándar de Codificación

Toda nueva entidad inmobiliaria creada en un conjunto habitacional debe seguir el formato de prefijo de tres letras, guion y tres dígitos numéricos con ceros a la izquierda (`PREFIJO-000`):

| Entidad | Tipo en sistema | Formato | Expresión regular | Ejemplo |
| :--- | :--- | :--- | :--- | :--- |
| Etapa | `ETAPA` | `ETP-000` | `^ETP-[0-9]{3}$` | `ETP-001`, `ETP-002` |
| Manzana | `MANZANA` | `MZN-000` | `^MZN-[0-9]{3}$` | `MZN-001`, `MZN-002` |
| Bloque / Torre | `BLOQUE` | `BLQ-000` | `^BLQ-[0-9]{3}$` | `BLQ-001`, `BLQ-002` |
| Piso / Nivel | `PISO` | `PIS-000` | `^PIS-[0-9]{3}$` | `PIS-001`, `PIS-002` |
| Casa | `CASA` | `CAS-000` | `^CAS-[0-9]{3}$` | `CAS-001`, `CAS-002` |
| Departamento | `DEPARTAMENTO` | `DEP-000` | `^DEP-[0-9]{3}$` | `DEP-001`, `DEP-002` |

> Los registros heredados o de demostración anteriores a la entrada en vigencia de esta regla se conservan sin alteración para preservar su trazabilidad histórica.

## 2. RN-COD-02 — Generación Secuencial Automática

- Al ingresar una **Etapa**, el sistema propone y asigna automáticamente `ETP-001` si no existen etapas previas, o el siguiente número secuencial disponible (`ETP-002`, `ETP-003`, ...), junto con el nombre sugerido `Etapa N`.
- Al ingresar una **Manzana**, el usuario debe seleccionar previamente la **Etapa** padre; el código `MZN-NNN` y el nombre `Manzana N` se asignan automáticamente de forma secuencial.
- Al ingresar un **Bloque**, se selecciona **Etapa → Manzana** y se genera secuencialmente `BLQ-NNN` (`Bloque N`).
- Al ingresar un **Piso**, se selecciona **Bloque** y se genera secuencialmente `PIS-NNN` junto con el siguiente número de nivel del bloque (`Nivel 1`, `Nivel 2`, ...).
- Al ingresar una **Casa** (individual o masiva), se selecciona **Etapa → Manzana** y se asigna secuencialmente `CAS-NNN`.
- Al ingresar un **Departamento**, se selecciona **Etapa → Manzana → Bloque → Piso** y se asigna secuencialmente `DEP-NNN`.

## 3. RN-JER-01 — Jerarquía Inmobiliaria Estricta

```text
CONJUNTO HABITACIONAL (1)
 └── ETAPA [ETP-000] (N)
      └── MANZANA [MZN-000] (N)
           ├── (Rama Horizontal) CASA [CAS-000] (N)
           └── (Rama Vertical)   BLOQUE [BLQ-000] (N)
                                  └── PISO [PIS-000] (N)
                                       └── DEPARTAMENTO [DEP-000] (N)
```

- Una `ETAPA` no puede tener sector padre.
- Una `MANZANA` requiere obligatoriamente una `ETAPA` como padre.
- Un `BLOQUE` requiere obligatoriamente una `MANZANA` como padre.
- Un `PISO` requiere obligatoriamente un `BLOQUE` como padre.
- Una `CASA` con sector asignado debe pertenecer a una `MANZANA`.
- Un `DEPARTAMENTO` con sector asignado debe pertenecer a un `PISO` (de un `BLOQUE`).

## 4. RN-JER-02 — Exclusividad en Manzana (XOR: Bloques vs. Casas)

- Una **Manzana** puede contener **o bien Bloques o bien Casas**, pero **nunca ambos al mismo tiempo**.
- Si una manzana ya posee al menos una `CASA` activa, el sistema impide registrar un `BLOQUE` en ella (`HTTP 409 Conflict`).
- Si una manzana ya posee al menos un `BLOQUE`, el sistema impide registrar o asignar `CASA`s directamente en ella (`HTTP 409 Conflict`).

## 5. RN-JER-03 — Relación Bloque → Pisos (1:N)

- Un `BLOQUE` puede tener múltiples `PISO`s (`PIS-001`, `PIS-002`, ...).
- Dentro de un mismo bloque, el `numero_nivel` (1, 2, 3, ...) es único.
- Cada piso puede alojar múltiples unidades tipo `DEPARTAMENTO` (`DEP-001`, `DEP-002`, ...).

## 6. RN-MAS-01 — Registro Masivo de Casas en Manzana

- En una `MANZANA` sin bloques, el administrador puede registrar de forma masiva entre `1` y `200` casas en una sola operación atómica (`POST /api/v1/catastro/viviendas/masivo`).
- El sistema genera automáticamente los códigos secuenciales `CAS-NNN` consecutivos a partir del último existente en el conjunto.
- Se valida de forma atómica la exclusividad de la manzana (RN-JER-02) y que la suma acumulada de alícuotas activas del conjunto no supere el `100%`.
