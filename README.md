# MIC-Complexivo-2026: Sistema de Gestión de Condominio y Lotes

<p align="center">
  <img src="https://img.shields.io/badge/Docker_Compose-Ready-2496ED?style=for-the-badge&logo=docker&logoColor=white" alt="Docker Compose" />
  <img src="https://img.shields.io/badge/Kong_Gateway-3.6-003459?style=for-the-badge&logo=kong&logoColor=white" alt="Kong 3.6" />
  <img src="https://img.shields.io/badge/React-19-61DAFB?style=for-the-badge&logo=react&logoColor=black" alt="React 19" />
  <img src="https://img.shields.io/badge/TypeScript-Vite_8-3178C6?style=for-the-badge&logo=typescript&logoColor=white" alt="TypeScript + Vite" />
</p>
<p align="center">
  <img src="https://img.shields.io/badge/NestJS-12-E0234E?style=flat-square&logo=nestjs&logoColor=white" alt="NestJS 12" />
  <img src="https://img.shields.io/badge/FastAPI-Python_3.12-009688?style=flat-square&logo=fastapi&logoColor=white" alt="FastAPI" />
  <img src="https://img.shields.io/badge/Spring_Boot-3.3.5_(Java_21)-6DB33F?style=flat-square&logo=springboot&logoColor=white" alt="Spring Boot" />
  <img src="https://img.shields.io/badge/.NET_8-C%23-512BD4?style=flat-square&logo=dotnet&logoColor=white" alt=".NET 8" />
  <img src="https://img.shields.io/badge/PostgreSQL-16-4169E1?style=flat-square&logo=postgresql&logoColor=white" alt="PostgreSQL 16" />
</p>

Plataforma integral de gestión residencial basada en **microservicios políglota**, **API Gateway (Kong)**, patrón **Database-per-Service** y **frontend web SPA en React**. Todo el stack compila, crea sus esquemas de base de datos, carga datos iniciales (*seeds*) y arranca con **un solo comando** usando Docker Desktop.

---

## Inicio Rápido (1 Comando)

### Único requisito
* **[Docker Desktop](https://www.docker.com/products/docker-desktop/)** instalado y en ejecución.  
  *(No necesitas instalar Node.js, Python, Java/Maven ni .NET en tu máquina: todo se compila dentro de Docker con builds multi-stage.)*

### Windows (PowerShell)
Desde la raíz del repositorio:

```powershell
powershell -ExecutionPolicy Bypass -File .\iniciar-todo.ps1
```

> Si tu sistema permite ejecutar scripts `.ps1`, también puedes correr directamente `.\iniciar-todo.ps1`.

### Linux / macOS / Git Bash (o alternativa directa con Docker)
```bash
docker compose -f "Arquitectura de Software/docker-compose.yml" up -d --build
```

### ¿Qué pasa la primera vez que lo levantas?
1. Descarga las imágenes base y compila los **4 microservicios** y el **frontend** (Nginx sirviendo el build de React).
2. Levanta las **4 bases PostgreSQL 16** y espera a que pasen su `healthcheck`.
3. Cada microservicio **crea automáticamente sus tablas/esquemas** y ejecuta sus **semillas (*seeds*) idempotentes** (no duplica datos si reinicias).
4. Inicia **Kong API Gateway** como punto único de entrada en `http://localhost:8000`.

### Accede a la aplicación
Abre **[http://localhost:5173](http://localhost:5173)** en tu navegador.

---

## Arquitectura del Sistema

```mermaid
flowchart TD
    subgraph Frontend_Layer ["Capa de Presentación"]
        Front["frontend-condominio-web (:5173)\nReact 19 + TypeScript + Vite + Nginx"]
    end

    subgraph Gateway_Layer ["Capa de Entrada Única"]
        Kong["Kong API Gateway 3.6 (:8000 / Admin :8001)\n- CORS Centralizado\n- Rate Limiting (/api/v1/auth)\n- Enrutamiento Inverso (DB-less)"]
    end

    subgraph Services_Layer ["Capa de Microservicios Políglota"]
        MS_USERS["ms-users-nestjs (:3001)\nAuth JWT, Roles, Usuarios\nNestJS 12 + TypeORM + Argon2"]
        MS_PROPS["ms-properties-fast-api (:8080)\nBloques, Lotes, Ocupación, Vehículos\nFastAPI + SQLAlchemy"]
        MS_FIN["ms-finances-springboot (:8082)\nAlícuotas, Pagos, Mora, Egresos\nJava 21 + Spring Boot 3 + JPA"]
        MS_MAINT["ms-maintenance-dotnet (:5000)\nIncidencias, Órdenes, Amenidades, Bitácora\n.NET 8 (C#) + EF Core"]
    end

    subgraph Data_Layer ["Capa de Datos (Database-per-Service)"]
        DB_USERS[("PostgreSQL 16 (:5433)\nuser_db")]
        DB_PROPS[("PostgreSQL 16 (:5434)\nproperties_db")]
        DB_FIN[("PostgreSQL 16 (:5435)\nfinances_db")]
        DB_MAINT[("PostgreSQL 16 (:5436)\nmaintenance_db")]
    end

    Front -->|Todas las peticiones a :8000| Kong
    Kong -->|/api/v1/auth, /users, /roles, /user-roles| MS_USERS
    Kong -->|/api/v1/blocks, /units, /occupancies, /vehicles| MS_PROPS
    Kong -->|/api/v1/finances, /alicuotas, /payments, /expenses| MS_FIN
    Kong -->|/api/v1/incidents, /work-orders, /amenities, /reservations, /daily-logs| MS_MAINT
    MS_USERS --> DB_USERS
    MS_PROPS --> DB_PROPS
    MS_FIN --> DB_FIN
    MS_MAINT --> DB_MAINT
    MS_PROPS -.->|Introspección Bearer /api/v1/auth/me| MS_USERS
```

---

## Mapa de Puertos y Servicios

| Componente | Tecnología | Puerto Host | Base de Datos | Health / URL de Prueba |
| :--- | :--- | :---: | :---: | :--- |
| **Frontend Web** | React 19 + TS + Vite + Nginx | `5173` | — | `http://localhost:5173` |
| **Kong API Gateway** | Kong 3.6 (DB-less) | `8000` | — | `http://localhost:8000/api/v1/finances/summary` |
| **Kong Admin API** | Kong Admin (solo localhost) | `8001` | — | `http://localhost:8001/status` |
| **ms-users-nestjs** | NestJS 12 + TypeORM | `3001` | `user_db` (`5433`) | `http://localhost:3001/api/v1/health` |
| **ms-properties-fast-api** | FastAPI + SQLAlchemy | `8080` | `properties_db` (`5434`) | `http://localhost:8080/health` |
| **ms-finances-springboot** | Spring Boot 3.3.5 (Java 21) | `8082` | `finances_db` (`5435`) | `http://localhost:8082/api/v1/finances/summary` |
| **ms-maintenance-dotnet** | ASP.NET Core 8 (C#) + EF Core | `5000` | `maintenance_db` (`5436`) | `http://localhost:5000/` |

---

## Credenciales de Prueba

Todos los usuarios de prueba se crean automáticamente en el primer arranque con la contraseña: **`ClaveSegura2026!`**

| Rol | Usuario | Correo | Vistas / Alcance principal |
| :--- | :--- | :--- | :--- |
| **ADMIN** | `jperez` | `jperez@example.com` | Acceso total: Unidades/Lotes, Finanzas, Incidencias, Amenidades, Ocupación y Vehículos. |
| **OPERADOR** | `amendoza` | `amendoza@example.com` | Gestión operativa: Incidencias, Amenidades/Reservas, Ocupación y control de Garita/Vehículos. |
| **CLIENTE** | `mgomez` | `mgomez@example.com` | Portal de Residente (`/resident`): consulta de vivienda, alícuotas, incidencias, reservas y vehículos. |
| **CLIENTE** | `lcastro` | `lcastro@example.com` | Portal de Residente (`/resident`). |

---

## Esquemas y Datos Iniciales (Seeds)

Al iniciar por primera vez sobre volúmenes vacíos, cada microservicio crea su esquema y carga datos de ejemplo de forma idempotente:

| Microservicio | Creación de Esquema | Siembra Automática |
| :--- | :--- | :--- |
| `ms-users-nestjs` | TypeORM `synchronize: true` | `node dist/database/seed.js` al iniciar el contenedor (3 roles, 8 usuarios). |
| `ms-properties-fast-api` | SQLAlchemy `Base.metadata.create_all()` | `seed_database()` con `ENABLE_SEED=true` (3 bloques, 4 unidades, 3 ocupaciones, 2 vehículos). |
| `ms-finances-springboot` | Hibernate `ddl-auto: update` | `DataInitializer` con `ENABLE_SEED=true` (4 alícuotas, 2 comprobantes, 3 egresos). |
| `ms-maintenance-dotnet` | EF Core `EnsureCreated()` | `DbInitializer` con `AppConfig__EnableSeed=true` (3 incidencias, 3 amenidades, 2 reservas, 2 OTs, 1 bitácora). |

---

## Estructura del Repositorio

```text
MIC-Complexivo-2026/
├── iniciar-todo.ps1                      # Script único de arranque (Docker Compose + build)
├── README.md
├── Arquitectura de Software/
│   ├── docker-compose.yml                # Orquestación completa (10 contenedores + 4 volúmenes)
│   ├── api-gateway-kong/                 # Configuración declarativa kong.yml
│   ├── frontend-condominio-web/          # React 19 + TS + Vite + Tailwind/Bootstrap + Nginx
│   ├── ms-users-nestjs/                  # Microservicio de Usuarios, Roles y Auth JWT
│   ├── ms-properties-fast-api/           # Microservicio de Bloques, Lotes, Ocupación y Vehículos
│   ├── ms-finances-springboot/           # Microservicio Financiero (Alícuotas, Pagos, Egresos)
│   └── ms-maintenance-dotnet/            # Microservicio de Incidencias, Amenidades y Bitácora
├── Construccion y Evolucion de Software/ # Documentación: SRS, Procesos, HU, MER, Arquitectura
├── Ingenieria de Usabilidad/             # Espacio para entregables de usabilidad
└── Pruebas de Software/                  # Espacio para entregables de QA
```

---

## Comandos Útiles y Solución de Problemas

### Ver estado y logs
```powershell
docker compose -f "Arquitectura de Software\docker-compose.yml" ps
docker compose -f "Arquitectura de Software\docker-compose.yml" logs -f kong-gateway
```

### Detener todo el stack
```powershell
docker compose -f "Arquitectura de Software\docker-compose.yml" down
```

### Reiniciar bases de datos desde cero (re-crear esquemas y seeds)
```powershell
docker compose -f "Arquitectura de Software\docker-compose.yml" down -v
docker compose -f "Arquitectura de Software\docker-compose.yml" up -d --build
```

### Problemas frecuentes
* **`Bind for 0.0.0.0:8000 failed: port is already allocated`:**  
  Otro proceso o contenedor en tu máquina está usando el puerto `8000`. Detén ese servicio (por ejemplo, `docker ps` para identificarlo) y luego recrea Kong:
  ```powershell
  docker compose -f "Arquitectura de Software\docker-compose.yml" up -d --force-recreate kong-gateway
  ```
* **Aviso en consola del navegador `[GSI_LOGGER]: Parameter client_id is not set correctly`:**  
  Es normal si no configuraste `VITE_GOOGLE_CLIENT_ID` para el botón de Google OAuth. No afecta el inicio de sesión con usuario/contraseña. Para habilitarlo, pasa la variable de entorno antes de compilar.
* **PowerShell bloquea `.\iniciar-todo.ps1`:**  
  Ejecútalo con `powershell -ExecutionPolicy Bypass -File .\iniciar-todo.ps1`.

---

## Notas de Seguridad y Alcance

Implementado actualmente:
* Contraseñas cifradas con **Argon2id** en `ms-users-nestjs`.
* **Revocación inmediata de JWT** mediante `token_version` al ejecutar `POST /api/v1/auth/logout`.
* **Introspección de Bearer Token + RBAC** en `ms-properties-fast-api` consultando en tiempo real `/api/v1/auth/me`.
* **Rate Limiting** en Kong Gateway para `/api/v1/auth` (60 req/min).

> **Nota técnica para despliegue fuera de entorno local:** Este repositorio está pensado para evaluación académica en local. Si se lleva a producción, se recomienda mover los secretos de `docker-compose.yml` a un archivo `.env`, agregar validación JWT/RBAC en `ms-finances-springboot` y `ms-maintenance-dotnet`, evitar persistir el JWT en `sessionStorage` del frontend y restringir las políticas CORS abiertas en esos dos servicios.
