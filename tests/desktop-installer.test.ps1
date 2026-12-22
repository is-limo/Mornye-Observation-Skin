param([string]$PackageDirectory, [ValidateSet('0.4.0','0.4.1','0.4.2','0.4.3','0.4.4')][string]$FromVersion = '0.4.4')
$ErrorActionPreference = 'Stop'
$repo = Split-Path -Parent $PSScriptRoot
$testRoot = Join-Path $repo ('work\installer-test-' + [Guid]::NewGuid().ToString('N'))
$pluginBuild = Join-Path $repo 'dist\desktop'
if ($PackageDirectory) {
  $repo = (Resolve-Path -LiteralPath $PackageDirectory).Path
  $pluginBuild = Join-Path $repo 'desktop-plugin'
}
$testApp = Join-Path $testRoot 'app'
$testData = Join-Path $testRoot 'data'
$profileDir = Join-Path $testData 'profiles\desktop'
New-Item -ItemType Directory -Path (Join-Path $testApp 'resources'), $profileDir -Force | Out-Null
$utf8 = New-Object Text.UTF8Encoding($false)
[IO.File]::WriteAllText((Join-Path $testApp 'DeepSeek Harness.exe'), 'test fixture', $utf8)
function Write-TestArchive([string]$Version) {
  $manifest = $utf8.GetBytes('{"name":"@deepseek-ai/dsh-desktop","version":"' + $Version + '"}')
  $header = $utf8.GetBytes('{"files":{"package.json":{"size":' + $manifest.Length + ',"offset":"0"}}}')
  $padded = [int]([Math]::Ceiling(($header.Length + 4) / 4.0) * 4)
  $stream = [IO.File]::Create((Join-Path $testApp 'resources\app.asar'))
  $writer = New-Object IO.BinaryWriter($stream)
  $writer.Write([uint32]4); $writer.Write([uint32]($padded + 4)); $writer.Write([uint32]$padded); $writer.Write([uint32]$header.Length)
  $writer.Write($header)
  for ($n = $header.Length + 4; $n -lt $padded; $n++) { $writer.Write([byte]0) }
  $writer.Write($manifest); $writer.Dispose(); $stream.Dispose()
}
$manifestPath = Join-Path $profileDir 'package.json'
$original = '{"name":"dsh-profile-desktop","private":true,"dependencies":{"other-plugin":"file:../other"},"dsh":{"profile":{"bundles":["@deepseek-ai/dsh-base","@deepseek-ai/dsh-web-app","other-plugin"]}}}'
[IO.File]::WriteAllText($manifestPath, $original, $utf8)
[IO.File]::WriteAllText((Join-Path $profileDir 'cordis.patch.yml'), '# preserve exactly', $utf8)
Write-TestArchive '0.3.0-rc.4'
& (Join-Path $repo 'install-desktop.ps1') -DshPath $testApp -DshHome $testData -CheckOnly
if (Test-Path -LiteralPath (Join-Path $testData 'extensions')) { throw 'CheckOnly changed files' }
# A first install must not leave a half-created extension that prevents retry.
$heldSource = [IO.File]::Open((Join-Path $pluginBuild 'client.js'), [IO.FileMode]::Open, [IO.FileAccess]::Read, [IO.FileShare]::None)
try {
  $blocked = $false
  try { & (Join-Path $repo 'install-desktop.ps1') -DshPath $testApp -DshHome $testData }
  catch { $blocked = $true }
  if (-not $blocked) { throw 'Unexpected install while the source client was unreadable' }
} finally { $heldSource.Dispose() }
foreach ($path in @('extensions\dsh-mornye-desktop-skin', 'profiles\desktop\node_modules\dsh-mornye-desktop-skin',
                      'profiles\desktop\.mornye-desktop-skin-state.json', 'profiles\desktop\lock')) {
  if (Test-Path -LiteralPath (Join-Path $testData $path)) { throw "Failed first install left $path" }
}
if ([IO.File]::ReadAllText($manifestPath) -cne $original) { throw 'Failed first install changed profile' }
& (Join-Path $repo 'install-desktop.ps1') -DshPath $testApp -DshHome $testData
$installed = Get-Content -LiteralPath $manifestPath -Raw | ConvertFrom-Json
if ($installed.dsh.profile.bundles -notcontains 'dsh-mornye-desktop-skin') { throw 'Missing skin bundle' }
if (-not (Test-Path -LiteralPath (Join-Path $profileDir 'node_modules\dsh-mornye-desktop-skin\client.js'))) { throw 'Missing client payload' }
try { & (Join-Path $repo 'install-desktop.ps1') -DshPath $testApp -DshHome $testData; throw 'duplicate unexpectedly installed' }
catch { if ($_.Exception.Message -notmatch 'already exists') { throw } }
& (Join-Path $repo 'uninstall-desktop.ps1') -DshPath $testApp -DshHome $testData
if ([IO.File]::ReadAllText($manifestPath) -cne $original) { throw 'Original manifest was not restored byte for byte' }
if ([IO.File]::ReadAllText((Join-Path $profileDir 'cordis.patch.yml')) -cne '# preserve exactly') { throw 'User patch changed' }
& (Join-Path $repo 'install-desktop.ps1') -DshPath $testApp -DshHome $testData
$modified = Get-Content -LiteralPath $manifestPath -Raw | ConvertFrom-Json
$modified.dependencies | Add-Member -NotePropertyName 'later-plugin' -NotePropertyValue '1.0.0'
$modified.dsh.profile.bundles += 'later-plugin'
[IO.File]::WriteAllText($manifestPath, ($modified | ConvertTo-Json -Depth 20), $utf8)
# Simulate DSH updating its own profile after a managed skin installation.
$beforeUpgrade = [IO.File]::ReadAllText($manifestPath)
$stateFile = Join-Path $profileDir '.mornye-desktop-skin-state.json'
$extensionDir = Join-Path $testData 'extensions\dsh-mornye-desktop-skin'
$moduleDir = Join-Path $profileDir 'node_modules\dsh-mornye-desktop-skin'
$state = [IO.File]::ReadAllText($stateFile) | ConvertFrom-Json
$state.version = $FromVersion
[IO.File]::WriteAllText($stateFile, ($state | ConvertTo-Json -Depth 20), $utf8)
foreach ($directory in @($extensionDir, $moduleDir)) {
  $pluginFile = Join-Path $directory 'package.json'
  $plugin = [IO.File]::ReadAllText($pluginFile) | ConvertFrom-Json
  $plugin.version = $FromVersion
  if ($FromVersion -notin @('0.4.3','0.4.4')) { $plugin.mornye.desktopVersion = '0.1.7-rc.2' }
  [IO.File]::WriteAllText($pluginFile, ($plugin | ConvertTo-Json -Depth 20), $utf8)
  [IO.File]::WriteAllText((Join-Path $directory 'client.js'), '// previous client', $utf8)
}
$installerPath = Join-Path $repo 'install-desktop.ps1'
$moduleClient = Join-Path $moduleDir 'client.js'
& $installerPath -DshPath $testApp -DshHome $testData -Upgrade -CheckOnly
if ([IO.File]::ReadAllText($moduleClient) -ne '// previous client') { throw 'Upgrade check wrote the client' }
[IO.File]::WriteAllText($moduleClient, '// locally edited', $utf8)
try { & $installerPath -DshPath $testApp -DshHome $testData -Upgrade; throw 'Divergent plugin copies were overwritten' }
catch { if ($_.Exception.Message -notmatch 'differ') { throw } }
if ([IO.File]::ReadAllText($moduleClient) -ne '// locally edited') { throw 'Local edits lost' }
[IO.File]::WriteAllText($moduleClient, '// previous client', $utf8)
$lockFile = Join-Path $profileDir 'lock'
[IO.File]::WriteAllText($lockFile, 'busy', $utf8)
try { & $installerPath -DshPath $testApp -DshHome $testData -Upgrade; throw 'Ignored profile lock' }
catch { if ($_.Exception.Message -notmatch 'locked') { throw } }
if ([IO.File]::ReadAllText($lockFile) -ne 'busy') { throw 'Foreign lock changed' }
Remove-Item -LiteralPath $lockFile
# A sharing violation in the second copy must also undo the first copy.
$held = [IO.File]::Open($moduleClient, [IO.FileMode]::Open, [IO.FileAccess]::Read, [IO.FileShare]::Read)
try {
  $blocked = $false
  try { & $installerPath -DshPath $testApp -DshHome $testData -Upgrade }
  catch { $blocked = $true }
  if (-not $blocked) { throw 'Unexpected success while the client was locked' }
} finally { $held.Dispose() }
if ([IO.File]::ReadAllText((Join-Path $extensionDir 'client.js')) -cne '// previous client' -or
    [IO.File]::ReadAllText($moduleClient) -cne '// previous client' -or
    ([IO.File]::ReadAllText($stateFile) | ConvertFrom-Json).version -ne $FromVersion) { throw 'Partial upgrade was not rolled back' }
& $installerPath -DshPath $testApp -DshHome $testData -Upgrade
if ([IO.File]::ReadAllText($manifestPath) -cne $beforeUpgrade) { throw 'Upgrade changed desktop profile' }
$afterState = [IO.File]::ReadAllText($stateFile) | ConvertFrom-Json
if ($afterState.version -ne '0.4.5' -or $afterState.originalManifestBase64 -cne $state.originalManifestBase64 -or $afterState.installedManifestSha256 -ne $state.installedManifestSha256) { throw 'Upgrade lost original recovery data' }
foreach ($directory in @($extensionDir, $moduleDir)) {
  foreach ($file in @('package.json', 'client.js', 'index.js', 'cordis.patch.yml')) {
    if ((Get-FileHash -LiteralPath (Join-Path $directory $file)).Hash -ne (Get-FileHash -LiteralPath (Join-Path $pluginBuild $file)).Hash) { throw "Incorrect upgrade: $file" }
  }
}
if (Test-Path -LiteralPath $lockFile) { throw 'Upgrade leaked the profile lock' }
& (Join-Path $repo 'uninstall-desktop.ps1') -DshPath $testApp -DshHome $testData
$after = Get-Content -LiteralPath $manifestPath -Raw | ConvertFrom-Json
if ($after.dependencies.'later-plugin' -ne '1.0.0' -or $after.dependencies.'other-plugin' -ne 'file:../other') { throw 'Uninstall lost other plugin changes' }
Write-TestArchive '0.3.0-rc.3'
try { & (Join-Path $repo 'install-desktop.ps1') -DshPath $testApp -DshHome $testData; throw 'wrong version unexpectedly installed' }
catch { if ($_.Exception.Message -notmatch 'requires desktop') { throw } }
Write-Host 'Desktop installer checks passed: dry run, offline install, duplicate guard, exact rollback, managed upgrade, drift and lock guards, preservation of later changes, version guard.'
