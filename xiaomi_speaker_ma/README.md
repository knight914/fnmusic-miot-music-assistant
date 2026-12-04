# Xiaomi Speaker Music Assistant 0.1.1（实验版）

HA Ingress 独立小米语音桥接。适用于带 Supervisor 的 Home Assistant OS（amd64 / aarch64），不适用于没有 Supervisor 的 HA Container。

在 **设置 → 应用**（旧称「加载项」）**→ 安装应用 / 应用商店 → ⋮ → 仓库** 添加 [GitHub 仓库根 URL](https://github.com/knight914/xiaomi-speaker-musicassistant-tutorial)；不用 Marketplace。也可用 [My Home Assistant 预填地址](https://my.home-assistant.io/redirect/supervisor_add_addon_repository/?repository_url=https%3A%2F%2Fgithub.com%2Fknight914%2Fxiaomi-speaker-musicassistant-tutorial)，仍需确认添加。同步完成后搜索 **Xiaomi Speaker Music Assistant**，打开详情并点 **安装**。

安装后手动点 **启动 → 打开 Web UI**。先在 MA 手动播放并确认目标音箱实际出声；首次安装和每次重启后监听均关闭，核对单设备映射后才显式启用。不授予宿主网络、HA/Supervisor/Docker API 权限。

详见 [安装、配置与限制](DOCS.md)。CI 容器测试不等于 HAOS 或真实账号/音箱端到端验证；本项目未执行现网安装或播放。

## 0.1.1：账号密码与原生扫码并存

在 Web UI 的「小米登录」可选择账号密码或原生扫码；密码登录仅在受信任的 HTTPS HA 页面启用，提交后清空输入且不保存明文密码。支持同一会话内的图形验证码（3 分钟有效）；短信、邮箱和风险验证未提供完整交互，遇到此类要求会明确显示未登录成功并停止认证 worker，请改用原生扫码在小米官方界面完成确认。不自动重试、不绕过风控。登录成功仍保持监听关闭，读取真实设备并核对单设备映射后才手动启用。

已有 0.1.0 用户需在 HA 应用商店刷新/检查更新、确认应用版本 0.1.1 后更新并重新打开 Web UI；仅添加仓库不自动更新运行中的应用。旧镜像标签 0.1.0 不会被覆盖。升级不等于真机验收；请先确认 MA 单独播放器真实出声，不要在聊天提交凭据。详情见[密码登录支持与安全限制](https://github.com/knight914/xiaomi-speaker-musicassistant-tutorial/blob/main/docs/HA_PASSWORD_LOGIN.md)。
