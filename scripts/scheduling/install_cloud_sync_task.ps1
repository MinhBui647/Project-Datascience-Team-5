# Preview or install the scheduled one-way sync from local PostgreSQL to the cloud replica.
# Default is PREVIEW ONLY. This file never edits the ingest task or its scripts.
[CmdletBinding()]
param(
    [ValidatePattern('^([01][0-9]|2[0-3]):[0-5][0-9]$')]
    [string]$At = '19:10',
    [ValidateRange(5, 240)]
    [int]$EveryMinutes = 30,
    [ValidateRange(1, 23)]
    [int]$ForHours = 6,
    [ValidateRange(1, 120)]
    [int]$LogonDelayMinutes = 10,
    [ValidateRange(1, 12)]
    [int]$LogonForHours = 4,
    [string]$TaskName = 'EPL Raw Storage - Cloud Sync',
    [switch]$Install,
    [switch]$Replace,
    [switch]$Remove
)
$ErrorActionPreference = 'Stop'
$root = (Resolve-Path (Join-Path $PSScriptRoot '..\..')).Path
$python = Join-Path $root 'venv\Scripts\python.exe'
$wrapper = Join-Path $PSScriptRoot 'run_cloud_sync.ps1'
$syncScript = Join-Path $root 'scripts\cloud\sync_to_cloud.py'
if ($Remove) {
    if ($null -eq (Get-ScheduledTask -TaskName $TaskName -ErrorAction SilentlyContinue)) { Write-Host 'Task not found; nothing to remove'; return }
    Unregister-ScheduledTask -TaskName $TaskName -Confirm:$false
    Write-Host "TASK REMOVED: $TaskName"
    return
}
if (!(Test-Path -LiteralPath $python)) { throw 'Python venv not found' }
if (!(Test-Path -LiteralPath $syncScript)) { throw 'Cloud sync script not found' }
if (!(Test-Path -LiteralPath $wrapper)) { throw 'Cloud sync wrapper not found' }
$timeValue = [datetime]::ParseExact($At, 'HH:mm', [cultureinfo]::InvariantCulture)
Write-Host "Task name: $TaskName"
Write-Host "Trigger 1 (Windows local timezone $([TimeZoneInfo]::Local.Id)): daily at $At, repeat every $EveryMinutes min for $ForHours h"
Write-Host "Trigger 2: at every logon, after $LogonDelayMinutes min, repeat every $EveryMinutes min for $LogonForHours h (covers a late PC start / ingest catch-up)"
Write-Host 'A run with nothing new locally ends in ~1 second and never contacts the cloud'
Write-Host "Project directory: $root"
Write-Host "Script: $syncScript (skips while an ingest is in progress; never deletes target rows)"
Write-Host "Cloud settings: $(Join-Path $root '.env.cloud') (CLOUD_DATABASE_URL; keep it out of git)"
Write-Host "Logs: $(Join-Path $root 'reports\scheduled_tasks') and $(Join-Path $root 'reports\cloud_sync')"
Write-Host 'Requires a logged-in Windows session; overlapping runs are ignored; independent of the ingest task'
if ($Replace) { Write-Host 'Existing task with this name will be replaced when -Install is used' }
if (!$Install) {
    Write-Host 'PREVIEW ONLY: add -Install to register the task.'
    return
}
$existing = Get-ScheduledTask -TaskName $TaskName -ErrorAction SilentlyContinue
if ($null -ne $existing -and !$Replace) { throw 'Task already exists; use -Replace -Install after reviewing the preview.' }
if ($null -ne $existing -and $existing.State -eq 'Running') { throw 'Task is running; wait before replacing it.' }
$powershell = Join-Path $env:SystemRoot 'System32\WindowsPowerShell\v1.0\powershell.exe'
$arguments = '-NoProfile -NonInteractive -WindowStyle Hidden -ExecutionPolicy Bypass -File "{0}"' -f $wrapper
$action = New-ScheduledTaskAction -Execute $powershell -Argument $arguments -WorkingDirectory $root
$user = [System.Security.Principal.WindowsIdentity]::GetCurrent().Name
$interval = New-TimeSpan -Minutes $EveryMinutes
$daily = New-ScheduledTaskTrigger -Daily -At $timeValue
$daily.Repetition = (New-ScheduledTaskTrigger -Once -At $timeValue -RepetitionInterval $interval -RepetitionDuration (New-TimeSpan -Hours $ForHours)).Repetition
$logon = New-ScheduledTaskTrigger -AtLogOn -User $user
$logon.Delay = 'PT{0}M' -f $LogonDelayMinutes
$logon.Repetition = (New-ScheduledTaskTrigger -Once -At $timeValue -RepetitionInterval $interval -RepetitionDuration (New-TimeSpan -Hours $LogonForHours)).Repetition
$trigger = @($daily, $logon)
$settings = New-ScheduledTaskSettingsSet -StartWhenAvailable -MultipleInstances IgnoreNew -ExecutionTimeLimit (New-TimeSpan -Minutes 45) -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries
$principal = New-ScheduledTaskPrincipal -UserId $user -LogonType Interactive -RunLevel Limited
Register-ScheduledTask -TaskName $TaskName -Action $action -Trigger $trigger -Settings $settings -Principal $principal -Force:$Replace | Out-Null
Write-Host 'TASK REGISTRATION: PASS (CloudSync)'
Get-ScheduledTask -TaskName $TaskName | Select-Object TaskName,State
