[CmdletBinding()]
param(
    [string]$StatePath
)

$ErrorActionPreference = "Stop"
$ProjectRoot = [IO.Path]::GetFullPath($PSScriptRoot)
if ([string]::IsNullOrWhiteSpace($StatePath)) {
    $StatePath = Join-Path $ProjectRoot ".humanizeai\runtime\processes.json"
}

if (-not (Test-Path -LiteralPath $StatePath -PathType Leaf)) {
    Write-Host "No HumanizeAI launch state was found; nothing was stopped."
    return
}

try {
    $state = Get-Content -LiteralPath $StatePath -Raw | ConvertFrom-Json
}
catch {
    throw "The HumanizeAI process state is unreadable. No processes were stopped."
}

if (-not $state.projectRoot -or
    [IO.Path]::GetFullPath([string]$state.projectRoot) -ne $ProjectRoot -or
    -not $state.runId -or
    -not $state.services) {
    throw "The process state does not identify this HumanizeAI project. No processes were stopped."
}

$processSnapshot = @(Get-CimInstance -ClassName Win32_Process)
$stoppedPids = @()
$unverifiedServices = @()
$ownedRoots = @()

foreach ($serviceName in @("frontend", "backend")) {
    $service = $state.services.$serviceName
    if (-not $service -or -not $service.windowPid) { continue }

    $rootPid = [int]$service.windowPid
    $root = $processSnapshot | Where-Object { [int]$_.ProcessId -eq $rootPid } | Select-Object -First 1
    if (-not $root) { continue }

    $imageName = [IO.Path]::GetFileName([string]$root.ExecutablePath)
    if ($imageName -notin @("powershell.exe", "pwsh.exe") -or
        [string]$root.CommandLine -notlike "*HumanizeAI lifecycle $($state.runId)*") {
        Write-Warning "Skipping PID $rootPid for $serviceName because it cannot be verified as a HumanizeAI-owned terminal."
        $unverifiedServices += $serviceName
        continue
    }

    try {
        $processObject = Get-Process -Id $rootPid -ErrorAction Stop
        $actualStart = $processObject.StartTime.ToUniversalTime()
        $recordedStart = [DateTime]::Parse(
            [string]$service.startedUtc,
            [Globalization.CultureInfo]::InvariantCulture,
            [Globalization.DateTimeStyles]::RoundtripKind
        ).ToUniversalTime()
        if ([Math]::Abs(($actualStart - $recordedStart).TotalSeconds) -gt 5) {
            Write-Warning "Skipping PID $rootPid for $serviceName because its start time differs from the recorded launch."
            $unverifiedServices += $serviceName
            continue
        }
    }
    catch {
        Write-Warning "Skipping PID $rootPid for $serviceName because its process identity could not be verified."
        $unverifiedServices += $serviceName
        continue
    }

    $ownedRoots += [ordered]@{
        pid = $rootPid
        snapshot = $root
        service = $serviceName
    }
}

foreach ($ownedRoot in $ownedRoots) {
    $rootPid = [int]$ownedRoot.pid
    $children = @{}
    $queue = New-Object System.Collections.Queue
    $queue.Enqueue(@{ pid = $rootPid; depth = 0 })

    while ($queue.Count -gt 0) {
        $parent = $queue.Dequeue()
        $directChildren = $processSnapshot | Where-Object {
            [int]$_.ParentProcessId -eq [int]$parent.pid
        }
        foreach ($child in $directChildren) {
            $childPid = [int]$child.ProcessId
            if (-not $children.ContainsKey($childPid)) {
                $children[$childPid] = [ordered]@{
                    pid = $childPid
                    parentPid = [int]$parent.pid
                    depth = [int]$parent.depth + 1
                    snapshot = $child
                }
                $queue.Enqueue(@{ pid = $childPid; depth = [int]$parent.depth + 1 })
            }
        }
    }

    # Descendants are stopped first; the verified terminal remains alive until last.
    $ownedProcesses = @($children.Values | Sort-Object -Property depth -Descending)
    $ownedProcesses += [ordered]@{
        pid = $rootPid
        parentPid = [int]$ownedRoot.snapshot.ParentProcessId
        depth = 0
        snapshot = $ownedRoot.snapshot
    }

    foreach ($ownedProcess in $ownedProcesses) {
        $pidToStop = [int]$ownedProcess.pid
        $expected = $ownedProcess.snapshot
        $current = Get-CimInstance -ClassName Win32_Process -Filter "ProcessId = $pidToStop" -ErrorAction SilentlyContinue
        if (-not $current) { continue }

        # Protect against a PID being recycled between enumeration and termination.
        if ([string]$current.CreationDate -ne [string]$expected.CreationDate) { continue }
        if ($pidToStop -ne $rootPid -and [int]$current.ParentProcessId -ne [int]$ownedProcess.parentPid) { continue }

        try {
            Stop-Process -Id $pidToStop -Force -ErrorAction Stop
            $stoppedPids += $pidToStop
        }
        catch {
            if (Get-Process -Id $pidToStop -ErrorAction SilentlyContinue) {
                Write-Warning "Could not stop verified HumanizeAI process PID $pidToStop."
            }
        }
    }
}

Start-Sleep -Milliseconds 500
$remainingOwned = @()
foreach ($ownedRoot in $ownedRoots) {
    $rootPid = [int]$ownedRoot.pid
    if (Get-Process -Id $rootPid -ErrorAction SilentlyContinue) {
        $remainingOwned += $rootPid
    }
}

if ($unverifiedServices.Count -eq 0 -and $remainingOwned.Count -eq 0) {
    Remove-Item -LiteralPath $StatePath -Force
    if ($stoppedPids.Count -gt 0) {
        Write-Host "Stopped only the verified HumanizeAI process tree(s): PID(s) $($stoppedPids -join ', ')."
    }
    else {
        Write-Host "No processes from the recorded HumanizeAI run were still active."
    }
}
else {
    if ($remainingOwned.Count -gt 0) {
        Write-Warning "Verified process window(s) still appear active: $($remainingOwned -join ', '). The state file was retained for retry."
    }
    if ($unverifiedServices.Count -gt 0) {
        Write-Warning "Some process identity checks failed. The state file was retained; unrelated processes were not stopped."
    }
}
