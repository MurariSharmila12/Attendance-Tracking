$ErrorActionPreference = "Stop"
$FrontendDir = Join-Path $PSScriptRoot "frontend"

$PortInUse = Get-NetTCPConnection -LocalPort 5173 -ErrorAction SilentlyContinue
if ($PortInUse) {
    Write-Warning "Port 5173 is already in use. Vite will automatically pick the next available port."
}

Write-Host "Starting Calibo AI Academy Attendance Tracking Frontend ..." -ForegroundColor Cyan
Set-Location $FrontendDir
npm run dev
