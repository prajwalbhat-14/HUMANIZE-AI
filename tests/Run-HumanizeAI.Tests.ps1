$ProjectRoot = Split-Path -Parent $PSScriptRoot
$RunScript = Join-Path $ProjectRoot "Run-HumanizeAI.ps1"
$StopScript = Join-Path $ProjectRoot "Stop-HumanizeAI.ps1"

Describe "HumanizeAI Windows lifecycle scripts" {
    It "parses both scripts without PowerShell syntax errors" {
        foreach ($path in @($RunScript, $StopScript)) {
            $tokens = $null
            $parseErrors = $null
            [void][System.Management.Automation.Language.Parser]::ParseFile(
                $path,
                [ref]$tokens,
                [ref]$parseErrors
            )
            $parseErrors.Count | Should Be 0
        }
    }

    It "checks readiness for both services before opening the browser" {
        $source = Get-Content -LiteralPath $RunScript -Raw
        $backendReady = $source.IndexOf('http://127.0.0.1:$BackendPort/api/health')
        $frontendReady = $source.IndexOf('http://127.0.0.1:$FrontendPort/')
        $browserOpen = $source.IndexOf('Start-Process "http://localhost:$FrontendPort"')

        $backendReady | Should BeGreaterThan -1
        $frontendReady | Should BeGreaterThan $backendReady
        $browserOpen | Should BeGreaterThan $frontendReady
    }

    It "does not stop a process whose command line lacks the launch ownership marker" {
        $temporaryDirectory = Join-Path ([IO.Path]::GetTempPath()) ("humanizeai-lifecycle-" + [Guid]::NewGuid().ToString())
        $statePath = Join-Path $temporaryDirectory "processes.json"
        New-Item -ItemType Directory -Path $temporaryDirectory -Force | Out-Null
        try {
            $currentProcess = Get-Process -Id $PID
            $state = [ordered]@{
                version = 1
                projectRoot = [IO.Path]::GetFullPath($ProjectRoot)
                runId = [Guid]::NewGuid().ToString()
                startedUtc = [DateTime]::UtcNow.ToString("o")
                services = [ordered]@{
                    backend = [ordered]@{
                        windowPid = $PID
                        startedUtc = $currentProcess.StartTime.ToUniversalTime().ToString("o")
                    }
                    frontend = $null
                }
            }
            $state | ConvertTo-Json -Depth 5 | Set-Content -LiteralPath $statePath -Encoding UTF8

            & $StopScript -StatePath $statePath

            { Get-Process -Id $PID -ErrorAction Stop } | Should Not Throw
            Test-Path -LiteralPath $statePath | Should Be $true
        }
        finally {
            Remove-Item -LiteralPath $temporaryDirectory -Recurse -Force -ErrorAction SilentlyContinue
        }
    }
}
