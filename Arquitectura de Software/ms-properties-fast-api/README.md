# Microservicio de Inmuebles y Vivienda (ms-properties-fast-api)

Microservicio desarrollado con **FastAPI + SQLAlchemy + PostgreSQL (Docker)** para la administración del **Módulo 9 — Vivienda e Inmuebles** en el sistema de gestión de condominios y lotizaciones.

---

## 1. Requerimientos Funcionales Implementados

* **RF-36: Catálogo de Inmuebles por Vivienda / Lotes:**
  * CRUD de Manzanas y Torres (`BlockSector`).
  * CRUD de Unidades habitacionales y Lotes de terreno (`HousingUnit`) con superficie en $m^2$, coeficiente de alícuota para cobro de expensas, parqueaderos, bodegas y código catastral único.
* **RF-37: Control de Ocupación e Inquilinos:**
  * Estados de vivienda: `PROPIETARIO`, `ARRENDATARIO`, `DESOCUPADO`, `EN_CONSTRUCCION`.
  * Registro de contratos de arrendamiento vigentes, fechas de inicio/fin, montos de garantía y alquiler.
* **RF-38: Censo de Vehículos:**
  * Registro de vehículos asignados a cada lote/unidad habitacional (placa, marca, modelo, color).
  * Control de acceso para garita de seguridad con asignación de códigos y tags de garita / RFID.

---

## 2. Requisitos Previos

* **Python 3.12+**
* **Docker Desktop** (en ejecución)

---

## 3. Instrucciones de Despliegue con Docker

### Paso 1: Levantar la Base de Datos en Docker
Desde la carpeta del microservicio:
```powershell
docker compose up -d
```
*(Inicia el contenedor `properties-postgres` con PostgreSQL 16 expuesto en el puerto `127.0.0.1:5434`)*.

### Paso 2: Activar Entorno Virtual e Instalar Dependencias
```powershell
# Si aún no existe el entorno virtual:
python -m venv .venv

# Activar el entorno virtual:
.\.venv\Scripts\Activate.ps1

# Instalar dependencias:
pip install -r requirements.txt
```

### Paso 3: Iniciar el Microservicio
```powershell
uvicorn app.main:app --host 127.0.0.1 --port 8000 --reload
```

---

## 4. URLs y Documentación Interactiva

* **Health Check:** [http://127.0.0.1:8000/health](http://127.0.0.1:8000/health)
* **Documentación Swagger UI:** [http://127.0.0.1:8000/docs](http://127.0.0.1:8000/docs)
* **Documentación ReDoc:** [http://127.0.0.1:8000/redoc](http://127.0.0.1:8000/redoc)

---

## 5. Seguridad e Integración con `ms-users-nestjs`

Todas las operaciones protegidas requieren el token JWT emitido por el servicio de autenticación:
```http
Authorization: Bearer <TOKEN_JWT>
```

* `ADMIN`: Control total de catálogo, manzanas, lotes, ocupación y bajas lógicas.
* `OPERADOR`: Registro y modificación de lotes, contratos y vehículos.
* `CLIENTE`: Consulta de catálogo, detalle de su lote asignado y sus vehículos registrados.
