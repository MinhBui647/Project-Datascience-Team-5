[CmdletBinding(PositionalBinding=$false)]
param(
    [string[]]$Task = @(),
    [ValidateSet('ci', 'local')]
    [string]$Profile,
    [ValidateSet('daily', 'backfill')]
    [string]$Scope,
    [ValidateSet('plan', 'execute')]
    [string]$Mode = 'execute',
    [string[]]$Source = @(),
    [string]$SeasonLabel = '2026_2027',
    [string]$RunId,
    [string]$HfRevision,
    [string]$PythonExe,
    [switch]$NoUpload,
    [switch]$Interactive,
    [switch]$NonInteractive,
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
                default { throw ("Lua chon khong hop le: '{0}'. Chi nhan daily_public(1), daily_private(2), daily_all(3)." -f $tok) }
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

    $selectedSourcesTask = @(
        foreach ($entryTask in $Source) {
            foreach ($nameTask in ($entryTask -split '[,\s]+')) {
                if ($nameTask.Trim()) { $nameTask.Trim() }
            }
        }
    )

    $hasExplicitTarget = ($Task.Count -gt 0) -or $PSBoundParameters.ContainsKey('Profile') -or $PSBoundParameters.ContainsKey('Scope') -or ($selectedSourcesTask.Count -gt 0)
    $useInteractive = $Interactive -or (-not $NonInteractive -and -not $hasExplicitTarget)

    $expandedTasksTask = @()
    if ($useInteractive) {
        Write-Host ''
        Write-Host '================================================================' -ForegroundColor Cyan
        Write-Host '  EPL DAILY CRAWLER LAUNCHER - CHON LUONG DAILY' -ForegroundColor Cyan
        Write-Host '================================================================' -ForegroundColor Cyan
        Write-Host '  [1] daily_public   - Hang ngay Public (Football-Data, FPL, Open-Meteo) [HTTP]'
        Write-Host '  [2] daily_private  - Hang ngay Private (Local Browser Sources)'
        Write-Host '  [3] daily_all      - Ket hop: daily_public + daily_private'
        Write-Host '  [0] Thoat'
        Write-Host '================================================================' -ForegroundColor Cyan
        $rawInput = Read-Host 'Chon so hoac ket hop (mac dinh 3 = daily_all)'
        if ($null -eq $rawInput) {
            throw 'Khong nhan duoc du lieu tu ban phim (EOF). Hay truyen tham so -Task hoac -NonInteractive.'
        }
        $rawChoice = ([string]$rawInput).Trim()
        if (-not $rawChoice) { $rawChoice = '3' }
        if ($rawChoice -eq '0' -or $rawChoice.ToLowerInvariant() -in @('q', 'quit', 'exit')) {
            Write-Host 'Da thoat.'
            exit 0
        }
        $expandedTasksTask = Expand-CrawlerTasks -RawTasks @($rawChoice)

        if (-not $PSBoundParameters.ContainsKey('Mode')) {
            $modeInput = Read-Host 'Che do chay: [Enter = Execute (crawl + dong bo) | p = Plan (chi kiem tra ke hoach)]'
            if ($null -eq $modeInput) { throw 'Da huy do EOF khi chon che do chay.' }
            $modeChoice = ([string]$modeInput).Trim().ToLowerInvariant()
            if ($modeChoice -eq 'p' -or $modeChoice -eq 'plan') {
                $Mode = 'plan'
            } else {
                $Mode = 'execute'
            }
        }
        if ($Mode -eq 'execute' -and -not $PSBoundParameters.ContainsKey('NoUpload')) {
            $uploadInput = Read-Host 'Upload len Hugging Face va tu xoa file tam? [Enter = Co | n = Khong (giu local)]'
            if ($null -eq $uploadInput) { throw 'Da huy do EOF khi chon upload.' }
            $uploadChoice = ([string]$uploadInput).Trim().ToLowerInvariant()
            if ($uploadChoice -eq 'n' -or $uploadChoice -eq 'no') {
                $NoUpload = $true
            }
        }
    } elseif ($Task.Count -gt 0) {
        $expandedTasksTask = Expand-CrawlerTasks -RawTasks $Task
    } else {
        if (-not $Profile) { $Profile = 'local' }
        if (-not $Scope) { $Scope = 'daily' }
    }

    if ($PSBoundParameters.ContainsKey('HfRevision')) { $env:HF_REVISION = $HfRevision }

    $uploadEnabled = ($Mode -eq 'execute' -and -not $NoUpload)
    $needsPrivatePrep = $false
    if ($Mode -eq 'execute') {
        if ($expandedTasksTask.Count -gt 0) {
            $needsPrivatePrep = $expandedTasksTask -contains 'daily_private'
        } elseif ($Profile -ne 'ci') {
            $needsPrivatePrep = $true
        }
    }

    if ($needsPrivatePrep) {
        $prepareTask = Join-Path $PSScriptRoot 'crawlers\private_crawlers\prepare_launch.ps1'
        if (-not (Test-Path -LiteralPath $prepareTask)) {
            throw 'Thieu thu muc crawlers/private_crawlers. Khoi phuc private subtree hoac chi chay daily_public / -Profile ci.'
        }
        if ($expandedTasksTask -contains 'daily_private') {
            & $prepareTask -PythonExe $PythonExe -Profile 'local' -Scope 'daily' -SelectedSources $selectedSourcesTask
        } elseif ($expandedTasksTask.Count -eq 0 -and $Profile -eq 'local') {
            & $prepareTask -PythonExe $PythonExe -Profile $Profile -Scope $Scope -SelectedSources $selectedSourcesTask
        }
    }

    $argumentsTask = @('-u', '-m', 'crawlers', '--mode', $Mode, '--season-label', $SeasonLabel)
    if ($expandedTasksTask.Count -gt 0) {
        foreach ($t in $expandedTasksTask) { $argumentsTask += @('--task', $t) }
        foreach ($nameTask in $selectedSourcesTask) { $argumentsTask += @('--source', $nameTask) }
        $srcText = if ($selectedSourcesTask.Count -gt 0) { $selectedSourcesTask -join ',' } else { 'all' }
        Write-Host ('[Launcher] tasks={0} | sources={1} | mode={2} | upload_hf={3} | python={4}' -f ($expandedTasksTask -join ','), $srcText, $Mode, $uploadEnabled, $PythonExe) -ForegroundColor Green
    } else {
        $argumentsTask += @('--profile', $Profile, '--scope', $Scope)
        foreach ($nameTask in $selectedSourcesTask) { $argumentsTask += @('--source', $nameTask) }
        Write-Host ('[Launcher] profile={0} | scope={1} | mode={2} | upload_hf={3} | python={4}' -f $Profile, $Scope, $Mode, $uploadEnabled, $PythonExe) -ForegroundColor Green
    }
    if ($RunId) { $argumentsTask += @('--run-id', $RunId) }
    if ($Mode -eq 'execute') {
        if ($uploadEnabled) { $argumentsTask += '--sync' } else { $argumentsTask += '--no-sync' }
    }
    if ($Json) { $argumentsTask += '--json' }

    # Native stderr may contain upload progress/warnings; the process exit code
    # decides success, so normal HF progress must not abort Windows PowerShell.
    $ErrorActionPreference = 'Continue'
    try {
        & $PythonExe @argumentsTask
        $exitCodeTask = $LASTEXITCODE
    } finally {
        $ErrorActionPreference = 'Stop'
    }
    if ($exitCodeTask -ne 0) { Write-Warning ('Crawler returned exit code {0}.' -f $exitCodeTask) }
} catch {
    Write-Host ('ERROR: ' + $_.Exception.Message) -ForegroundColor Red
    $exitCodeTask = 1
} finally {
    $env:HF_REVISION = $originalRevisionTask
    Pop-Location
}
exit $exitCodeTask
