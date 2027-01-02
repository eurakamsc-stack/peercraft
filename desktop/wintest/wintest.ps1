# Windows test of a new PeerCraft installer (run by the desktop workflow on pull requests).
#   1. Old release, Microsoft C runtime present: install, open, make a test shop with a listing.
#   2. Take the runtime away (like a fresh Windows): the old release must fail to open
#      (shows the test really reproduces the bug people saw).
#   3. Install the new version over the old one: it must open, and the shop and listing are still there.
#   4. Fresh start of the new version (no earlier data): it must open and can make a shop.
#   5. Fresh start again: a shop opened in the browser comes over with its backup file.
# The app is pointed at an unreachable meeting point (bootstrap), so it finds no other PeerCraft
# and the test shop never reaches the real network. (On the build machine the app quits at once
# when both --bootstrap-url and --relay-url are given, so only the bootstrap is changed.)
param([string]$OldSetup, [string]$NewSetup, [string]$OldVersion, [string]$NewVersion)
$ErrorActionPreference = 'Stop'
$exe = Join-Path $env:LOCALAPPDATA 'Programs\com.peercraft.app\com.peercraft.app.exe'
$data = Join-Path $env:APPDATA 'com.peercraft.app'
$drive = Join-Path $PSScriptRoot 'drive.cjs'
$fullPath = $env:PATH

function Stop-PeerCraft {
  Get-Process -ErrorAction SilentlyContinue | Where-Object { $_.ProcessName -match 'com\.peercraft\.app|holochain|lair-keystore|kitsune2' } | Stop-Process -Force -ErrorAction SilentlyContinue
  Start-Sleep 5
}
function Install($setup) {
  Write-Host "installing $setup"
  $p = Start-Process $setup -ArgumentList '/S' -Wait -PassThru
  if ($p.ExitCode -ne 0) { throw "installer exit code $($p.ExitCode)" }
  if (-not (Test-Path $exe)) { throw "not installed: $exe" }
  Write-Host "installed: $((Get-Item $exe).VersionInfo.ProductVersion)"
}
function Start-PeerCraft {
  # A bare PATH, so no copy of the runtime in a tool folder of this build machine is found.
  $env:PATH = 'C:\Windows\system32;C:\Windows;C:\Windows\System32\WindowsPowerShell\v1.0'
  # --holochain-wasm-log takes the next word as its value, so Kangaroo accepts the
  # Chromium switch that follows; Chromium reads it as the DevTools port.
  $env:ELECTRON_ENABLE_LOGGING = '1'
  $script:run++
  $script:proc = Start-Process $exe -PassThru -RedirectStandardOutput "app-out-$script:run.txt" -RedirectStandardError "app-err-$script:run.txt" `
    -ArgumentList '--holochain-wasm-log', '--remote-debugging-port=9222', '--bootstrap-url', 'http://127.0.0.1:9'
  $env:PATH = $fullPath
  Start-Sleep 15
  Write-Host "app process $($script:proc.Id) exited: $($script:proc.HasExited) $(if ($script:proc.HasExited) { $script:proc.ExitCode })"
  Get-Process -ErrorAction SilentlyContinue | Where-Object { $_.ProcessName -match 'peercraft|holochain|lair' } | ForEach-Object { Write-Host "  running: $($_.ProcessName) $($_.Id)" }
}
function Show-AppOutput {
  foreach ($f in "app-out-$script:run.txt", "app-err-$script:run.txt") {
    if (Test-Path $f) { Write-Host "--- $f (last lines)"; Get-Content $f -Tail 25 | ForEach-Object { Write-Host "  $_" } }
  }
  $logs = Get-ChildItem $data -Recurse -Filter '*.log' -ErrorAction SilentlyContinue | Where-Object { $_.FullName -match '\\logs\\' }
  foreach ($l in $logs) { Write-Host "--- $($l.FullName) (last lines)"; Get-Content $l.FullName -Tail 15 | ForEach-Object { Write-Host "  $($_.Substring(0, [Math]::Min(300, $_.Length)))" } }
}
$script:run = 0
function Drive($phase, $version) {
  node $drive $phase $version 2>&1 | Out-Host
  $ok = $LASTEXITCODE -eq 0
  Save-Screen "$phase-desktop" | Out-Null
  Show-AppOutput | Out-Null
  return $ok
}
function Save-Screen($name) {
  Add-Type -AssemblyName System.Windows.Forms, System.Drawing
  $r = [System.Windows.Forms.Screen]::PrimaryScreen.Bounds
  $bmp = New-Object System.Drawing.Bitmap $r.Width, $r.Height
  [System.Drawing.Graphics]::FromImage($bmp).CopyFromScreen($r.Location, [System.Drawing.Point]::Empty, $r.Size)
  New-Item -ItemType Directory -Force shots | Out-Null
  $bmp.Save("shots\$name.png")
}
function Show-Runtime($label) {
  Write-Host "--- vcruntime140.dll on this machine ($label):"
  Get-ChildItem C:\Windows\System32 -Filter 'vcruntime140*.dll' -ErrorAction SilentlyContinue | ForEach-Object { Write-Host "  System32\$($_.Name)" }
  Get-ChildItem (Split-Path $exe) -Recurse -Filter 'vcruntime140*.dll' -ErrorAction SilentlyContinue | ForEach-Object { Write-Host "  app: $($_.FullName)" }
}
$results = [ordered]@{}

# 1. Old version with the runtime present.
Remove-Item -Recurse -Force $data -ErrorAction SilentlyContinue
Install $OldSetup
Show-Runtime 'start'
Start-PeerCraft
$results["1. v$OldVersion opens with the runtime, test shop + listing created"] = Drive 'create' $OldVersion
Stop-PeerCraft

# 2. Take the Microsoft C runtime away.
foreach ($n in 'vcruntime140.dll', 'vcruntime140_1.dll', 'msvcp140.dll', 'msvcp140_1.dll', 'msvcp140_2.dll') {
  $f = "C:\Windows\System32\$n"
  if (Test-Path $f) {
    takeown /f $f /a | Out-Null
    icacls $f /grant '*S-1-5-32-544:F' | Out-Null
    Rename-Item $f "$n.wintest-removed"
  }
}
Show-Runtime 'after removing it'
if (Test-Path C:\Windows\System32\vcruntime140.dll) { throw 'could not remove vcruntime140.dll' }
Start-PeerCraft
if ([version]$OldVersion -lt [version]'0.9.5') {
  $results["2. v$OldVersion does NOT open without the runtime (the reported bug)"] = Drive 'fails' ''
} else {
  # From 0.9.5 the app carries its own runtime: the old version must still open.
  $results["2. v$OldVersion opens without the runtime (it carries its own), shop + listing there"] = Drive 'check' $OldVersion
}
Stop-PeerCraft

# 3. New version installed over the old one, still without the runtime.
Install $NewSetup
Show-Runtime 'new version installed'
Start-PeerCraft
$results["3. v$NewVersion over v$OldVersion opens without the runtime, shop + listing still there"] = Drive 'check' $NewVersion
Stop-PeerCraft

# 4. New version on a computer with no earlier PeerCraft data.
# The app also keeps a copy of the shop outside its data folder, to bring it back by itself
# after a big update (desktop/pc-carry.ts): put that aside too, or the shop comes back.
function Set-Aside($label) {
  if (Test-Path $data) { Rename-Item $data "$data.from-$label" }
  Get-ChildItem $env:APPDATA -Filter 'peercraft-shop-carry*.json' -ErrorAction SilentlyContinue |
    ForEach-Object { Rename-Item $_.FullName ($_.Name + ".from-$label") }
}
Set-Aside 'update-test'
Start-PeerCraft
$results["4. v$NewVersion fresh start without the runtime, makes a shop + listing"] = Drive 'create' $NewVersion
Stop-PeerCraft

# 5. A browser seller moves to the app: first start, then the (big, locked) backup file.
Set-Aside 'fresh-test'
Start-PeerCraft
$results["5. v$NewVersion fresh start, a browser shop comes over with its backup file"] = Drive 'move' $NewVersion
Stop-PeerCraft

$md = "## Windows test (no Microsoft C runtime)`n`n"
$failed = $false
foreach ($k in $results.Keys) {
  $md += "- $(if ($results[$k]) { 'PASS' } else { 'FAIL' }): $k`n"
  if (-not $results[$k]) { $failed = $true }
  Write-Host "$(if ($results[$k]) { 'PASS' } else { 'FAIL' }): $k"
}
if ($env:GITHUB_STEP_SUMMARY) { Add-Content $env:GITHUB_STEP_SUMMARY $md }
if ($failed) { exit 1 }
