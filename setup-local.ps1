[CmdletBinding()]
param([string]$DshPath, [string]$DshHome, [switch]$CheckOnly)
$ErrorActionPreference = 'Stop'
. (Join-Path $PSScriptRoot 'scripts\desktop-common.ps1')
try {
  Write-Host "莫宁观测台 $script:MornyeVersion  /  Windows DSH $($script:SupportedDesktops -join ' 或 ')" -ForegroundColor Cyan
  if (-not $DshPath) {
    $suggested = 'D:\dsh'
    $active = Get-Process -Name 'DeepSeek Harness' -ErrorAction SilentlyContinue | Select-Object -First 1
    if ($active -and $active.Path) { $suggested = Split-Path -Parent $active.Path }
    $DshPath = (Read-Host "输入含 DeepSeek Harness.exe 的文件夹，回车使用 $suggested").Trim().Trim('"')
    if (-not $DshPath) { $DshPath = $suggested }
  }
  $paths = Get-MornyePaths $DshPath $DshHome
  $options = @{ DshPath = $paths.App; DshHome = $paths.Home }
  $action = '首次安装'
  if (Test-Path -LiteralPath $paths.State -PathType Leaf) {
    $state = Read-Json $paths.State
    if ($state.name -eq $script:MornyeName -and $state.version -eq $script:MornyeVersion) {
      $null = Assert-DesktopVersion $paths
      if (-not (Test-MornyePayloadMatch $paths (Get-MornyePayload $PSScriptRoot))) {
        throw "已安装的 $script:MornyeVersion 与此发行包不同，可能是本地预览版。请备份本地改动，先用 uninstall-desktop.ps1 卸载，再安装正式版。未覆盖任何文件。"
      }
      Write-Host '已安装相同版本，未改动文件。' -ForegroundColor Green
      return
    }
    $action = "从 $($state.version) 原地升级"
    $options.Upgrade = $true
  } elseif ((Test-Path -LiteralPath $paths.Module) -or (Test-Path -LiteralPath $paths.Extension)) {
    throw '检测到其他方式安装的同名插件。请使用原安装方式进行管理，未覆盖任何文件。'
  }
  Write-Host "操作方式　$action"
  Write-Host "数据目录　$($paths.Home)"
  $installer = Join-Path $PSScriptRoot 'install-desktop.ps1'
  & $installer @options -CheckOnly
  if ($CheckOnly) { return }
  Write-Host '请先完全退出 DSH，包括系统托盘。'
  $answer = Read-Host '输入 Y 确认，输入其他内容取消'
  if ($answer -ne 'Y') { Write-Host '已取消，未安装。'; return }
  & $installer @options
  Write-Host '完成。启动 DSH，选择浅色主题并打开一条已有对话。' -ForegroundColor Green
} catch {
  Write-Host "未完成安装。$($_.Exception.Message)" -ForegroundColor Red
  Write-Host '可查看 README.desktop.zh-CN.md 中的版本、路径及卸载说明。'
  exit 1
}
