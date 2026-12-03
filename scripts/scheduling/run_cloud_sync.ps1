# Scheduled action: one-way incremental sync of the local raw schema to the cloud replica.
# It never touches the ingest task. Logs go to reports\scheduled_tasks; exit code is Python's.
[CmdletBinding()]
param(
    [string]$Script = '',
    [string[]]$ScriptArguments = @()
)
$ErrorActionPreference = 'Stop'
$root = (Resolve-Path (Join-Path $PSScriptRoot '..\..')).Path
$python = Join-Path $root 'venv\Scripts\python.exe'
if ([string]::IsNullOrEmpty($Script)) { $Script = Join-Path $root 'scripts\cloud\sync_to_cloud.py' }
$logDirectory = Join-Path $root 'reports\scheduled_tasks'
$started = [datetime]::UtcNow
$runId = '{0}-CloudSync-{1}' -f $started.ToString('yyyyMMddTHHmmssfffZ'), $PID
$exitCode = 3
$failureType = $null
try {
    if (!(Test-Path -LiteralPath $python -PathType Leaf)) { throw 'Python venv not found' }
    if (!(Test-Path -LiteralPath $Script -PathType Leaf)) { throw 'Cloud sync script not found' }
    New-Item -ItemType Directory -Path $logDirectory -Force | Out-Null
    # Frequent polling would otherwise pile up logs: drop only this task's files older than 14 days.
    Get-ChildItem -LiteralPath $logDirectory -File -Filter '*-CloudSync-*' -ErrorAction SilentlyContinue |
        Where-Object { $_.LastWriteTime -lt (Get-Date).AddDays(-14) } |
        Remove-Item -Force -ErrorAction SilentlyContinue
    $pythonArguments = @('-B', ('"{0}"' -f $Script)) + $ScriptArguments
    $env:PYTHONIOENCODING = 'utf-8'
    $env:PYTHONUNBUFFERED = '1'
    $process = Start-Process -FilePath $python -ArgumentList $pythonArguments -WorkingDirectory $root -WindowStyle Hidden -Wait -PassThru -RedirectStandardOutput (Join-Path $logDirectory "$runId.stdout.log") -RedirectStandardError (Join-Path $logDirectory "$runId.stderr.log")
    if ($null -eq $process.ExitCode) { throw 'Python process exit status unavailable' }
    $exitCode = [int]$process.ExitCode
} catch {
    # Do not copy exception messages that might contain connection credentials.
    $failureType = $_.Exception.GetType().FullName
    [Console]::Error.WriteLine("Cloud sync task failed: $failureType; inspect local logs")
} finally {
    if (Test-Path -LiteralPath $logDirectory -PathType Container) {
        $status = [ordered]@{
            run_id = $runId
            mode = 'CloudSync'
            started_at = $started.ToString('o')
            finished_at = [datetime]::UtcNow.ToString('o')
            exit_code = $exitCode
            failure_type = $failureType
        }
        try {
            $status | ConvertTo-Json | Set-Content -LiteralPath (Join-Path $logDirectory "$runId.status.json") -Encoding UTF8
        } catch {
            [Console]::Error.WriteLine('Unable to save cloud-sync status')
        }
    }
}
exit $exitCode
