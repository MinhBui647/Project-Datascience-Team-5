[CmdletBinding(PositionalBinding=$false)]
param(
    [string[]]$Task = @(),
    [ValidateSet('ci', 'local')]
    [string]$Profile,
    [ValidateSet('daily', 'backfill')]
    [string]$Scope,
    [ValidateSet('plan', 'execute', 'sync')]
    [string]$Mode = 'execute',
    [ValidateSet('both', 'pull', 'push')]
    [string]$SyncDirection = 'both',
    [string[]]$Source = @(),
    [string]$SeasonLabel = '2026_2027',
    [string]$RunId,
    [string]$HfRevision,
    [string]$PythonExe,
    [switch]$NoUpload,
    [switch]$Interactive,
    [switch]$NonInteractive,
    [switch]$NoPause,
    [switch]$Pause,
    [switch]$Json
)

$ErrorActionPreference = 'Stop'
$exitCodeTask = 1
$originalRevisionTask = $env:HF_REVISION

try {
    [Console]::InputEncoding = [System.Text.Encoding]::UTF8
    [Console]::OutputEncoding = [System.Text.Encoding]::UTF8
    $OutputEncoding = [System.Text.Encoding]::UTF8
} catch {}
$env:PYTHONIOENCODING = 'utf-8'
$env:PYTHONUNBUFFERED = '1'

function Resolve-CrawlerPython {
    param([string]$ExplicitExe, [string]$RootDir)
    $prevPref = $ErrorActionPreference
    $ErrorActionPreference = 'Continue'
    try {
        if ($ExplicitExe) {
            if (-not (Test-Path -LiteralPath $ExplicitExe)) {
                throw ("PythonExe khong ton tai: {0}" -f $ExplicitExe)
            }
            return $ExplicitExe
        }
        $venvTask = Join-Path $RootDir '.venv\Scripts\python.exe'
        if (Test-Path -LiteralPath $venvTask) {
            return $venvTask
        }
        $candidates = @(Get-Command python -CommandType Application -All -ErrorAction SilentlyContinue |
            Where-Object { $_.Source -and ($_.Source -notlike '*\WindowsApps\*') } |
            Select-Object -ExpandProperty Source)
        foreach ($cand in $candidates) {
            try {
                $null = & $cand -c "import sys; sys.exit(0 if sys.version_info >= (3, 10) else 1)" 2>$null
                if ($LASTEXITCODE -eq 0) { return $cand }
            } catch {}
        }
        $pyCmd = Get-Command py -CommandType Application -ErrorAction SilentlyContinue | Select-Object -First 1
        if ($pyCmd) {
            try {
                $resolved = & $pyCmd.Source -3 -c "import sys; print(sys.executable if sys.version_info >= (3, 10) else '')" 2>$null
                if ($LASTEXITCODE -eq 0 -and $resolved) {
                    $resolvedPath = ([string]$resolved).Trim()
                    if ($resolvedPath -and (Test-Path -LiteralPath $resolvedPath)) { return $resolvedPath }
                }
            } catch {}
        }
        throw 'Khong tim thay Python 3.10+ hop le. Hay cai Python 3.10+ hoac truyen -PythonExe <duong_dan>.'
    } finally {
        $ErrorActionPreference = $prevPref
    }
}

function Test-LaunchedFromExplorer {
    try {
        $p1 = (Get-CimInstance Win32_Process -Filter ("ProcessId={0}" -f $PID) -ErrorAction SilentlyContinue).ParentProcessId
        if (-not $p1) { return $false }
        $p2 = (Get-CimInstance Win32_Process -Filter ("ProcessId={0}" -f $p1) -ErrorAction SilentlyContinue).ParentProcessId
        $names = @(Get-Process -Id @($p1, $p2) -ErrorAction SilentlyContinue | Select-Object -ExpandProperty ProcessName)
        return ($names -contains 'explorer')
    } catch {
        return $false
    }
}

function Normalize-SourceAliases {
    param([string[]]$RawSources)
    $out = @()
    foreach ($entry in $RawSources) {
        foreach ($tok in ($entry -split '[,\s]+')) {
            $t = $tok.Trim().ToLowerInvariant()
            if (-not $t) { continue }
            switch ($t) {
                'fd' { $mapped = 'football_data' }
                'football_data' { $mapped = 'football_data' }
                'football-data' { $mapped = 'football_data' }
                'fpl' { $mapped = 'fpl' }
                'om' { $mapped = 'open_meteo' }
                'meteo' { $mapped = 'open_meteo' }
                'open_meteo' { $mapped = 'open_meteo' }
                'open-meteo' { $mapped = 'open_meteo' }
                'fm' { $mapped = 'fotmob' }
                'fotmob' { $mapped = 'fotmob' }
                'ws' { $mapped = 'whoscored' }
                'whoscored' { $mapped = 'whoscored' }
                default { $mapped = $t }
            }
            if ($out -notcontains $mapped) { $out += $mapped }
        }
    }
    return $out
}

function Expand-CrawlerTasks {
    param([string[]]$RawTasks)
    $out = @()
    foreach ($entry in $RawTasks) {
        foreach ($tok in ($entry -split '[,\s+]+')) {
            $t = $tok.Trim().ToLowerInvariant()
            if (-not $t) { continue }
            switch ($t) {
                '1' { $items = @('daily_public') }
                'daily_public' { $items = @('daily_public') }
                '2' { $items = @('daily_private') }
                'daily_private' { $items = @('daily_private') }
                '3' { $items = @('daily_public', 'daily_private') }
                'daily_all' { $items = @('daily_public', 'daily_private') }
                '4' { $items = @('sync_only') }
                'sync_only' { $items = @('sync_only') }
                'sync' { $items = @('sync_only') }
                default { throw ("Lua chon khong hop le: '{0}'. Chi nhan 1(daily_public), 2(daily_private), 3(daily_all), 4(sync_only)." -f $tok) }
            }
            foreach ($item in $items) {
                if ($out -notcontains $item) { $out += $item }
            }
        }
    }
    return $out
}

Push-Location -LiteralPath $PSScriptRoot
try {
    $PythonExe = Resolve-CrawlerPython -ExplicitExe $PythonExe -RootDir $PSScriptRoot

    $baseSelectedSources = @(Normalize-SourceAliases -RawSources $Source)
    $hasExplicitTarget = ($Task.Count -gt 0) -or $PSBoundParameters.ContainsKey('Profile') -or $PSBoundParameters.ContainsKey('Scope') -or ($baseSelectedSources.Count -gt 0) -or ($Mode -eq 'sync')
    $useInteractive = $Interactive -or (-not $NonInteractive -and -not $hasExplicitTarget)
    $userExitedMenu = $false

    while ($true) {
        $runMode = $Mode
        $runSyncDir = $SyncDirection
        $runNoUpload = [bool]$NoUpload
        $selectedSourcesTask = @($baseSelectedSources)
        $expandedTasksTask = @()
        $runProfile = $Profile
        $runScope = $Scope

        if ($useInteractive) {
            Write-Host ''
            Write-Host '================================================================' -ForegroundColor Cyan
            Write-Host '  EPL CRAWLER LAUNCHER - LUONG 3 BUOC (HF <-> BRONZE)' -ForegroundColor Cyan
            Write-Host '================================================================' -ForegroundColor Cyan
            Write-Host '  [1] daily_public   - Nguon HTTP (fd=football_data, fpl, om=open_meteo)'
            Write-Host '  [2] daily_private  - Nguon Browser (fm=fotmob, ws=whoscored)'
            Write-Host '  [3] daily_all      - Ket hop ca 2 (Public + Private)'
            Write-Host '  [4] sync_only      - Chi dong bo HF <-> Bronze (khong crawl web/Chrome)'
            Write-Host '  [0] Thoat'
            Write-Host '================================================================' -ForegroundColor Cyan
            $rawInput = Read-Host 'Chon tac vu [Enter = 3 (daily_all)]'
            if ($null -eq $rawInput) {
                throw 'Khong nhan duoc du lieu tu ban phim (EOF). Hay truyen tham so -Task hoac -NonInteractive.'
            }
            $rawChoice = ([string]$rawInput).Trim()
            if (-not $rawChoice) { $rawChoice = '3' }
            if ($rawChoice -eq '0' -or $rawChoice.ToLowerInvariant() -in @('q', 'quit', 'exit')) {
                Write-Host 'Da thoat.'
                $userExitedMenu = $true
                $exitCodeTask = 0
                break
            }
            $expandedTasksTask = Expand-CrawlerTasks -RawTasks @($rawChoice)

            if ($selectedSourcesTask.Count -eq 0) {
                $srcInput = Read-Host 'Loc nguon cu the? [Enter = Tat ca | vd: ws, fm, fd, fpl, om]'
                if ($null -eq $srcInput) { throw 'Da huy do EOF khi chon nguon.' }
                if ($srcInput.Trim()) {
                    $selectedSourcesTask = @(Normalize-SourceAliases -RawSources @($srcInput))
                }
            }

            if ($expandedTasksTask -contains 'sync_only') {
                $runMode = 'sync'
                $expandedTasksTask = @()
                if (-not $runProfile) { $runProfile = 'local' }
                if (-not $PSBoundParameters.ContainsKey('SyncDirection')) {
                    $dirInput = Read-Host 'Chieu dong bo: [Enter = 2 chieu (HF <-> Bronze) | d = Keo HF -> Bronze | u = Day Bronze -> HF]'
                    if ($null -eq $dirInput) { throw 'Da huy do EOF khi chon chieu dong bo.' }
                    $dirChoice = ([string]$dirInput).Trim().ToLowerInvariant()
                    if ($dirChoice -eq 'd' -or $dirChoice -eq 'pull') {
                        $runSyncDir = 'pull'
                    } elseif ($dirChoice -eq 'u' -or $dirChoice -eq 'push') {
                        $runSyncDir = 'push'
                    } else {
                        $runSyncDir = 'both'
                    }
                }
            } elseif (-not $PSBoundParameters.ContainsKey('Mode') -and -not $PSBoundParameters.ContainsKey('NoUpload')) {
                Write-Host 'Che do chay:' -ForegroundColor Yellow
                Write-Host '  [Enter / 1] Crawl + Dong bo 2 chieu HF <-> Bronze (3 buoc)'
                Write-Host '  [2 / l]     Chi crawl & luu vao Bronze local (bo qua HF)'
                Write-Host '  [3 / p]     Plan (chi kiem tra ke hoach, khong mang/Chrome)'
                $modeInput = Read-Host 'Chon che do [Enter = 1]'
                if ($null -eq $modeInput) { throw 'Da huy do EOF khi chon che do chay.' }
                $modeChoice = ([string]$modeInput).Trim().ToLowerInvariant()
                if ($modeChoice -eq '3' -or $modeChoice -eq 'p' -or $modeChoice -eq 'plan') {
                    $runMode = 'plan'
                } elseif ($modeChoice -eq '2' -or $modeChoice -eq 'l' -or $modeChoice -eq 'local' -or $modeChoice -eq 'n') {
                    $runMode = 'execute'
                    $runNoUpload = $true
                } else {
                    $runMode = 'execute'
                    $runNoUpload = $false
                }
            }
        } elseif ($Task.Count -gt 0) {
            $expandedTasksTask = Expand-CrawlerTasks -RawTasks $Task
            if ($expandedTasksTask -contains 'sync_only') {
                $runMode = 'sync'
                $expandedTasksTask = @()
                if (-not $runProfile) { $runProfile = 'local' }
            }
        } else {
            if (-not $runProfile) { $runProfile = 'local' }
            if (-not $runScope) { $runScope = 'daily' }
        }

        if ($PSBoundParameters.ContainsKey('HfRevision')) { $env:HF_REVISION = $HfRevision }

        $uploadEnabled = ($runMode -eq 'execute' -and -not $runNoUpload)
        $needsPrivatePrep = $false
        if ($runMode -eq 'execute') {
            $privateSelected = ($selectedSourcesTask.Count -eq 0) -or ($selectedSourcesTask -contains 'whoscored')
            if ($privateSelected) {
                if ($expandedTasksTask.Count -gt 0) {
                    $needsPrivatePrep = $expandedTasksTask -contains 'daily_private'
                } elseif ($runProfile -ne 'ci') {
                    $needsPrivatePrep = $true
                }
            }
        }

        if ($needsPrivatePrep) {
            $prepareTask = Join-Path $PSScriptRoot 'crawlers\private_crawlers\prepare_launch.ps1'
            if (-not (Test-Path -LiteralPath $prepareTask)) {
                throw 'Thieu thu muc crawlers/private_crawlers. Khoi phuc private subtree hoac chi chay daily_public / -Profile ci.'
            }
            if ($expandedTasksTask -contains 'daily_private') {
                & $prepareTask -PythonExe $PythonExe -Profile 'local' -Scope 'daily' -SelectedSources $selectedSourcesTask
            } elseif ($expandedTasksTask.Count -eq 0 -and $runProfile -eq 'local') {
                $prepScope = if ($runScope) { $runScope } else { 'daily' }
                & $prepareTask -PythonExe $PythonExe -Profile $runProfile -Scope $prepScope -SelectedSources $selectedSourcesTask
            }
        }

        $argumentsTask = @('-u', '-m', 'crawlers', '--mode', $runMode, '--season-label', $SeasonLabel)
        if ($expandedTasksTask.Count -gt 0) {
            foreach ($t in $expandedTasksTask) { $argumentsTask += @('--task', $t) }
            foreach ($nameTask in $selectedSourcesTask) { $argumentsTask += @('--source', $nameTask) }
            $srcText = if ($selectedSourcesTask.Count -gt 0) { $selectedSourcesTask -join ',' } else { 'all' }
            Write-Host ('[Launcher] tasks={0} | sources={1} | mode={2} | sync_hf={3} | python={4}' -f ($expandedTasksTask -join ','), $srcText, $runMode, $uploadEnabled, $PythonExe) -ForegroundColor Green
        } else {
            if (-not $runProfile) { $runProfile = 'local' }
            if (-not $runScope) { $runScope = 'daily' }
            $argumentsTask += @('--profile', $runProfile, '--scope', $runScope)
            foreach ($nameTask in $selectedSourcesTask) { $argumentsTask += @('--source', $nameTask) }
            $srcText = if ($selectedSourcesTask.Count -gt 0) { $selectedSourcesTask -join ',' } else { 'all' }
            Write-Host ('[Launcher] profile={0} | scope={1} | sources={2} | mode={3} | sync_hf={4} | direction={5} | python={6}' -f $runProfile, $runScope, $srcText, $runMode, $uploadEnabled, $runSyncDir, $PythonExe) -ForegroundColor Green
        }
        if ($RunId) { $argumentsTask += @('--run-id', $RunId) }
        if ($runMode -eq 'sync') {
            $argumentsTask += @('--sync-direction', $runSyncDir)
        } elseif ($runMode -eq 'execute') {
            if ($uploadEnabled) { $argumentsTask += '--sync' } else { $argumentsTask += '--no-sync' }
        }
        if ($Json) { $argumentsTask += '--json' }

        $ErrorActionPreference = 'Continue'
        try {
            & $PythonExe @argumentsTask
            $exitCodeTask = $LASTEXITCODE
        } finally {
            $ErrorActionPreference = 'Stop'
        }
        if ($exitCodeTask -ne 0) { Write-Warning ('Crawler returned exit code {0}.' -f $exitCodeTask) }

        $shouldPromptNext = $useInteractive -and -not $userExitedMenu -and -not $NoPause -and -not $Json -and -not $env:CRAWLER_NO_PAUSE -and -not [Console]::IsInputRedirected -and ($Pause -or (Test-LaunchedFromExplorer))
        if ($shouldPromptNext) {
            Write-Host ''
            $nextInput = Read-Host 'Hoan tat. Nhan [Enter] de thoat hoac [r] de chay tac vu khac'
            if ($null -ne $nextInput -and $nextInput.Trim().ToLowerInvariant() -in @('r', 'retry', 'menu')) {
                continue
            }
        }
        break
    }

    if ($Pause -and -not $NoPause -and -not $env:CRAWLER_NO_PAUSE -and -not [Console]::IsInputRedirected -and -not $useInteractive) {
        $null = Read-Host 'Nhan Enter de dong...'
    }
} catch {
    Write-Host ('ERROR: ' + $_.Exception.Message) -ForegroundColor Red
    $exitCodeTask = 1
    if ($useInteractive -and -not $NoPause -and -not $NonInteractive -and -not $env:CRAWLER_NO_PAUSE -and -not [Console]::IsInputRedirected -and ($Pause -or (Test-LaunchedFromExplorer))) {
        $null = Read-Host 'Co loi xay ra. Nhan Enter de dong...'
    }
} finally {
    $env:HF_REVISION = $originalRevisionTask
    Pop-Location
}
exit $exitCodeTask
