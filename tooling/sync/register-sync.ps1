# Register the ESSENZIAT sync agent to start at Windows logon.
# Run this script elevated (UAC). Safe to re-run: /F overwrites.
$node = 'C:\Program Files\nodejs\node.exe'
$root = 'C:\Users\musar\OneDrive\Desktop\my all projects'
$script = Join-Path $root 'tooling\sync\agent.mjs'
$inner = "`"$node`" `"$script`" start --apply --root `"$root`""
$tr = "`"$inner`""
Write-Host "TR = $tr"
& schtasks /Create /SC ONLOGON /TN 'Essenziat Sync' /TR $tr /F
if ($LASTEXITCODE -ne 0) { throw "schtasks failed with exit $LASTEXITCODE" }
Write-Host 'Registered. Task will start at next logon.'
