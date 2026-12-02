# 实验性 Home Assistant 加载项 0.1.0

支持 Home Assistant OS（或仍有 Supervisor 的受支持环境）的 amd64/aarch64。Home Assistant Container/Core 没有加载项商店，不能使用本安装入口；请使用仓库原有独立 Docker 教程。本项目不是 MA 本体或音源插件。

## 安装

1. 先在 MA 界面手动向目标单独播放器播放，由真人确认音箱实际出声。队列进度不算通过。MiAir 仅在目标音箱需要该接入方式时自行按其可信项目文档配置，本加载项不安装它，不保证全部机型。
2. [将仓库添加到 Home Assistant](https://my.home-assistant.io/redirect/supervisor_add_addon_repository/?repository_url=https%3A%2F%2Fgithub.com%2Fknight914%2Fxiaomi-speaker-musicassistant-tutorial)，或在设置 → 加载项 → 加载项商店 → 右上角仓库粘贴 `https://github.com/knight914/xiaomi-speaker-musicassistant-tutorial`。
3. 刷新商店，选择 Xiaomi Speaker Music Assistant 0.1.0，安装后手动启动，打开 Web UI。镜像分别为 `ghcr.io/knight914/xiaomi-speaker-ma-amd64:0.1.0` 和 `ghcr.io/knight914/xiaomi-speaker-ma-aarch64:0.1.0`（后者 OCI 平台为 linux/arm64）。不要求用户登录 GHCR。
4. MA 内创建专用普通用户长期 JWT，填入内网 MA WebSocket 地址与令牌。不能使用 HA 长期令牌、system/service/guest 令牌。服务端身份必须 enabled 且 role 为 user/admin，否则失败关闭。
5. 人工完成小米扫码确认，手动检查状态，再选择实际发现的小米设备与单独 MA player。遇验证码/二次验证停止，不绕过。不要把真实凭据或二维码贴到 issue/聊天。
6. 初装和每次重启均关闭监听。确认单台映射后，显式勾选并应用才开启监听/语音。之后可测试指令，真实播放须由安装者自行授权确认。

## 隔离与安全

不开放宿主端口，不需要 host network、HA/Supervisor API、Docker API 或设备权限。只允许 Supervisor socket 源 172.30.32.2，不信任伪造转发头；UI 使用相对资源、HttpOnly/SameSite Cookie 与一次性 CSRF。HTTP/HTTPS cookie 策略按浏览器入口协议选择；真实 HAOS HTTP/HTTPS Ingress 尚未验收。

设置存储于独立 `/data/addon`（目录0700/文件0600），不复用原 MA 或飞牛目录。修改设置先停 worker；关闭监听、worker 失败均不自动恢复。启用/重启首批历史不播放。退出全部账号会停止 worker 并清理独立状态；磁盘清理失败会报告失败，不声称已删旧令牌。不要公开备份 `/data`。

## 验证范围和限制

发布流程对两种原生架构执行锁依赖构建、隔离测试、真实 Docker build 和空配置容器启动/重启测试；无网络的 smoke 检查监听关闭、目录权限、来源拒绝，不使用真实账号或播放 mock。

**这些不是 HAOS/Supervisor 端到端验收，也不是小米真实扫码、MA 全版本兼容或音箱出声证明。** 0.1.0 是实验版；真实 Ingress iframe、HTTP/HTTPS、会话过期、真实 MA 普通用户协议及设备都需要安装者在独立测试环境验收。没有获准操作任何现网服务。

维护者：根目录 `node scripts/stage-ha-addon.mjs` 后 `node scripts/verify-ha-addon.mjs --context-build`，提交 app 白名单源和许可证，禁止提交 node_modules、bundle、凭据/用户状态。Actions 只在 PR 验证或人工 workflow_dispatch 触发；仅显式 publish 输入会上传镜像。原 MIT/Apache-2.0/ws 许可见随包 LICENSE、LICENSE.upstream、LICENSE.ws、NOTICE.md。
