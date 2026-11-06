Write-Host "==========================================================" -ForegroundColor Cyan
Write-Host "  MIC-Complexivo-2026: Iniciando Infraestructura Docker   " -ForegroundColor Cyan
Write-Host "==========================================================" -ForegroundColor Cyan

# 1. Base de datos de Propiedades (PostgreSQL :5434)
Write-Host "`n[1/3] Iniciando PostgreSQL para Propiedades (:5434)..." -ForegroundColor Yellow
Set-Location "$PSScriptRoot\Arquitectura de Software\ms-properties-fast-api"
docker compose up -d

# 2. Base de datos de Usuarios (PostgreSQL :5433)
Write-Host "`n[2/3] Iniciando PostgreSQL para Usuarios (:5433)..." -ForegroundColor Yellow
Set-Location "$PSScriptRoot\Arquitectura de Software\ms-users-nestjs"
docker compose up -d

# 3. Kong API Gateway (:8000 y :8001)
Write-Host "`n[3/3] Iniciando Kong API Gateway (:8000)..." -ForegroundColor Yellow
Set-Location "$PSScriptRoot\Arquitectura de Software\api-gateway-kong"
docker compose up -d

Set-Location "$PSScriptRoot"

Write-Host "`n==========================================================" -ForegroundColor Green
Write-Host "  Contenedores iniciados correctamente!                   " -ForegroundColor Green
Write-Host "  - Kong API Gateway Proxy: http://localhost:8000         " -ForegroundColor Green
Write-Host "  - Kong Admin API:         http://localhost:8001         " -ForegroundColor Green
Write-Host "  - DB Users (Docker):      127.0.0.1:5433                " -ForegroundColor Green
Write-Host "  - DB Properties (Docker): 127.0.0.1:5434                " -ForegroundColor Green
Write-Host "==========================================================" -ForegroundColor Green
Write-Host "`nSiguientes pasos:"
Write-Host "1. En una terminal: cd 'Arquitectura de Software\ms-users-nestjs'; npm run start:dev"
Write-Host "2. En otra terminal: cd 'Arquitectura de Software\ms-properties-fast-api'; .\.venv\Scripts\python -m uvicorn app.main:app --port 8080 --reload"
Write-Host "3. En otra terminal: cd 'Arquitectura de Software\frontend-condominio-web'; npm run dev"

