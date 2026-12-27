Set-StrictMode -Version Latest
$ErrorActionPreference = 'Stop'
$script:MornyeName = 'dsh-mornye-desktop-skin'
$script:MornyeVersion = '0.5.0'
$script:SupportedDesktops = @('0.3.0-rc.5', '0.4.0-rc.1')
# Rollback verifies package ownership through the manifest before removing files.
$script:PluginFiles = @('package.json', 'index.js', 'cordis.patch.yml', 'client.js')
$script:Utf8 = New-Object System.Text.UTF8Encoding($false)

function Get-MornyePaths([string]$DshPath, [string]$DshHome) {
  if ([string]::IsNullOrWhiteSpace($DshPath)) {
    $running = Get-Process -Name 'DeepSeek Harness' -ErrorAction SilentlyContinue | Select-Object -First 1
    if ($null -ne $running -and $running.Path) { $DshPath = Split-Path -Parent $running.Path }
  }
  if ([string]::IsNullOrWhiteSpace($DshPath)) { throw 'Specify -DshPath with the folder containing DeepSeek Harness.exe.' }
  if ([string]::IsNullOrWhiteSpace($DshHome)) { $DshHome = $env:DSH_HOME }
  if ([string]::IsNullOrWhiteSpace($DshHome)) { $DshHome = Join-Path ([Environment]::GetFolderPath('UserProfile')) '.dsh' }
  $app = [IO.Path]::GetFullPath($DshPath)
  $dataRoot = [IO.Path]::GetFullPath($DshHome)
  $profile = Join-Path $dataRoot 'profiles\desktop'
  return [PSCustomObject]@{
    App = $app; Home = $dataRoot; Profile = $profile
    Exe = Join-Path $app 'DeepSeek Harness.exe'
    Asar = Join-Path $app 'resources\app.asar'
    Manifest = Join-Path $profile 'package.json'
    Extension = Join-Path $dataRoot ('extensions\' + $script:MornyeName)
    Module = Join-Path $profile ('node_modules\' + $script:MornyeName)
    State = Join-Path $profile '.mornye-desktop-skin-state.json'
  }
}
function Assert-Stopped($Paths) {
  foreach ($process in @(Get-Process -Name 'DeepSeek Harness' -ErrorAction SilentlyContinue)) {
    if (-not $process.Path -or $process.Path -eq $Paths.Exe) { throw 'Fully quit DeepSeek Harness (including the tray) before changing the skin.' }
  }
}
function Assert-DesktopVersion($Paths) {
  if (-not (Test-Path -LiteralPath $Paths.Exe -PathType Leaf)) { throw 'DeepSeek Harness.exe was not found in -DshPath.' }
  $stream = [IO.File]::OpenRead($Paths.Asar)
  $reader = New-Object IO.BinaryReader($stream)
  try {
    $sizeSize = $reader.ReadUInt32(); $headerSize = $reader.ReadUInt32()
    $headerPayload = $reader.ReadUInt32(); $jsonSize = $reader.ReadUInt32()
    if ($sizeSize -ne 4 -or $jsonSize -gt 33554432 -or $headerSize -lt ($jsonSize + 8)) { throw 'Unsupported ASAR header.' }
    $header = $script:Utf8.GetString($reader.ReadBytes($jsonSize)) | ConvertFrom-Json
    $entry = $header.files.'package.json'
    if ($entry.size -gt 1048576) { throw 'Unexpected desktop manifest size.' }
    $null = $stream.Seek(8 + [long]$headerSize + [long]$entry.offset, [IO.SeekOrigin]::Begin)
    $manifest = $script:Utf8.GetString($reader.ReadBytes($entry.size)) | ConvertFrom-Json
    if ($manifest.name -cne '@deepseek-ai/dsh-desktop' -or $manifest.version -isnot [string] -or $script:SupportedDesktops -cnotcontains $manifest.version) {
      throw "This release requires desktop $($script:SupportedDesktops -join ' or '); found $($manifest.name) $($manifest.version)."
    }
    return $manifest.version
  } finally { $reader.Dispose(); $stream.Dispose() }
}
function Assert-MornyePackage($Package) {
  if ($Package.name -cne $script:MornyeName -or $Package.version -cne $script:MornyeVersion -or
      $Package.mornye.desktopVersion -cne $script:SupportedDesktops[-1] -or
      $Package.mornye.supportedDesktopVersions -isnot [array] -or
      ($Package.mornye.supportedDesktopVersions -join '|') -cne ($script:SupportedDesktops -join '|') -or
      $Package.engines.dsh -cne ($script:SupportedDesktops -join ' || ')) {
    throw 'Desktop package and installer versions must match. Rebuild from the same release.'
  }
}
function Get-MornyePayload([string]$Root) {
  $source = Join-Path $Root 'dist\desktop'
  if (-not (Test-Path -LiteralPath $source -PathType Container)) { $source = Join-Path $Root 'desktop-plugin' }
  Assert-MornyePackage (Read-Json (Join-Path $source 'package.json'))
  foreach ($file in $script:PluginFiles) {
    if (-not (Test-Path -LiteralPath (Join-Path $source $file) -PathType Leaf)) { throw "Incomplete release: $file" }
  }
  return $source
}
function Test-MornyePayloadMatch($Paths, [string]$Source) {
  foreach ($directory in @($Paths.Extension, $Paths.Module)) {
    foreach ($file in $script:PluginFiles) {
      $path = Join-Path $directory $file
      if (-not (Test-Path -LiteralPath $path -PathType Leaf) -or
          (Get-FileHashText $path) -cne (Get-FileHashText (Join-Path $Source $file))) { return $false }
    }
  }
  return $true
}
function Read-Json([string]$Path) { return [IO.File]::ReadAllText($Path, $script:Utf8) | ConvertFrom-Json }
function Write-Json([string]$Path, $Value) { [IO.File]::WriteAllText($Path, (($Value | ConvertTo-Json -Depth 100) + "`n"), $script:Utf8) }
function Get-FileHashText([string]$Path) { return (Get-FileHash -LiteralPath $Path -Algorithm SHA256).Hash.ToLowerInvariant() }
function Enter-ProfileLock($Paths) {
  $lockPath = Join-Path $Paths.Profile 'lock'
  try { $stream = [IO.File]::Open($lockPath, [IO.FileMode]::CreateNew, [IO.FileAccess]::Write, [IO.FileShare]::None) }
  catch { throw "The desktop profile is locked. Quit DSH and other plugin installers. Lock: $lockPath" }
  $bytes = $script:Utf8.GetBytes("$PID`n"); $stream.Write($bytes, 0, $bytes.Length); $stream.Flush()
  return $stream
}
function Get-MornyeUpgradeState($Paths) {
  $profile = Read-Json $Paths.Manifest
  if (-not (Test-Path -LiteralPath $Paths.State -PathType Leaf)) { throw 'No managed installation to upgrade. Omit -Upgrade for a fresh install.' }
  $state = Read-Json $Paths.State
  $dependency = 'file:' + $Paths.Extension.Replace('\', '/')
  if ($state.name -ne $script:MornyeName -or $state.version -notmatch '^0\.4\.[0-5]$' -or $state.dependency -ne $dependency) {
    throw 'Expected a managed Mornye desktop skin 0.4.0 through 0.4.5 in this data directory.'
  }
  if ($profile.name -ne 'dsh-profile-desktop' -or $profile.dependencies.PSObject.Properties[$script:MornyeName].Value -ne $dependency -or
      @($profile.dsh.profile.bundles | Where-Object { $_ -eq $script:MornyeName }).Count -ne 1) {
    throw 'The desktop profile no longer registers this skin exactly once. Check its plugin settings.'
  }
  # Never follow a link into another plugin or overwrite a separately edited copy.
  foreach ($path in @($Paths.State, $Paths.Extension, $Paths.Module, (Split-Path -Parent $Paths.Extension), (Split-Path -Parent $Paths.Module))) {
    if ((Get-Item -LiteralPath $path -Force).Attributes -band [IO.FileAttributes]::ReparsePoint) { throw "Refusing to upgrade through a link: $path" }
  }
  foreach ($file in $script:PluginFiles) {
    $left = Join-Path $Paths.Extension $file
    $right = Join-Path $Paths.Module $file
    foreach ($path in @($left, $right)) {
      $item = Get-Item -LiteralPath $path -Force
      if ($item.PSIsContainer -or ($item.Attributes -band [IO.FileAttributes]::ReparsePoint)) { throw "Expected a regular plugin file: $path" }
    }
    if ((Get-FileHashText $left) -ne (Get-FileHashText $right)) { throw "Installed copies differ; preserve local edits before upgrading: $file" }
  }
  $old = Read-Json (Join-Path $Paths.Extension 'package.json')
  if ($old.name -ne $script:MornyeName -or $old.version -ne $state.version) { throw 'Skin version does not match its installation record.' }
  return $state
}
function Set-MornyeFile([string]$Path, [byte[]]$Bytes) {
  $tempFile = $Path + '.' + [Guid]::NewGuid().ToString('N') + '.tmp'
  try {
    [IO.File]::WriteAllBytes($tempFile, $Bytes)
    [IO.File]::Replace($tempFile, $Path, [NullString]::Value)
  } finally {
    if ([IO.File]::Exists($tempFile)) { Remove-Item -LiteralPath $tempFile -Force }
  }
}
function Update-MornyeDesktop($Paths, [string]$Source) {
  $lock = Enter-ProfileLock $Paths
  $saved = @{}
  try {
    Assert-Stopped $Paths
    $state = Get-MornyeUpgradeState $Paths
    foreach ($file in $script:PluginFiles) {
      $payload = [IO.File]::ReadAllBytes((Join-Path $Source $file))
      foreach ($directory in @($Paths.Extension, $Paths.Module)) {
        $path = Join-Path $directory $file
        $previous = [IO.File]::ReadAllBytes($path)
        Set-MornyeFile $path $payload
        $saved[$path] = $previous
        if ((Get-FileHashText $path) -ne (Get-FileHashText (Join-Path $Source $file))) { throw "Upgrade verification failed: $file" }
      }
    }
    # Leave the profile and its original uninstall baseline byte-for-byte intact.
    $state.version = $script:MornyeVersion
    Set-MornyeFile $Paths.State ($script:Utf8.GetBytes(($state | ConvertTo-Json -Depth 100) + [Environment]::NewLine))
  } catch {
    foreach ($path in $saved.Keys) { Set-MornyeFile $path $saved[$path] }
    throw
  } finally {
    $lock.Dispose(); Remove-Item -LiteralPath (Join-Path $Paths.Profile 'lock') -Force
  }
}
function Remove-OwnedDirectory([string]$Path, [string]$ExpectedParent) {
  $full = [IO.Path]::GetFullPath($Path).TrimEnd('\')
  $parent = [IO.Path]::GetFullPath($ExpectedParent).TrimEnd('\')
  if ((Split-Path -Parent $full) -ne $parent -or (Split-Path -Leaf $full) -ne $script:MornyeName) { throw 'Refusing cleanup outside the exact skin directory.' }
  if (-not (Test-Path -LiteralPath $full)) { return }
  $item = Get-Item -LiteralPath $full -Force
  if (($item.Attributes -band [IO.FileAttributes]::ReparsePoint) -ne 0) { throw 'The skin directory became a link. Use the DSH plugin manager to remove it.' }
  $manifest = Read-Json (Join-Path $full 'package.json')
  if ($manifest.name -ne $script:MornyeName) { throw 'Directory ownership check failed.' }
  foreach ($child in @(Get-ChildItem -LiteralPath $full -Recurse -Force)) {
    if (($child.Attributes -band [IO.FileAttributes]::ReparsePoint) -ne 0) { throw 'Unexpected link inside skin directory; refusing recursive cleanup.' }
  }
  Remove-Item -LiteralPath $full -Recurse -Force
}
