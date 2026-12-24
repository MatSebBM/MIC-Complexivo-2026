Write-Host "==========================================================" -ForegroundColor Cyan
Write-Host "  MIC-Complexivo-2026: Iniciando Todo el Proyecto         " -ForegroundColor Cyan
Write-Host "==========================================================" -ForegroundColor Cyan

Set-Location "$PSScriptRoot\Arquitectura de Software"
docker compose up -d --build

if ($LASTEXITCODE -ne 0) {
    Write-Host "`n[ERROR] Fallo al levantar los contenedores. Verifica que Docker Desktop este iniciado." -ForegroundColor Red
    Set-Location "$PSScriptRoot"
    exit $LASTEXITCODE
}

Set-Location "$PSScriptRoot"

Write-Host "`n==========================================================" -ForegroundColor Green
Write-Host "  TODO EL STACK (FRONTEND, GATEWAY, BACKEND Y DBs) ACTIVO " -ForegroundColor Green
Write-Host "  - Frontend Web (React):     http://localhost:5173       " -ForegroundColor Green
Write-Host "  - Kong API Gateway:         http://localhost:8000       " -ForegroundColor Green
Write-Host "  - Kong Admin API:           http://localhost:8001       " -ForegroundColor Green
Write-Host "  - MS Usuarios (NestJS):     http://localhost:3001 (DB 5433)" -ForegroundColor Green
Write-Host "  - MS Propiedades (FastAPI): http://localhost:8080 (DB 5434)" -ForegroundColor Green
Write-Host "  - MS Finanzas (Spring Boot):http://localhost:8082 (DB 5435)" -ForegroundColor Green
Write-Host "  - MS Mantenimiento (.NET):  http://localhost:5000 (DB 5436)" -ForegroundColor Green
Write-Host "==========================================================" -ForegroundColor Green
Write-Host "`nNota: Las tablas/esquemas y semillas (seeds) se crean automaticamente la primera vez." -ForegroundColor Yellow
