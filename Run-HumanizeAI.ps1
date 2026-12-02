[CmdletBinding()]
param(
    [switch]$NoBrowser,
    [ValidateRange(1, 65535)]
    [int]$BackendPort = 5000,
    [ValidateRange(1, 65535)]
    [int]$FrontendPort = 3000
)

$ErrorActionPreference = "Stop"
$ProjectRoot = $PSScriptRoot
$BackendDir = Join-Path $ProjectRoot "backend"
$FrontendDir = Join-Path $ProjectRoot "frontend"
$RuntimeDir = Join-Path $ProjectRoot ".humanizeai\runtime"
$StatePath = Join-Path $RuntimeDir "processes.json"
$RunId = [Guid]::NewGuid().ToString()

function Get-RequiredCommand {
    param([string]$Name)

    $command = Get-Command $Name -ErrorAction SilentlyContinue
    if (-not $command -or -not $command.Source) {
        throw "$Name was not found on PATH. Install the required runtime and reopen PowerShell."
    }
    return $command
}

function Get-FileSignature {
    param([string]$Path)

    if (-not (Test-Path -LiteralPath $Path -PathType Leaf)) {
        return "missing"
    }
    return (Get-FileHash -LiteralPath $Path -Algorithm SHA256).Hash
}

function Write-RunState {
    param([object]$State)

    if (-not (Test-Path -LiteralPath $RuntimeDir)) {
        New-Item -ItemType Directory -Path $RuntimeDir -Force | Out-Null
    }
    $temporaryPath = "$StatePath.tmp"
    $State | ConvertTo-Json -Depth 6 | Set-Content -LiteralPath $temporaryPath -Encoding UTF8
    Move-Item -LiteralPath $temporaryPath -Destination $StatePath -Force
}

function Assert-PortAvailable {
    param(
        [string]$Address,
        [int]$Port
    )

    $listener = [System.Net.Sockets.TcpListener]::new(
        [System.Net.IPAddress]::Parse($Address),
        $Port
    )
    try {
        $listener.Start()
    }
    catch {
        throw "Port $Port is already in use on $Address. Stop the existing service or configure a different port."
    }
    finally {
        $listener.Stop()
    }
}

function Start-ServiceWindow {
    param(
        [string]$Label,
        [string]$Command,
        [object]$State
    )

    $quotedCommand = '"' + $Command.Replace('"', '`"') + '"'
    $arguments = "-NoExit -NoProfile -ExecutionPolicy Bypass -Command $quotedCommand"
    $window = Start-Process `
        -FilePath $script:PowerShellExe `
        -ArgumentList $arguments `
        -WorkingDirectory $ProjectRoot `
        -PassThru

    Start-Sleep -Milliseconds 300
    $window.Refresh()
    if ($window.HasExited) {
        throw "The $Label terminal window exited before the service could start."
    }

    $serviceState = [ordered]@{
        windowPid = $window.Id
        startedUtc = $window.StartTime.ToUniversalTime().ToString("o")
    }
    $State.services[$Label] = $serviceState
    Write-RunState -State $State
    return $window
}

function Wait-ForHttpReady {
    param(
        [string]$Url,
        [string]$Label,
        [int]$TimeoutSeconds = 90
    )

    $timer = [System.Diagnostics.Stopwatch]::StartNew()
    while ($timer.Elapsed.TotalSeconds -lt $TimeoutSeconds) {
        try {
            $response = Invoke-WebRequest -Uri $Url -UseBasicParsing -TimeoutSec 3
            if ($response.StatusCode -ge 200 -and $response.StatusCode -lt 300) {
                Write-Host "$Label is ready ($($response.StatusCode)): $Url" -ForegroundColor Green
                return
            }
        }
        catch {
            # A connection refusal is expected while the service is starting.
        }
        Start-Sleep -Seconds 2
    }
    throw "$Label did not become ready within $TimeoutSeconds seconds ($Url)."
}

Write-Host ""
Write-Host "======================================" -ForegroundColor Cyan
Write-Host "       HumanizeAI launcher" -ForegroundColor Cyan
Write-Host "======================================" -ForegroundColor Cyan

if (Test-Path -LiteralPath $StatePath) {
    try {
        $existingState = Get-Content -LiteralPath $StatePath -Raw | ConvertFrom-Json
        if ([IO.Path]::GetFullPath($existingState.projectRoot) -ne [IO.Path]::GetFullPath($ProjectRoot)) {
            throw "A lifecycle state file belongs to another project path. Stop it from that project before continuing."
        }
        $existingLiveWindows = @()
        foreach ($serviceName in @("backend", "frontend")) {
            $existingService = $existingState.services.$serviceName
            if (-not $existingService -or -not $existingService.windowPid) { continue }
            $existingProcess = Get-Process -Id ([int]$existingService.windowPid) -ErrorAction SilentlyContinue
            if ($existingProcess) {
                $existingCim = Get-CimInstance -ClassName Win32_Process -Filter "ProcessId = $($existingService.windowPid)" -ErrorAction SilentlyContinue
                if ($existingCim -and $existingCim.CommandLine -like "*HumanizeAI lifecycle $($existingState.runId)*") {
                    $existingLiveWindows += [int]$existingService.windowPid
                }
            }
        }
        if ($existingLiveWindows.Count -gt 0) {
            throw "HumanizeAI appears to be running already (owned terminal PID(s): $($existingLiveWindows -join ', ')). Run Stop-HumanizeAI.ps1 first."
        }
        Remove-Item -LiteralPath $StatePath -Force
    }
    catch {
        if ($_.Exception.Message -like "HumanizeAI appears to be running already*") { throw }
        if ($_.Exception.Message -like "A lifecycle state file belongs to another project path*") { throw }
        throw "Could not safely validate the existing lifecycle state file. Review it before starting another instance."
    }
}

$PythonCommand = Get-RequiredCommand "python"
$NodeCommand = Get-RequiredCommand "node"
$NpmCommand = Get-RequiredCommand "npm.cmd"
$script:PowerShellExe = (Get-RequiredCommand "powershell.exe").Source

$pythonVersionText = (& $PythonCommand.Source -c "import sys; print('%s.%s' % (sys.version_info.major, sys.version_info.minor))").Trim()
if ($LASTEXITCODE -ne 0 -or $pythonVersionText -notmatch '^(\d+)\.(\d+)$') {
    throw "Unable to determine the active Python version."
}
if ([int]$Matches[1] -ne 3 -or [int]$Matches[2] -lt 10) {
    throw "Python 3.10 or newer is required; found Python $pythonVersionText."
}

$nodeVersionText = (& $NodeCommand.Source --version).Trim()
if ($LASTEXITCODE -ne 0 -or $nodeVersionText -notmatch '^v?(\d+)\.') {
    throw "Unable to determine the active Node.js version."
}
if ([int]$Matches[1] -lt 18) {
    throw "Node.js 18 or newer is required; found $nodeVersionText."
}
Write-Host "Python $pythonVersionText and Node.js $nodeVersionText detected."

# Refuse to adopt or probe a service that might belong to another application.
if ($BackendPort -eq $FrontendPort) {
    throw "BackendPort and FrontendPort must be different."
}
Assert-PortAvailable -Address "127.0.0.1" -Port $BackendPort
Assert-PortAvailable -Address "127.0.0.1" -Port $FrontendPort

$VenvPython = Join-Path $BackendDir "venv\Scripts\python.exe"
if (-not (Test-Path -LiteralPath $VenvPython)) {
    Write-Host "Creating the backend virtual environment..."
    Push-Location $BackendDir
    try {
        & $PythonCommand.Source -m venv venv
        if ($LASTEXITCODE -ne 0) { throw "Python virtual environment creation failed." }
    }
    finally { Pop-Location }
}

if (-not (Test-Path -LiteralPath $RuntimeDir)) {
    New-Item -ItemType Directory -Path $RuntimeDir -Force | Out-Null
}
$requirementsPath = Join-Path $BackendDir "requirements.txt"
$requirementsSignature = Get-FileSignature -Path $requirementsPath
$backendInstallMarker = Join-Path $RuntimeDir "backend-requirements.sha256"
$backendNeedsInstall = $true
if ((Test-Path -LiteralPath $backendInstallMarker) -and
    ((Get-Content -LiteralPath $backendInstallMarker -Raw).Trim() -eq $requirementsSignature)) {
    & $VenvPython -c "import flask, flask_cors, dotenv, openai, requests" 2>$null
    $backendNeedsInstall = ($LASTEXITCODE -ne 0)
}
if ($backendNeedsInstall) {
    Write-Host "Installing backend dependencies from requirements.txt..."
    & $VenvPython -m pip install -r $requirementsPath
    if ($LASTEXITCODE -ne 0) { throw "Backend dependency installation failed." }
    & $VenvPython -m pip check
    if ($LASTEXITCODE -ne 0) { throw "Backend dependencies have incompatible or missing requirements." }
    $requirementsSignature | Set-Content -LiteralPath $backendInstallMarker -Encoding ASCII
}

$envExamplePath = Join-Path $BackendDir ".env.example"
$envPath = Join-Path $BackendDir ".env"
if (-not (Test-Path -LiteralPath $envPath)) {
    if (-not (Test-Path -LiteralPath $envExamplePath)) {
        throw "backend\.env.example is missing; cannot prepare local configuration safely."
    }
    Copy-Item -LiteralPath $envExamplePath -Destination $envPath
    Write-Host "Created backend\.env from the example. Secret values are not displayed."
}
else {
    Write-Host "Using backend\.env; secret values are not displayed."
}

Push-Location $BackendDir
try {
    & $VenvPython -c "from config import load_config; from database import initialize_history_database; c=load_config(); initialize_history_database(c['HISTORY_DATABASE_PATH']); print('Configuration validated; SQLite schema initialized.')"
    if ($LASTEXITCODE -ne 0) {
        throw "Backend configuration validation or SQLite initialization failed."
    }
}
finally { Pop-Location }

$packagePath = Join-Path $FrontendDir "package.json"
$lockPath = Join-Path $FrontendDir "package-lock.json"
$frontendSignature = "package=$(Get-FileSignature -Path $packagePath);lock=$(Get-FileSignature -Path $lockPath)"
$frontendInstallMarker = Join-Path $RuntimeDir "frontend-install.signature"
$frontendNeedsInstall = $true
if ((Test-Path -LiteralPath $frontendInstallMarker) -and
    ((Get-Content -LiteralPath $frontendInstallMarker -Raw).Trim() -eq $frontendSignature) -and
    (Test-Path -LiteralPath (Join-Path $FrontendDir "node_modules"))) {
    $frontendNeedsInstall = $false
}
if ($frontendNeedsInstall) {
    Push-Location $FrontendDir
    try {
        if (Test-Path -LiteralPath $lockPath) {
            Write-Host "Installing frontend dependencies from the lockfile (npm ci)..."
            & $NpmCommand.Source ci
        }
        else {
            Write-Host "No npm lockfile exists; installing frontend dependencies with npm install..."
            & $NpmCommand.Source install
        }
        if ($LASTEXITCODE -ne 0) { throw "Frontend dependency installation failed." }
    }
    finally { Pop-Location }
    $frontendSignature | Set-Content -LiteralPath $frontendInstallMarker -Encoding ASCII
}

$script:PowerShellExe = (Get-RequiredCommand "powershell.exe").Source
$state = [ordered]@{
    version = 1
    projectRoot = [IO.Path]::GetFullPath($ProjectRoot)
    runId = $RunId
    startedUtc = [DateTime]::UtcNow.ToString("o")
    services = [ordered]@{
        backend = $null
        frontend = $null
    }
}
Write-RunState -State $state

$backendPathQuoted = $BackendDir.Replace("'", "''")
$pythonPathQuoted = $VenvPython.Replace("'", "''")
$backendCommand = "Write-Output 'HumanizeAI lifecycle $RunId backend'; Set-Location -LiteralPath '$backendPathQuoted'; `$env:FLASK_PORT='$BackendPort'; `$env:CORS_ORIGINS='http://localhost:$FrontendPort,http://127.0.0.1:$FrontendPort'; & '$pythonPathQuoted' app.py"
$null = Start-ServiceWindow -Label "backend" -Command $backendCommand -State $state

try {
    Wait-ForHttpReady -Url "http://127.0.0.1:$BackendPort/api/health" -Label "Backend"

    $frontendPathQuoted = $FrontendDir.Replace("'", "''")
    $npmPathQuoted = $NpmCommand.Source.Replace("'", "''")
    $frontendCommand = "Write-Output 'HumanizeAI lifecycle $RunId frontend'; Set-Location -LiteralPath '$frontendPathQuoted'; `$env:PORT='$FrontendPort'; `$env:REACT_APP_API_URL='http://127.0.0.1:$BackendPort'; `$env:BROWSER='none'; & '$npmPathQuoted' start"
    $null = Start-ServiceWindow -Label "frontend" -Command $frontendCommand -State $state
    Wait-ForHttpReady -Url "http://127.0.0.1:$FrontendPort/" -Label "Frontend"
}
catch {
    Write-Error $_
    Write-Warning "Startup did not complete; stopping only the terminal windows recorded for this HumanizeAI run."
    $stopScript = Join-Path $ProjectRoot "Stop-HumanizeAI.ps1"
    if (Test-Path -LiteralPath $stopScript) {
        & $stopScript -StatePath $StatePath
    }
    throw
}

if (-not $NoBrowser) {
    try { Start-Process "http://localhost:$FrontendPort" }
    catch { Write-Warning "Both services are ready, but the browser could not be opened automatically." }
}

Write-Host ""
Write-Host "HumanizeAI is ready." -ForegroundColor Green
Write-Host "Frontend: http://localhost:$FrontendPort"
Write-Host "Backend:  http://127.0.0.1:$BackendPort"
Write-Host "Stop only this run with .\Stop-HumanizeAI.ps1"
Write-Host "Optional provider credentials remain local; no values were displayed."
