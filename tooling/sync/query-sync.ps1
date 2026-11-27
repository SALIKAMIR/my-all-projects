$t = Get-ScheduledTask -TaskName 'Essenziat Sync'
Write-Host "State: $($t.State)"
$i = Get-ScheduledTaskInfo -TaskName 'Essenziat Sync'
Write-Host "LastRun: $($i.LastRunTime)"
Write-Host "LastResult: $($i.LastTaskResult)"
$acts = $t.Actions
Write-Host "Action: $($acts.Execute) $($acts.Arguments)"
