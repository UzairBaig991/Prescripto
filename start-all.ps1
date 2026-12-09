# One-click launcher for Prescripto (Backend + Patient Frontend + Admin/Doctor Portal)
$root = Split-Path -Parent $MyInvocation.MyCommand.Path

Write-Host "Starting Prescripto Backend API (port 4000)..." -ForegroundColor Cyan
Start-Process powershell -ArgumentList "-NoExit", "-Command", "Set-Location '$root\backend'; npm run server"

Write-Host "Starting Prescripto Patient Website (port 5173)..." -ForegroundColor Green
Start-Process powershell -ArgumentList "-NoExit", "-Command", "Set-Location '$root\frontend'; npm run dev"

Write-Host "Starting Prescripto Admin & Doctor Portal (port 5174)..." -ForegroundColor Yellow
Start-Process powershell -ArgumentList "-NoExit", "-Command", "Set-Location '$root\admin'; npm run dev -- --port 5174"

Write-Host ""
Write-Host "All 3 services launched!" -ForegroundColor White
Write-Host "  Patient Website:      http://localhost:5173"
Write-Host "  Admin & Doctor Portal: http://localhost:5174"
Write-Host "  Backend API Health:   http://localhost:4000/health"
