# Register the ESSENZIAT sync agent to start at Windows logon.
# Run this script elevated (UAC). Safe to re-run: -Force overwrites.
# schtasks /TR cannot quote a command line that contains spaces in both the
# executable and the arguments, so the Task Scheduler PowerShell cmdlets are used;
# they are the supported equivalent and store the same ONLOGON trigger.
$node = 'C:\Program Files\nodejs\node.exe'
$root = 'C:\Users\musar\OneDrive\Desktop\my all projects'
$script = Join-Path $root 'tooling\sync\agent.mjs'
$action = New-ScheduledTaskAction -Execute $node -Argument "`"$script`" start --apply --root `"$root`""
$trigger = New-ScheduledTaskTrigger -AtLogOn
$principal = New-ScheduledTaskPrincipal -UserId $env:USERNAME -LogonType Interactive -RunLevel Highest
$settings = New-ScheduledTaskSettingsSet -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries -StartWhenAvailable
Register-ScheduledTask -TaskName 'Essenziat Sync' -Action $action -Trigger $trigger -Principal $principal -Settings $settings -Force | Out-Null
if (-not (Get-ScheduledTask -TaskName 'Essenziat Sync' -ErrorAction SilentlyContinue)) { throw 'registration failed' }
Write-Host 'Registered: Essenziat Sync (ONLOGON, apply mode, every 5s).'
Write-Host "Action: $node `"$script`" start --apply --root `"$root`""
