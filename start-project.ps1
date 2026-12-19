$ErrorActionPreference = "Stop"
$RootDir = $PSScriptRoot
$EnvFile = Join-Path $RootDir "backend\.env"
$VenvPython = Join-Path $RootDir "backend\.venv\Scripts\python.exe"

if (-not (Test-Path $EnvFile)) {
    Write-Error "Missing backend\.env. Copy backend\.env.example to backend\.env and configure MySQL credentials."
}
if (-not (Test-Path $VenvPython)) {
    Write-Error "Python virtual environment not found at $VenvPython."
}

Write-Host "Checking local MySQL connectivity..." -ForegroundColor Yellow
$MysqlOk = Test-NetConnection -ComputerName localhost -Port 3306 -InformationLevel Quiet
if (-not $MysqlOk) {
    Write-Warning "MySQL port 3306 is not reachable. Start the Windows MySQL80 service before logging in."
} else {
    Write-Host "MySQL port 3306 is listening." -ForegroundColor Green
}

Write-Host "Launching Backend and Frontend in separate PowerShell windows..." -ForegroundColor Green
Start-Process powershell -ArgumentList "-NoExit", "-ExecutionPolicy", "Bypass", "-File", "`"$RootDir\start-backend.ps1`""
Start-Sleep -Seconds 2
Start-Process powershell -ArgumentList "-NoExit", "-ExecutionPolicy", "Bypass", "-File", "`"$RootDir\start-frontend.ps1`""

Write-Host ""
Write-Host "Application URLs:" -ForegroundColor Cyan
Write-Host "  Frontend:     http://localhost:5173" -ForegroundColor White
Write-Host "  Backend API:  http://localhost:8000" -ForegroundColor White
Write-Host "  Swagger Docs: http://localhost:8000/docs" -ForegroundColor White
Write-Host "  Health Check: http://localhost:8000/api/v1/health" -ForegroundColor White
