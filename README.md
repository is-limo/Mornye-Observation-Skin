# 莫宁观测台 · Mornye Observation Skin

适用于 Windows DeepSeek Harness Desktop 的非官方浅色皮肤。可以在右侧观测栏查看当前会话状态、搜索已加载的消息，点击摘要跳回原文。

**[桌面版 v0.5.0](https://github.com/is-limo/Mornye-Observation-Skin/releases/tag/v0.5.0)** 支持 DSH `0.4.0-rc.1` 和 `0.3.0-rc.5`。

## 安装或升级

两种安装方式任选一种。已经安装过的用户请沿用原来的方式。

| 下载 | 安装方法 |
| --- | --- |
| [Windows 离线 ZIP](https://github.com/is-limo/Mornye-Observation-Skin/releases/download/v0.5.0/Mornye-Observation-Skin-Desktop-0.5.0.zip) | 完全退出 DSH，解压到新文件夹，双击 **Setup.cmd**。使用本项目安装器安装的 v0.4.0 至 v0.4.5 可原地升级。 |
| [插件管理器 TGZ](https://github.com/is-limo/Mornye-Observation-Skin/releases/download/v0.5.0/dsh-mornye-desktop-skin-0.5.0.tgz) | 把文件放到固定目录，无需解压。在 DSH 的「插件 → 添加插件」中粘贴完整文件路径，安装后启用。 |

启动 DSH，切到浅色主题，打开一条已有对话。若只看到顶栏的外观按钮，请收起原生右栏，并将窗口加宽到 1180 CSS 像素以上。深色主题保留 DSH 原生界面。

[安装、升级和卸载说明](README.desktop.zh-CN.md) · [发行包与 SHA-256 校验文件](https://github.com/is-limo/Mornye-Observation-Skin/releases/tag/v0.5.0) · [版本记录](CHANGELOG.md)

![莫宁观测台在 DSH 0.4.0-rc.1 中的界面，使用合成示例对话](docs/desktop-preview.png)

## 版本对照

| DSH 版本 | 对应皮肤版本 |
| --- | --- |
| Windows Desktop `0.4.0-rc.1` 或 `0.3.0-rc.5` | [v0.5.0 Desktop](https://github.com/is-limo/Mornye-Observation-Skin/releases/tag/v0.5.0) |
| Windows Desktop `0.3.0-rc.4` | [v0.4.5 Desktop](https://github.com/is-limo/Mornye-Observation-Skin/releases/tag/v0.4.5) |
| Windows Desktop `0.1.7-rc.2` | [v0.4.2 Desktop](https://github.com/is-limo/Mornye-Observation-Skin/releases/tag/v0.4.2) |
| Web `@deepseek-ai/dsh@0.1.0-rc.6` | [v0.3.1 Legacy Web](README.zh-CN.md) |

桌面版源码在 [desktop/](desktop/)，可直接打包的桌面插件在 [packages/mornye-desktop/](packages/mornye-desktop/)。根目录的 `package.json` 保留旧版 Web 入口。构建和验证步骤见[桌面版说明](README.desktop.zh-CN.md#源码构建与验证)。

## 隐私与许可

外观偏好保存在本机。搜索索引只在页面内存中处理，皮肤不发起网络请求。详见[隐私说明](PRIVACY.md)。

原始代码、样式和文档采用 [MIT 许可](LICENSE)。角色美术和第三方标识不在 MIT 授权范围内，详见[素材归属说明](ASSETS-NOTICE.md)。本项目不隶属于 DeepSeek 或库洛游戏。
