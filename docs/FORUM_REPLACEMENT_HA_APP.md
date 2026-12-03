## Home Assistant 2026.11 / 2026.12：应用商店完整安装

> 用本节完整替换论坛中旧的“加载项 / Marketplace / 手工 Docker 安装”章节。这里的“应用”就是新版 Home Assistant 对原“加载项（add-on）”机制的名称。

本项目现在提供 Home Assistant OS 的原生应用商店安装路径。只需添加一个仓库 URL，再安装一个应用；不需要 SSH、clone、npm、手动 `docker pull` 或编辑 HA YAML。

**要求：** 带 Supervisor 的 Home Assistant OS，CPU 架构为 `amd64` 或 `aarch64`。Home Assistant Container 没有 Supervisor 和应用商店，请继续使用项目的独立 Docker 教程。

### 安装

1. 打开 **设置 → 应用 → 安装应用**。
2. 打开右上角菜单，选择 **仓库**。
3. 添加下面这个仓库根 URL：

   ```text
   https://github.com/knight914/xiaomi-speaker-musicassistant-tutorial
   ```

4. 回到应用商店，在 **Xiaomi Speaker Music Assistant** 分区找到同名应用，选择 **安装**。
5. 安装后选择 **启动 → 打开 Web UI**。

也可以点击下面的 My Home Assistant 按钮预填仓库地址；仍需在自己的 HA 中确认添加和安装：

[![打开 Home Assistant 并预填应用仓库](https://my.home-assistant.io/badges/supervisor_add_addon_repository.svg)](https://my.home-assistant.io/redirect/supervisor_add_addon_repository/?repository_url=https%3A%2F%2Fgithub.com%2Fknight914%2Fxiaomi-speaker-musicassistant-tutorial)

不要使用 Marketplace 的“从 GitHub 链接添加”。Marketplace 展示的是集成，不会安装 Supervisor 应用。

### 配置

1. 先在 Music Assistant 中手动向目标单独播放器播放，并由真人确认音箱实际出声；队列有进度不算通过。
2. 在应用 Web UI 填写容器可访问的 MA WebSocket 地址，以及从 **MA 自己的用户菜单**创建的普通用户长期令牌。不要使用 HA 长期令牌或 Supervisor 令牌。
3. 用自己的小米账号扫码，完成正常验证码/二次验证。
4. 将一台实际发现的小米音箱映射到一个单独的 MA 播放器；不要选择同步组或共享队列。
5. 保存并检查连接。**首次安装和每次应用重启后监听都保持关闭**；确认映射无误后，最后显式开启监听并应用。
6. 用明确歌名开始测试，例如“播放一首周杰伦的歌”。搜索和播放能力取决于 MA 及其已配置音源。

应用使用私有 Ingress 和独立 `/data`，不开放宿主端口，不请求 HA API、Supervisor API、Docker API、host network 或硬件权限。它不会安装 MA、MiAir 或音源插件，也不会绕过会员、地区或版权限制。

### 排错

- 仓库添加失败：核对根 URL，检查 Supervisor 到 `github.com` 的网络和仓库同步日志。
- 应用可见但安装失败：检查架构、Supervisor 到 `ghcr.io` 的网络和镜像拉取日志。
- Web UI 打不开：确认应用正在运行，再检查应用及 Ingress 日志。
- MA 连接失败：确认地址从应用容器可达，令牌来自 MA，且对应用户已启用、角色为 `user` 或 `admin`。
- 有队列但无声音：回到 MA 做直接播放和真实出声验收。
- 重启后语音无响应：重新检查映射，并按安全默认值再次显式开启监听。

### 当前验证状态

自动化 CI 覆盖锁依赖构建、服务测试、应用配置/目录检查、`amd64` 与 `aarch64` 原生镜像构建，以及无账号、无网络、无播放的空配置容器 smoke。

**CI 成功不等于真实 HAOS/硬件验收。** 真实应用商店安装、Ingress 的 HTTP/HTTPS iframe、小米扫码、具体 MA 版本、具体音箱/播放器出声和重启端到端行为，仍需在隔离 HAOS 测试机及授权账号/硬件上验证。项目不声称已经完成这些真机测试。
