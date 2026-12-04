# Home Assistant 2026.11/2026.12：应用商店完整安装

> 本页使用新版术语 **Apps / 应用、App store / 应用商店、Install app / 安装应用**。旧版界面中的 **Add-ons / 加载项** 指同一套 Supervisor 应用机制，并不是另一种安装包。

## 支持范围

- 支持带 Supervisor 的 Home Assistant OS，架构为 `amd64` 或 `aarch64`。
- Home Assistant Container 没有 Supervisor 和应用商店，请继续使用 [`DEPLOYMENT.md`](DEPLOYMENT.md) 的独立 Docker 路径。
- 本应用是小米音箱语音请求到 Music Assistant 的桥接服务；不是 MA 本体、音源或 MiAir 安装器。
- 安装应用不会修改 MA、接管播放器或启用语音监听。监听在首次安装和每次应用重启后均保持关闭，必须由用户在 Web UI 中明确开启。

## 一条仓库 URL，安装一个应用

正式仓库 URL（默认分支发布后使用）：

```text
https://github.com/knight914/xiaomi-speaker-musicassistant-tutorial
```

当前开发分支验收 URL（只用于测试本分支，`#` 及分支名是 URL 的一部分）：

```text
https://github.com/knight914/xiaomi-speaker-musicassistant-tutorial#feat/ha-app-complete-install-202612
```

1. 打开 **设置 → 应用 → 安装应用**。
2. 打开右上角菜单，选择 **仓库**。
3. 粘贴上述一个仓库 URL，选择 **添加**。不要使用 Marketplace 的“从 GitHub 链接添加”；Marketplace 只展示集成，并不安装 Supervisor 应用。
4. 回到应用商店，在仓库 **Xiaomi Speaker Music Assistant** 分区找到同名应用，选择 **安装**。
5. 安装完成后选择 **启动**，再选择 **打开 Web UI**。无需 clone 仓库、运行 npm、手动拉取镜像或编辑 YAML。

正式仓库的一键预填入口：

[![打开 Home Assistant 并预填应用仓库](https://my.home-assistant.io/badges/supervisor_add_addon_repository.svg)](https://my.home-assistant.io/redirect/supervisor_add_addon_repository/?repository_url=https%3A%2F%2Fgithub.com%2Fknight914%2Fxiaomi-speaker-musicassistant-tutorial)

该链接只打开并预填“添加仓库”对话框；用户仍需确认添加和安装。

## Web UI 配置顺序

1. 先在 MA 中手动向目标**单独播放器**播放，并由真人确认音箱实际出声。
2. 在应用 Web UI 填写可从应用容器访问的 MA WebSocket 地址，以及从 **MA 自己的用户菜单**创建的普通用户长期令牌。不要填 HA 长期令牌或 Supervisor 令牌。
3. 使用自己的小米账号扫码；验证码或二次验证必须正常完成，不要绕过。
4. 从实际发现的设备中选择一台小米音箱，并映射到一个单独的 MA 播放器。不要选同步组、共享队列或凭名称猜 ID。
5. 保存后先检查连接和映射。最后才显式开启监听并应用。
6. 用明确歌名进行首次语音测试，例如“播放一首周杰伦的歌”。搜索、音源可用性和播放由 MA 及其已配置提供方决定。

设置和认证状态仅存于该应用私有 `/data`。应用不请求 HA API、Supervisor API、Docker API、host network、宿主端口或硬件权限。

## 故障定位

- **仓库添加失败**：确认使用仓库根 URL（分支测试时包含完整 `#branch`），Supervisor 能访问 `github.com`，并查看 Supervisor 的仓库同步日志。
- **应用可见但安装失败**：确认系统架构为 `amd64` / `aarch64`，Supervisor 能匿名访问 `ghcr.io`，并查看镜像拉取日志。
- **无法打开 Web UI**：先确认应用处于运行状态，再查看应用日志和 Ingress 错误；不要改为公网端口绕过问题。
- **MA 连接失败**：确认地址从应用容器网络可达、令牌来自 MA 且用户启用，角色为 `user` 或 `admin`。
- **能搜索但音箱不出声**：回到 MA 直接播放验收；队列进度不等于硬件出声。
- **重启后语音无响应**：这是安全默认值；重新检查映射并显式开启监听。

## 验证边界

CI 会执行锁依赖构建、服务单元/隔离测试、应用目录和配置检查、双架构原生 Docker build，以及无账号、无网络、无播放的空配置容器 smoke。CI 成功只证明这些自动化检查通过。

CI **不能证明**：真实 HAOS/Supervisor 商店安装、真实 Ingress HTTP/HTTPS iframe、真实小米扫码、真实 MA 版本兼容、特定音箱/播放器出声或重启后的完整端到端行为。以上必须在隔离的 HAOS 测试机和授权的测试账号/硬件上另行验收。

## 0.1.1：账号密码与原生扫码并存

在 Web UI 的「小米登录」可选择账号密码或原生扫码；密码登录仅在受信任的 HTTPS HA 页面启用，提交后清空输入且不保存明文密码。支持同一会话内的图形验证码（3 分钟有效）；短信、邮箱和风险验证未提供完整交互，遇到此类要求会明确显示未登录成功并停止认证 worker，请改用原生扫码在小米官方界面完成确认。不自动重试、不绕过风控。登录成功仍保持监听关闭，读取真实设备并核对单设备映射后才手动启用。

已有 0.1.0 用户需在 HA 应用商店刷新/检查更新、确认应用版本 0.1.1 后更新并重新打开 Web UI；仅添加仓库不自动更新运行中的应用。旧镜像标签 0.1.0 不会被覆盖。升级不等于真机验收；请先确认 MA 单独播放器真实出声，不要在聊天提交凭据。详情见[密码登录支持与安全限制](https://github.com/knight914/xiaomi-speaker-musicassistant-tutorial/blob/main/docs/HA_PASSWORD_LOGIN.md)。
