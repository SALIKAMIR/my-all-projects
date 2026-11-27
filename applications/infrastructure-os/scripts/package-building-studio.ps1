# Package the Building Studio module into a clean ZIP.
#
#   powershell -ExecutionPolicy Bypass -File scripts/package-building-studio.ps1
#
# The archive contains only the studio module plus a manifest of the main
# application dependencies it expects. Secrets, databases, logs, build output
# and node_modules are never included.

$ErrorActionPreference = "Stop"
$root = Split-Path -Parent $PSScriptRoot
Set-Location $root

$out = Join-Path $root "building-studio-package.zip"
$stage = Join-Path $root ".package-studio"
if (Test-Path $out) { Remove-Item $out -Force }
if (Test-Path $stage) { Remove-Item $stage -Recurse -Force }

$target = Join-Path $stage "building-studio"
New-Item -ItemType Directory -Path $target -Force | Out-Null

Copy-Item (Join-Path $root "building-studio\src") (Join-Path $target "src") -Recurse
Copy-Item (Join-Path $root "building-studio\docs") (Join-Path $target "docs") -Recurse
Copy-Item (Join-Path $root "building-studio\README.md") $target
Copy-Item (Join-Path $root "building-studio\package.json") $target
Copy-Item (Join-Path $root "building-studio\tsconfig.json") $target

Get-ChildItem $target -Recurse -Directory -Filter "node_modules" | Remove-Item -Recurse -Force
Get-ChildItem $target -Recurse -File | Where-Object { $_.Name -match '^\.env' -or $_.Extension -eq '.log' -or $_.Extension -eq '.map' } | Remove-Item -Force

$dependencyManifest = @'
# Building Studio external dependencies

These are main-application modules the studio imports. They are intentionally
NOT copied into this package so there is a single implementation.

| Import | Purpose |
|---|---|
| `@/lib/api` | Shared HTTP client, query helpers and error envelope handling |
| `@/lib/format` | Indian currency/number/date/quantity formatting |
| `@/lib/navigation` | Re-exports the studio tab list for the app shell |
| `@/lib/types` | Shared domain types |
| `@/components/ui/primitives` | Buttons, inputs, tabs, badges, empty states |
| `@/components/ui/table` | Data table |
| `@/components/ui/overlay` | Modal/Dialog/Confirm |
| `@/components/ui/toast` | Toast notifications |
| `@/components/ProjectPicker` | Project selection |
| `@/store/auth` | Current local user, company and permissions |
| `server/modules/engineering/model-sync.ts` | Authoritative drawing → model sync |

External packages: react, react-dom, react-router-dom, @tanstack/react-query,
three, lucide-react.

Rebuild instructions: place `building-studio/` at the repository root of the
main application, keep the `@studio` Vite alias and the tsconfig path mapping,
then run `npm run dev`.
'@
Set-Content -Path (Join-Path $stage "BUILDING-STUDIO-DEPENDENCIES.md") -Value $dependencyManifest -Encoding UTF8

Compress-Archive -Path (Join-Path $stage "*") -DestinationPath $out -CompressionLevel Optimal
Remove-Item $stage -Recurse -Force

Write-Host "Created $out"
Get-ChildItem $out | Select-Object Name, Length
