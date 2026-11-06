Write-Host "==========================================================" -ForegroundColor Cyan
Write-Host "  MIC-Complexivo-2026: Iniciando Todos los Microservicios " -ForegroundColor Cyan
Write-Host "==========================================================" -ForegroundColor Cyan

Set-Location "$PSScriptRoot\Arquitectura de Software"
docker compose up -d

Set-Location "$PSScriptRoot"

Write-Host "`n==========================================================" -ForegroundColor Green
Write-Host "  TODO EL BACKEND POLIGLOTA Y GATEWAY ESTA ACTIVO!        " -ForegroundColor Green
Write-Host "  - Kong API Gateway:        http://localhost:8000        " -ForegroundColor Green
Write-Host "  - Kong Admin API:          http://localhost:8001        " -ForegroundColor Green
Write-Host "  - MS Usuarios (NestJS):    http://localhost:3001 (DB 5433)" -ForegroundColor Green
Write-Host "  - MS Propiedades (FastAPI): http://localhost:8080 (DB 5434)" -ForegroundColor Green
Write-Host "  - MS Finanzas (Spring Boot): http://localhost:8082 (DB 5435)" -ForegroundColor Green
Write-Host "  - MS Mantenimiento (.NET): http://localhost:5000 (DB 5436)" -ForegroundColor Green
Write-Host "==========================================================" -ForegroundColor Green
Write-Host "`nPara iniciar el Frontend solo ejecuta en tu terminal:" -ForegroundColor Yellow
Write-Host "cd 'Arquitectura de Software\frontend-condominio-web'; npm run dev" -ForegroundColor White
