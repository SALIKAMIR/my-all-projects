Start-ScheduledTask -TaskName 'Essenziat Sync'
Start-Sleep -Seconds 2
$task = Get-ScheduledTask -TaskName 'Essenziat Sync'
Write-Host "State after start: $($task.State)"
$info = Get-ScheduledTaskInfo -TaskName 'Essenziat Sync'
Write-Host "LastRun  : $($info.LastRunTime)"
Write-Host "LastResult: $($info.LastTaskResult)"
