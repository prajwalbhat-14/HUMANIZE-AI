[CmdletBinding()]
param()

$ErrorActionPreference = "Stop"
$ProjectRoot = Split-Path -Parent $MyInvocation.MyCommand.Path
$BackendDir = Join-Path $ProjectRoot "backend"
$FrontendDir = Join-Path $ProjectRoot "frontend"
$Python = Get-Command python -ErrorAction SilentlyContinue
$Node = Get-Command node -ErrorAction SilentlyContinue
$Npm = Get-Command npm -ErrorAction SilentlyContinue

Write-Host ""
Write-Host "======================================" -ForegroundColor Cyan
Write-Host "       HumanizeAI launcher" -ForegroundColor Cyan
Write-Host "======================================" -ForegroundColor Cyan

if (-not $Python) { throw "Python was not found. Install Python 3.10+ and enable 'Add Python to PATH'." }
if (-not $Node -or -not $Npm) { throw "Node.js/npm was not found. Install Node.js 18+ and reopen PowerShell." }

$VenvPython = Join-Path $BackendDir "venv\Scripts\python.exe"
if (-not (Test-Path $VenvPython)) {
    Write-Host "[1/4] Creating Python virtual environment..."
    Push-Location $BackendDir
    try { python -m venv venv } finally { Pop-Location }
}
Write-Host "[2/4] Installing backend dependencies (first run may take a minute)..."
& $VenvPython -m pip install --upgrade pip
& $VenvPython -m pip install -r (Join-Path $BackendDir "requirements.txt")
if ($LASTEXITCODE -ne 0) { throw "Backend dependency installation failed." }

Write-Host "[3/4] Installing frontend dependencies if needed..."
if (-not (Test-Path (Join-Path $FrontendDir "node_modules"))) {
    Push-Location $FrontendDir
    try { npm install } finally { Pop-Location }
    if ($LASTEXITCODE -ne 0) { throw "Frontend dependency installation failed." }
}

if (-not (Test-Path (Join-Path $BackendDir ".env"))) {
    Copy-Item (Join-Path $BackendDir ".env.example") (Join-Path $BackendDir ".env")
    Write-Host "Created backend\.env. Add OPENAI_API_KEY there for cloud mode." -ForegroundColor Yellow
}

Write-Host "[4/4] Starting backend and frontend..."
$BackendCommand = "Set-Location '$BackendDir'; & '$VenvPython' app.py"
$FrontendCommand = "Set-Location '$FrontendDir'; npm start"
Start-Process powershell.exe -ArgumentList @("-NoExit", "-ExecutionPolicy", "Bypass", "-Command", $BackendCommand)
Start-Sleep -Seconds 2
Start-Process powershell.exe -ArgumentList @("-NoExit", "-ExecutionPolicy", "Bypass", "-Command", $FrontendCommand)

Start-Sleep -Seconds 5
Start-Process "http://localhost:3000"
Write-Host ""
Write-Host "HumanizeAI is starting. Keep both terminal windows open." -ForegroundColor Green
