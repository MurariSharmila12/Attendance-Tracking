$ErrorActionPreference = "Stop"
$BackendDir = Join-Path $PSScriptRoot "backend"
$VenvPython = Join-Path $BackendDir ".venv\Scripts\python.exe"
$EnvFile = Join-Path $BackendDir ".env"

if (-not (Test-Path $VenvPython)) {
    Write-Error "Backend virtual environment not found at $VenvPython. Follow README.md to create it first."
}
if (-not (Test-Path $EnvFile)) {
    Write-Error "Missing backend\.env. Copy backend\.env.example to backend\.env and configure MySQL credentials."
}

$MysqlRunning = Test-NetConnection -ComputerName localhost -Port 3306 -InformationLevel Quiet
if (-not $MysqlRunning) {
    Write-Warning "Local MySQL on localhost:3306 did not respond. Ensure the MySQL80 service is running."
}

$PortInUse = Get-NetTCPConnection -LocalPort 8000 -ErrorAction SilentlyContinue
if ($PortInUse) {
    Write-Warning "Port 8000 is already in use. Trying port 8001 instead."
    $Port = 8001
} else {
    $Port = 8000
}

Write-Host "Starting Calibo AI Academy Attendance Tracking Backend on http://localhost:$Port ..." -ForegroundColor Cyan
Set-Location $BackendDir
& $VenvPython -m uvicorn app.main:app --host 0.0.0.0 --port $Port --reload
