[CmdletBinding()]
param()
$ErrorActionPreference = 'Stop'
. (Join-Path $PSScriptRoot 'desktop-common.ps1')
$repo = Split-Path -Parent $PSScriptRoot
$plugin = Read-Json (Join-Path $repo 'desktop\package.json')
$version = $plugin.version
if ($plugin.name -ne $script:MornyeName -or $version -ne $script:MornyeVersion -or $plugin.mornye.desktopVersion -ne $script:RequiredDesktop) {
  throw 'Desktop package and installer version must match.'
}
& node (Join-Path $PSScriptRoot 'build-desktop.mjs')
if ($LASTEXITCODE -ne 0) { throw 'Desktop build failed.' }
$releaseDir = Join-Path $repo 'dist\releases'
$packageName = "Mornye-Observation-Skin-Desktop-$version"
$stage = Join-Path $repo ('work\release-stage-' + [Guid]::NewGuid().ToString('N'))
$package = Join-Path $stage $packageName
New-Item -ItemType Directory -Path $package, (Join-Path $package 'scripts'), (Join-Path $package 'docs'), $releaseDir -Force | Out-Null
foreach ($file in @('install-desktop.ps1','uninstall-desktop.ps1','README.desktop.zh-CN.md','LICENSE','ASSETS-NOTICE.md','PRIVACY.md','CHANGELOG.md')) {
  Copy-Item -LiteralPath (Join-Path $repo $file) -Destination $package
}
Copy-Item -LiteralPath (Join-Path $PSScriptRoot 'desktop-common.ps1') -Destination (Join-Path $package 'scripts')
Copy-Item -LiteralPath (Join-Path $repo 'docs\desktop-preview.png') -Destination (Join-Path $package 'docs')
Copy-Item -LiteralPath (Join-Path $repo 'docs\desktop-parity.zh-CN.md') -Destination (Join-Path $package 'docs')
$payload = New-Item -ItemType Directory -Path (Join-Path $package 'desktop-plugin')
foreach ($file in $script:PluginFiles) {
  Copy-Item -LiteralPath (Join-Path $repo "dist\desktop\$file") -Destination $payload.FullName
}
$entries = @(Get-ChildItem -LiteralPath $package -File -Recurse | Sort-Object FullName | ForEach-Object {
  $relative = $_.FullName.Substring($package.Length + 1).Replace('\', '/')
  (Get-FileHash -LiteralPath $_.FullName -Algorithm SHA256).Hash.ToLowerInvariant() + '  ' + $relative
})
$utf8 = New-Object Text.UTF8Encoding($false)
[IO.File]::WriteAllText((Join-Path $package 'SHA256SUMS.txt'), (($entries -join "`n") + "`n"), $utf8)
$zip = Join-Path $releaseDir ($packageName + '.zip')
Compress-Archive -LiteralPath $package -DestinationPath $zip -Force
$hash = (Get-FileHash -LiteralPath $zip -Algorithm SHA256).Hash.ToLowerInvariant()
[IO.File]::WriteAllText(($zip + '.sha256'), ($hash + '  ' + [IO.Path]::GetFileName($zip) + "`n"), $utf8)
Write-Host "Packaged: $zip"
Write-Host "SHA256: $hash"
