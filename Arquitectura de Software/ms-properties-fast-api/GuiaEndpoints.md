# Guía de Endpoints — ms-properties-fast-api

Microservicio encargado de la **Gestión de Inmuebles, Lotes, Vivienda, Ocupación y Censo Vehicular (Módulo 9)**.

* **URL base:** `http://127.0.0.1:8000`
* **Prefijo API:** `http://127.0.0.1:8000/api/v1`
* **Swagger UI:** `http://127.0.0.1:8000/docs`
* **ReDoc:** `http://127.0.0.1:8000/redoc`

---

## 1. Tabla de Endpoints

| Método | Endpoint | Descripción | Rol Requerido |
|:---|:---|:---|:---|
| `GET` | `/health` | Estado del microservicio | Público |
| `POST` | `/api/v1/blocks` | Registrar manzana o torre | `ADMIN`, `OPERADOR` |
| `GET` | `/api/v1/blocks` | Listar manzanas y torres | `ADMIN`, `OPERADOR`, `CLIENTE` |
| `GET` | `/api/v1/blocks/{id}` | Consultar manzana/torre por ID | `ADMIN`, `OPERADOR`, `CLIENTE` |
| `PATCH` | `/api/v1/blocks/{id}` | Actualizar datos de manzana/torre | `ADMIN`, `OPERADOR` |
| `DELETE` | `/api/v1/blocks/{id}` | Baja lógica de manzana/torre | `ADMIN` |
| `POST` | `/api/v1/units` | Registrar lote o unidad habitacional (RF-36) | `ADMIN`, `OPERADOR` |
| `GET` | `/api/v1/units` | Listar lotes/unidades (filtros: manzana, tipo, propietario) | `ADMIN`, `OPERADOR`, `CLIENTE` |
| `GET` | `/api/v1/units/{id}` | Consultar lote/unidad por ID con datos de manzana | `ADMIN`, `OPERADOR`, `CLIENTE` |
| `GET` | `/api/v1/units/by-catastro/{catastro}` | Consultar predio por código catastral | `ADMIN`, `OPERADOR`, `CLIENTE` |
| `PATCH` | `/api/v1/units/{id}` | Modificar datos de lote, m2 o alícuota | `ADMIN`, `OPERADOR` |
| `DELETE` | `/api/v1/units/{id}` | Baja lógica de lote/unidad | `ADMIN` |
| `POST` | `/api/v1/occupancies` | Registrar estado o contrato de alquiler (RF-37) | `ADMIN`, `OPERADOR` |
| `GET` | `/api/v1/occupancies` | Listar ocupaciones y contratos vigentes | `ADMIN`, `OPERADOR`, `CLIENTE` |
| `GET` | `/api/v1/occupancies/{id}` | Consultar ocupación por ID | `ADMIN`, `OPERADOR`, `CLIENTE` |
| `GET` | `/api/v1/occupancies/by-unit/{unit_id}` | Consultar ocupaciones de una unidad | `ADMIN`, `OPERADOR`, `CLIENTE` |
| `PATCH` | `/api/v1/occupancies/{id}` | Actualizar contrato de alquiler | `ADMIN`, `OPERADOR` |
| `DELETE` | `/api/v1/occupancies/{id}` | Finalizar contrato de ocupación | `ADMIN` |
| `POST` | `/api/v1/vehicles` | Registrar vehículo en censo (RF-38) | `ADMIN`, `OPERADOR`, `CLIENTE` |
| `GET` | `/api/v1/vehicles` | Listar censo de vehículos | `ADMIN`, `OPERADOR`, `CLIENTE` |
| `GET` | `/api/v1/vehicles/{id}` | Consultar vehículo por ID | `ADMIN`, `OPERADOR`, `CLIENTE` |
| `GET` | `/api/v1/vehicles/by-unit/{unit_id}` | Consultar vehículos por lote/unidad | `ADMIN`, `OPERADOR`, `CLIENTE` |
| `GET` | `/api/v1/vehicles/by-placa/{placa}` | Buscar vehículo por placa (Garita) | `ADMIN`, `OPERADOR`, `CLIENTE` |
| `GET` | `/api/v1/vehicles/by-tag/{tag}` | Validar acceso por tag de garita (Garita) | `ADMIN`, `OPERADOR`, `CLIENTE` |
| `PATCH` | `/api/v1/vehicles/{id}` | Actualizar vehículo o tag de garita | `ADMIN`, `OPERADOR`, `CLIENTE` |
| `DELETE` | `/api/v1/vehicles/{id}` | Dar de baja vehículo del censo | `ADMIN`, `OPERADOR`, `CLIENTE` |

---

## 2. Ejemplos de Peticiones

### A. Autenticación Requerida
Todas las llamadas a la API requieren el header HTTP `Authorization`:
```http
Authorization: Bearer <TOKEN_JWT_OBTENIDO_EN_MS_USERS>
```

### B. Registrar Manzana / Torre
```http
POST /api/v1/blocks
Content-Type: application/json
Authorization: Bearer <TOKEN>

{
  "codigo": "MZN-C",
  "nombre": "Manzana C - Sector Bosque",
  "tipo": "MANZANA",
  "descripcion": "Lotes campestres con áreas verdes",
  "estado": true
}
```

### C. Registrar Inmueble / Lote (RF-36)
```http
POST /api/v1/units
Content-Type: application/json
Authorization: Bearer <TOKEN>

{
  "block_id": "UUID-DE-LA-MANZANA",
  "numero_unidad": "LOTE-C05",
  "codigo_catastral": "CAT-2026-C05",
  "tipo_lote": "TERRENO_VACIO",
  "area_m2": 320.50,
  "alicuota_coeficiente": 0.0320,
  "parqueaderos": 2,
  "bodegas": 0,
  "estado": true
}
```

### D. Registrar Ocupación / Contrato de Alquiler (RF-37)
```http
POST /api/v1/occupancies
Content-Type: application/json
Authorization: Bearer <TOKEN>

{
  "unit_id": "UUID-DE-LA-UNIDAD",
  "estado_vivienda": "ARRENDATARIO",
  "inquilino_nombre": "Mario Fernando Rosero",
  "inquilino_identificacion": "1719876543",
  "inquilino_telefono": "0987654321",
  "contrato_inicio": "2026-02-01",
  "contrato_fin": "2027-01-31",
  "monto_garantia": 600.00,
  "monto_alquiler": 300.00,
  "vigente": true
}
```

### E. Registrar Vehículo en Censo (RF-38)
```http
POST /api/v1/vehicles
Content-Type: application/json
Authorization: Bearer <TOKEN>

{
  "unit_id": "UUID-DE-LA-UNIDAD",
  "placa": "PDF-5421",
  "marca": "Kia",
  "modelo": "Sportage",
  "color": "Plata",
  "tag_garita": "TAG-GARITA-C05",
  "es_residente_principal": true,
  "activo": true
}
```
