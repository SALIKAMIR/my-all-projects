$task = Get-ScheduledTask -TaskName 'Essenziat Sync'
Write-Host "TaskName : $($task.TaskName)"
Write-Host "State    : $($task.State)"
Write-Host "Trigger  : $($task.Triggers.CimClass.CimClassName)"
Write-Host "Action   : $($task.Actions.Execute) $($task.Actions.Arguments)"
$info = Get-ScheduledTaskInfo -TaskName 'Essenziat Sync'
Write-Host "LastRun  : $($info.LastRunTime)"
Write-Host "LastResult: $($info.LastTaskResult)"
Write-Host "NextRun  : $($info.NextRunTime)"
