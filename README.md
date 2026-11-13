# MIC-Complexivo-2026: Sistema de Gestión de Condominio y Lotes

Plataforma integral basada en **Microservicios, API Gateway y Frontend Web**, desarrollada para el examen complexivo de Arquitectura de Software.

---

## 1. Arquitectura del Sistema

```mermaid
flowchart TD
    subgraph Frontend_Layer ["Capa de Presentación"]
        Front["Frontend Web (React 19 + TypeScript + Vite)\nhttp://localhost:5173\nTokens seguros en memoria (Anti-XSS)"]
    end

    subgraph Gateway_Layer ["Capa de Entrada Única"]
        Kong["Kong API Gateway (Docker :8000)\n- CORS Centralizado\n- Rate Limiting (/auth/login)\n- Ruteo Inverso Dinámico"]
    end

    subgraph Services_Layer ["Capa de Microservicios"]
        MS_USERS["ms-users-nestjs (:3001)\nAuth, Roles, Usuarios\nNestJS + TypeORM"]
        MS_PROPS["ms-properties-fast-api (:8080)\nInmuebles, Lotes, Ocupación, Vehículos\nFastAPI + SQLAlchemy"]
    end

    subgraph Data_Layer ["Capa de Datos (Docker)"]
        DB_USERS[("PostgreSQL Users\n(:5433)\nuser_db")]
        DB_PROPS[("PostgreSQL Properties\n(:5434)\nproperties_db")]
    end

    Front -->|Peticiones unificadas a :8000| Kong
    Kong -->|/api/v1/auth & /api/v1/users| MS_USERS
    Kong -->|/api/v1/blocks, /units, /occupancies, /vehicles| MS_PROPS
    MS_USERS --> DB_USERS
    MS_PROPS --> DB_PROPS
    MS_PROPS -.->|Introspección Bearer Token /auth/me| MS_USERS
```

---

## 2. Mapa de Puertos y Servicios

| Componente | Tecnología | Puerto Local | Descripción |
|:---|:---|:---|:---|
| **Frontend Web** | React 19 + TypeScript + Tailwind | `5173` | Portal de residentes y panel de administración |
| **Kong API Gateway** | Kong 3.6 (DB-less) | `8000` | Punto de entrada público unificado |
| **Kong Admin API** | Kong Gateway Admin | `8001` | Administración e inspección de rutas |
| **ms-users-nestjs** | NestJS + TypeORM + PostgreSQL | `3001` | Autenticación JWT, RBAC y gestión de usuarios |
| **DB Users** | PostgreSQL 18 (Docker) | `5433` | Base de datos `user_db` |
| **ms-properties-fast-api** | FastAPI + SQLAlchemy + PostgreSQL | `8080` | Módulo 9: Lotes (RF-36), Ocupación (RF-37) y Vehículos (RF-38) |
| **DB Properties** | PostgreSQL 16 (Docker) | `5434` | Base de datos `properties_db` |

---

## 3. Guía de Puesta en Marcha Rápida

### Requisitos Previos
* **Docker Desktop** (iniciado y en ejecución).
* **Node.js 20+** y **Python 3.12+**.

### Paso 1: Iniciar Bases de Datos y Kong Gateway (Docker)
Puedes ejecutar el script automatizado en PowerShell:
```powershell
.\iniciar-todo.ps1
```
O iniciar cada contenedor manualmente:
```powershell
# 1. Base de datos de Propiedades
cd "Arquitectura de Software\ms-properties-fast-api"
docker compose up -d

# 2. Base de datos de Usuarios
cd "..\ms-users-nestjs"
docker compose up -d

# 3. Kong API Gateway
cd "..\api-gateway-kong"
docker compose up -d
```

### Paso 2: Iniciar los Microservicios

**Terminal 1 — Microservicio de Usuarios (NestJS):**
```powershell
cd "Arquitectura de Software\ms-users-nestjs"
npm install
npm run seed     # Siembra roles y usuarios de prueba
npm run start:dev
```

**Terminal 2 — Microservicio de Propiedades (FastAPI):**
```powershell
cd "Arquitectura de Software\ms-properties-fast-api"
.\.venv\Scripts\Activate.ps1
pip install -r requirements.txt
python -m uvicorn app.main:app --port 8080 --reload
```

**Terminal 3 — Frontend Web (React + Vite):**
```powershell
cd "Arquitectura de Software\frontend-condominio-web"
npm install
npm run dev
```

Acceder en el navegador a: **[http://localhost:5173](http://localhost:5173)**

---

## 4. Credenciales de Prueba para Evaluación

Estas cuentas están destinadas únicamente al entorno de desarrollo y evaluación. El formulario de inicio de sesión acepta el usuario o el correo electrónico como identificador. La contraseña de prueba es la misma para todas:

`ClaveSegura2026!`

| Rol en la interfaz | Usuario | Correo |
|:---|:---|:---|
| **Administrador** | `msbm919` | `msbm919@gmail.com` |
| **Presidente** | `mgomez` | `mgomez@example.com` |
| **Secretario** | `cvega` | `cvega@example.com` |
| **Tesorero** | `amendoza` | `amendoza@example.com` |
| **Residente** | `lcastro` | `lcastro@example.com` |

También existen otros administradores sembrados para pruebas: `jordanoguaman`, `mcreamer` y `jperez`, todos con la misma contraseña.

Las cuentas se definen en [`seed.ts`](Arquitectura%20de%20Software/ms-users-nestjs/src/database/seed.ts). No reutilizar estas credenciales en producción; deben reemplazarse por usuarios y contraseñas administrados de forma segura.

---

## 5. Medidas de Seguridad Implementadas

1. **Tokens en Memoria Viva (Anti-XSS):** El frontend no expone el JWT en `localStorage`, evitando la extracción de credenciales mediante inyección de scripts maliciosos.
2. **Introspección y Firma Criptográfica:** Todo acceso a `ms-properties` valida la firma y vigencia del token contra `ms-users-nestjs` en tiempo real.
3. **Invalidación Inmediata de Sesiones (`token_version`):** Al cerrar sesión (`/auth/logout`), la versión del token se incrementa en base de datos, revocando el JWT de inmediato aunque su tiempo de expiración no haya terminado.
4. **Protección Anti-Fuerza Bruta en Gateway:** Kong limita las peticiones en `/api/v1/auth/login` mediante el plugin `rate-limiting`.
