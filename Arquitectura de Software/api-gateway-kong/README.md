# Kong API Gateway (Modo DB-less Declarativo)

Puerta de enlace unificada del sistema de condominios y lotizaciones basada en **Kong Gateway 3.6**.

---

## 1. Responsabilidades del Gateway

1. **Punto de Entrada Único:** El Frontend solo se comunica con `http://localhost:8000`.
2. **Enrutamiento Inverso:**
   * `/api/v1/auth/*` ➔ `ms-users-nestjs:3001`
   * `/api/v1/users/*` ➔ `ms-users-nestjs:3001`
   * `/api/v1/roles/*` ➔ `ms-users-nestjs:3001`
   * `/api/v1/blocks/*` ➔ `ms-properties-fast-api:8080`
   * `/api/v1/units/*` ➔ `ms-properties-fast-api:8080`
   * `/api/v1/occupancies/*` ➔ `ms-properties-fast-api:8080`
   * `/api/v1/vehicles/*` ➔ `ms-properties-fast-api:8080`
3. **CORS Centralizado:** Permite peticiones de `http://localhost:5173` con credenciales y headers `Authorization`.
4. **Protección Rate Limiting:** Limita peticiones excesivas en `/api/v1/auth` a 30 req/min por IP.

---

## 2. Puesta en Marcha con Docker

```powershell
cd "Arquitectura de Software\api-gateway-kong"
docker compose up -d
```

### Puertos Expuestos:
* **Proxy de API (Tráfico Frontend):** `http://localhost:8000`
* **Admin API:** `http://localhost:8001`

