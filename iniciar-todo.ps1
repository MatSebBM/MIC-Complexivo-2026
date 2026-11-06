Write-Host "==========================================================" -ForegroundColor Cyan
Write-Host "  MIC-Complexivo-2026: Iniciando Todos los Microservicios " -ForegroundColor Cyan
Write-Host "==========================================================" -ForegroundColor Cyan

Set-Location "$PSScriptRoot\Arquitectura de Software"
docker compose up -d

Set-Location "$PSScriptRoot"

Write-Host "`n==========================================================" -ForegroundColor Green
Write-Host "  TODO EL BACKEND Y GATEWAY EN DOCKER ESTA ACTIVO!        " -ForegroundColor Green
Write-Host "  - Kong API Gateway Proxy: http://localhost:8000         " -ForegroundColor Green
Write-Host "  - Kong Admin API:         http://localhost:8001         " -ForegroundColor Green
Write-Host "  - Microservicio Usuarios: http://localhost:3001         " -ForegroundColor Green
Write-Host "  - Microservicio Propiedades: http://localhost:8080      " -ForegroundColor Green
Write-Host "  - DB Users (Docker):      127.0.0.1:5433                " -ForegroundColor Green
Write-Host "  - DB Properties (Docker): 127.0.0.1:5434                " -ForegroundColor Green
Write-Host "==========================================================" -ForegroundColor Green
Write-Host "`nPara iniciar el Frontend solo ejecuta en tu terminal:" -ForegroundColor Yellow
Write-Host "cd 'Arquitectura de Software\frontend-condominio-web'; npm run dev" -ForegroundColor White
