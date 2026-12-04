# Home Assistant 应用：Xiaomi Speaker Music Assistant 0.1.1（实验版）

适用于带 Supervisor 的 Home Assistant OS（`amd64` / `aarch64`）。Home Assistant Container 没有 Supervisor，不能用应用商店安装；请用[独立 Docker 教程](https://github.com/knight914/xiaomi-speaker-musicassistant-tutorial/blob/main/docs/DEPLOYMENT.md)。本项目不是 MA 本体或音源插件。

## 添加仓库并安装

1. 在 HA 打开 **设置 → 应用**（旧称「加载项」）**→ 安装应用 / 应用商店 → 右上角 ⋮ → 仓库**。旧版的商店可能叫「加载项商店」。粘贴仓库根 URL `https://github.com/knight914/xiaomi-speaker-musicassistant-tutorial`，点击 **添加**。
2. 也可用官方 [My Home Assistant 一键打开添加仓库](https://my.home-assistant.io/redirect/supervisor_add_addon_repository/?repository_url=https%3A%2F%2Fgithub.com%2Fknight914%2Fxiaomi-speaker-musicassistant-tutorial) 代替上一步：链接只预填地址，仍需在自己的 HA 里确认添加。**不是 Marketplace 的「从 GitHub 链接添加」**；若截图出现 `holds apps` 或 `Marketplace does not install apps`，请回到上一步的 HA 应用商店入口。
3. 添加成功后，Supervisor 会自动同步仓库列表。回到商店搜索 **Xiaomi Speaker Music Assistant**，打开详情并点击 **安装**，Supervisor 才会按架构自动拉取对应的公开 GHCR 镜像；不用手动 `docker pull`，也不用登录 GHCR。添加仓库不会自动安装，安装也不会自动启用监听。

**排错：** 正确入口添加仓库失败，先核对根 URL 和 Supervisor 到 `github.com` 的网络；应用已显示但点击安装失败，检查 Supervisor 到 `ghcr.io` 的网络和设备架构。两种情况分别查看 Supervisor 日志里的仓库同步或安装错误。

## 启动和配置

1. 先在 MA 手动向目标单独播放器播放，确认音箱实际出声；只有队列进度不算通过。MiAir 仅在目标音箱需要该接入方式时自行按其可信项目文档配置，本应用不安装它。安装完成后，手动点 **启动 → 打开 Web UI**。
2. 填写内网 MA WebSocket 地址和从 MA 自己的用户菜单创建的普通用户长期令牌（JWT）。不能使用 HA 长期令牌、system/service/guest 令牌。服务端身份必须 `enabled` 且角色为 `user` 或 `admin`，否则不会启动监听。
3. 用你自己的小米账号扫码并确认，在 Web UI 检查状态，把一台实际发现的小米音箱映射到一个单独的 MA 播放器。遇验证码或二次验证不要绕过；不要公开凭据或二维码。
4. **首次安装和每次重启后，监听都是关闭的。** 核对单台映射后，显式勾选监听并应用，才会开启监听和语音；之后可由安装者自行测试。

## 隔离与安全

不开放宿主端口，不需要 host network、HA/Supervisor API、Docker API 或设备权限。只允许 Supervisor socket 源 172.30.32.2，不信任伪造转发头；UI 使用相对资源、HttpOnly/SameSite Cookie 与一次性 CSRF。HTTP/HTTPS cookie 策略按浏览器入口协议选择；真实 HAOS HTTP/HTTPS Ingress 尚未验收。

设置存储于独立 `/data/addon`（目录0700/文件0600），不复用原 MA 或飞牛目录。修改设置先停 worker；关闭监听、worker 失败均不自动恢复。启用/重启首批历史不播放。退出全部账号会停止 worker 并清理独立状态；磁盘清理失败会报告失败，不声称已删旧令牌。不要公开备份 `/data`。

## 验证范围和限制

发布流程对两种原生架构执行锁依赖构建、隔离测试、真实 Docker build 和空配置容器启动/重启测试；无网络的 smoke 检查监听关闭、目录权限、来源拒绝，不使用真实账号或播放 mock。

**这些不是 HAOS/Supervisor 端到端验收，也不是小米真实扫码、MA 全版本兼容或音箱出声证明。** 0.1.1 是实验版；真实 Ingress iframe、HTTP/HTTPS、会话过期、真实 MA 普通用户协议及设备都需要安装者在独立测试环境验收。没有获准操作任何现网服务。

维护者：根目录 `node scripts/stage-ha-addon.mjs` 后 `node scripts/verify-ha-addon.mjs --context-build`，提交 app 白名单源和许可证，禁止提交 node_modules、bundle、凭据/用户状态。Actions 只在 PR 验证或人工 workflow_dispatch 触发；仅显式 publish 输入会上传镜像。原 MIT/Apache-2.0/ws 许可见随包 LICENSE、LICENSE.upstream、LICENSE.ws、NOTICE.md。

## 0.1.1：账号密码与原生扫码并存

在 Web UI 的「小米登录」可选择账号密码或原生扫码；密码登录仅在受信任的 HTTPS HA 页面启用，提交后清空输入且不保存明文密码。支持同一会话内的图形验证码（3 分钟有效）；短信、邮箱和风险验证未提供完整交互，遇到此类要求会明确显示未登录成功并停止认证 worker，请改用原生扫码在小米官方界面完成确认。不自动重试、不绕过风控。登录成功仍保持监听关闭，读取真实设备并核对单设备映射后才手动启用。

已有 0.1.0 用户需在 HA 应用商店刷新/检查更新、确认应用版本 0.1.1 后更新并重新打开 Web UI；仅添加仓库不自动更新运行中的应用。旧镜像标签 0.1.0 不会被覆盖。升级不等于真机验收；请先确认 MA 单独播放器真实出声，不要在聊天提交凭据。详情见[密码登录支持与安全限制](https://github.com/knight914/xiaomi-speaker-musicassistant-tutorial/blob/main/docs/HA_PASSWORD_LOGIN.md)。
