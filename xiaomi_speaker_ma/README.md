# Xiaomi Speaker Music Assistant 0.1.0（实验版）

HA Ingress 独立小米语音桥接。支持 HAOS/Supervisor 的 amd64/aarch64，不适用于无加载项商店的 HA Container/Core。

[添加仓库到 Home Assistant](https://my.home-assistant.io/redirect/supervisor_add_addon_repository/?repository_url=https%3A%2F%2Fgithub.com%2Fknight914%2Fxiaomi-speaker-musicassistant-tutorial)

安装后手动启动，打开 Web UI。MA 必须先手动向目标播放器实际出声；初装和每次重启监听均关闭，映射完成后显式启用。不授予宿主网络、HA/Supervisor/Docker API 权限。

详见 [安装、配置与限制](DOCS.md)。CI 容器测试不等于 HAOS 或真实账号/音箱端到端验证；本项目未执行现网安装或播放。
