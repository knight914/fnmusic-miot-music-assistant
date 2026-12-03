# Xiaomi Speaker Music Assistant 0.1.0（实验版）

HA Ingress 独立小米语音桥接。适用于带 Supervisor 的 Home Assistant OS（amd64 / aarch64），不适用于没有 Supervisor 的 HA Container。

在 **设置 → 应用**（旧称「加载项」）**→ 安装应用 / 应用商店 → ⋮ → 仓库** 添加 [GitHub 仓库根 URL](https://github.com/knight914/xiaomi-speaker-musicassistant-tutorial)；不用 Marketplace。也可用 [My Home Assistant 预填地址](https://my.home-assistant.io/redirect/supervisor_add_addon_repository/?repository_url=https%3A%2F%2Fgithub.com%2Fknight914%2Fxiaomi-speaker-musicassistant-tutorial)，仍需确认添加。同步完成后搜索 **Xiaomi Speaker Music Assistant**，打开详情并点 **安装**。

安装后手动点 **启动 → 打开 Web UI**。先在 MA 手动播放并确认目标音箱实际出声；首次安装和每次重启后监听均关闭，核对单设备映射后才显式启用。不授予宿主网络、HA/Supervisor/Docker API 权限。

详见 [安装、配置与限制](DOCS.md)。CI 容器测试不等于 HAOS 或真实账号/音箱端到端验证；本项目未执行现网安装或播放。
