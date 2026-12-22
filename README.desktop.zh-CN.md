# 莫宁 Observation Skin · 桌面版 0.4.3

适用于 **Windows DeepSeek Harness Desktop `0.3.0-rc.4`**。保留浅蓝灰工作台、金色刻度、莫宁身份卡、圆形头像和聊天导航。皮肤通过 DSH 的客户端插件接口运行，官方程序文件保持原样。

![新版 DSH 中的莫宁观测台，使用合成示例对话](docs/desktop-preview.png)

## 安装或原地升级

1. 确认 DSH 已经启动过一次，生成了 `desktop` 配置。按 [DSH 官方桌面说明](https://github.com/deepseek-ai/deepseek-harness/blob/master/apps/desktop/README.md) 完全退出应用，包括托盘中的进程。
2. 解压 `Mornye-Observation-Skin-Desktop-0.4.3.zip`，在包含 `install-desktop.ps1` 的目录打开 PowerShell。示例中的 `D:\dsh` 指包含 `DeepSeek Harness.exe` 的目录，请按实际位置调整。
3. 根据当前安装情况执行下面一组命令。第一条命令只检查，检查通过后再执行第二条。
4. 启动 DSH，选择**浅色主题**，进入已有对话。

**已用本项目安装器安装 0.4.0、0.4.1 或 0.4.2** 时，原地升级可保留当前配置、其他插件及首次安装时的卸载记录。

```powershell
powershell.exe -NoProfile -ExecutionPolicy Bypass -File .\install-desktop.ps1 -DshPath 'D:\dsh' -Upgrade -CheckOnly
powershell.exe -NoProfile -ExecutionPolicy Bypass -File .\install-desktop.ps1 -DshPath 'D:\dsh' -Upgrade
```

升级前会检查安装记录、插件注册项以及两个目录中的文件是否一致。如果有本地改动，请先自行备份。遇到副本不一致、插件目录为链接或安装记录不匹配时，脚本会停止。写入过程中发生可捕获的错误时，脚本会尝试还原已替换的文件。

**首次安装** 时使用下面的命令。

```powershell
powershell.exe -NoProfile -ExecutionPolicy Bypass -File .\install-desktop.ps1 -DshPath 'D:\dsh' -CheckOnly
powershell.exe -NoProfile -ExecutionPolicy Bypass -File .\install-desktop.ps1 -DshPath 'D:\dsh'
```

安装包已包含插件，无需 Node.js、npm 或联网下载依赖。`-ExecutionPolicy Bypass` 只影响本次 PowerShell 子进程。自定义数据目录时，在安装、升级和卸载命令中都加上 `-DshHome 'D:\MyDSHData'`。默认优先使用环境变量 `DSH_HOME`，未设置时使用用户目录下的 `.dsh`。

本版安装器只接受 `0.3.0-rc.4`。仍在使用 DSH `0.1.7-rc.2` 时，请使用 [0.4.2 发行包](https://github.com/is-limo/Mornye-Observation-Skin/releases/tag/v0.4.2)。其他桌面版本、macOS 和 Linux 尚未验证。

## 界面与导航

- 顶栏右侧的滑杆按钮打开外观面板，可选择三种浅色预设、透明度、强调色和静止模式。设置保存在本机。深色模式沿用 DSH 原生界面。
- 主聊天页宽度达到 **1180 CSS 像素**、原生右栏关闭时显示观测栏。打开文件或工具右栏后，观测栏自动让出空间。窄窗口保留顶栏入口和对话头像。Windows 的缩放比例会影响可用宽度。
- 观测栏显示最近三条消息及其时间。展开搜索可查找当前主对话已加载的正文，点击结果会定位到原消息。嵌入式对话、推理、工具过程、代码块、隐藏正文和完整 URL 均排除在搜索范围外。
- `RUNNING`、`TOOL`、`DONE`、`STOPPED` 和 `ERROR` 反映页面上当前轮的状态。运行计时只在进行中显示。工具耗时取自主对话可见的原生统计弹窗。若页面未提供可解析的值，该项显示为“—”。
- `DESKTOP / LOCAL` 仅表示本地桌面界面，`READY` 表示页面已有消息，均不用于判断模型连接。桌面皮肤不发起网络请求，详见[隐私说明](PRIVACY.md)和[桌面适配对照](docs/desktop-parity.zh-CN.md)。

## 卸载与恢复

完全退出 DSH 后执行下列命令。已安装 0.4.3 且需要重装时，也可先卸载再按首次安装步骤操作。

```powershell
powershell.exe -NoProfile -ExecutionPolicy Bypass -File .\uninstall-desktop.ps1 -DshPath 'D:\dsh'
```

卸载器不限制 DSH 版本。配置清单仍与安装时一致时，会逐字节还原初始文件。若官方升级或其他插件已经改动清单，则只移除莫宁的依赖和 bundle，保留其他改动。

首次安装涉及以下位置。原地升级只更新两个插件副本及安装记录，保留当前 `profiles/desktop/package.json`。

```text
<DSH_HOME>/extensions/dsh-mornye-desktop-skin/
<DSH_HOME>/profiles/desktop/node_modules/dsh-mornye-desktop-skin/
<DSH_HOME>/profiles/desktop/package.json
<DSH_HOME>/profiles/desktop/.mornye-desktop-skin-state.json
```

安装记录含首次安装前的配置清单，仅保存在本机。脚本在写入期间临时使用 `profiles/desktop/lock`。如果 DSH 插件管理器将插件目录改为符号链接，请在插件管理器中处理，脚本会拒绝递归删除链接。

## 源码构建与验证

以下命令在**源码根目录**运行，要求 Node.js 22 或更高版本。示例使用已安装的 Edge。也可以安装 Playwright Chromium 并取消 `PLAYWRIGHT_CHANNEL` 设置。

```powershell
npm install --include=dev
$env:PLAYWRIGHT_CHANNEL = 'msedge'
node scripts/build-desktop.mjs
npm test
powershell.exe -NoProfile -ExecutionPolicy Bypass -File .\tests\desktop-installer.test.ps1
```

可选的集成测试需要本机已安装对应版本的 DSH。它在 `work/` 下创建独立配置，用官方 Electron 运行时加载插件，以无界面浏览器渲染 DSH 前端，模拟键盘接口及标题栏尺寸。测试直接写入两轮合成对话，不访问个人会话，不向模型发送请求。上方预览图来自这一测试。

```powershell
$env:DSH_PATH = 'D:\dsh'
npm run test:desktop-native
powershell.exe -NoProfile -ExecutionPolicy Bypass -File .\scripts\package-desktop.ps1
```

`dist/releases/` 中包含安装 ZIP 和对应的 `.zip.sha256`。ZIP 内的 `SHA256SUMS.txt` 列出各文件校验值。解压后还可用 `tests/desktop-installer.test.ps1 -PackageDirectory <解压后的包目录>` 验证实际发行包。安装器测试始终使用项目 `work/` 下的独立测试配置。

代码采用 [MIT 许可](LICENSE)，角色图片与标识的权利范围见[素材归属说明](ASSETS-NOTICE.md)。
