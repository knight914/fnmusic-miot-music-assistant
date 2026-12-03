# HA Add-on 0.1.0 发布审计（2026-12-02）

## 范围和授权

本次获准源码发布、PR 合并到同仓库 main、公共 GitHub Actions/GHCR 原生双架构构建上传。不使用付费 runner，不操作任何现网 HA/MA/MiAir，不读真实凭据、不扫码、不播放。早期 LOCAL_AUDIT/BUILD_VALIDATION 为发布前历史记录，其“尚未授权/未构建”仅描述当时状态，以本记录及 Actions 为准。

## 实际证据

- PR #3：https://github.com/knight914/xiaomi-speaker-musicassistant-tutorial/pull/3
- 首个手动完整通过：https://github.com/knight914/xiaomi-speaker-musicassistant-tutorial/actions/runs/46923782594
- 95 项 HA/MA 测试与 6 项打包边界测试全部通过；独立 context npm ci/build、源/暂存树哈希、许可证、MANIFEST、diff 检查通过。
- 公共原生 ubuntu-24.04 amd64 与 ubuntu-24.04-arm arm64 runner，真实 Docker build/load，network=none 空配置容器启动/重启、enabled=false、空 token/mapping、0700/0600、非 Supervisor/伪造转发头 403 全部通过，再 push。
- ghcr.io/knight914/xiaomi-speaker-ma-amd64:0.1.0 与 ghcr.io/knight914/xiaomi-speaker-ma-aarch64:0.1.0 均为 public；无 GitHub/PAT 凭据，仅匿名 registry scope pull token 获取 manifest/config/全部 layers，逐层 SHA256 校验通过。后者 OCI architecture 是 arm64，HA 名称 aarch64。
- 早期失败如实保留：CI 测试工作目录错误；gitignore 的 *cookie* 误排除了纯解析源码。均已修复，无测试断言放宽。临时标签发布触发产生与 dispatch 并行覆盖，最终取消 PR 发布，只允许 knight914 显式 workflow_dispatch publish=true。最终运行/revision/digest 见 PR 审计评论。

## 安全和内容

保留 MIT、Apache-2.0 上游及 ws LICENSE、NOTICE；stage 白名单不含 node_modules/bundle、.git、用户状态、密钥；可信数据哈希锁定。新增内容扫描未发现真实凭据/个人账号设备ID，示例 IP 为通用占位。未重写已有公开历史。Ingress 依据 socket 不信任转发头；手动 boot、监听每次重启关闭，无 HA/Supervisor/Docker API、host network、设备或额外权限。

首页给出 my.home-assistant.io 添加仓库入口，DOCS 说明 HAOS/Supervisor 限制、MA 人工确认出声、账号/映射步骤和默认禁用监听。config image/arch/version 对齐公开标签，Supervisor 不需 GHCR 登录。

## 添加仓库链接维护（2026-12-02）

修正根 README、加载项 README 和 DOCS 共三处入口，统一使用官方专用 `/redirect/supervisor_add_addon_repository/`，保留 URL 编码的 `repository_url`。全仓扫描没有其他旧入口或对应图标链接；更新 MANIFEST 中相关文件哈希。

依据官方 [redirect.json（固定 revision）](https://github.com/home-assistant/my.home-assistant.io/blob/0b79fe75afe598cc3d5a26c54cebc380f69303cf/redirect.json)：`supervisor_add_addon_repository` 明确声明必需的 `repository_url: url`，用途是预填添加仓库对话框。`supervisor_addon` 是加载项详情的历史别名，需加载项参数，只有 HTTP 200 不能证明可以添加仓库，因此没有用它替换。

匿名请求本仓库完整新链接返回 HTTP 200，页面标题为 Add repository，描述明确为预填仓库地址；旧入口零命中、`git diff --check` 和完整 SHA256 清单校验通过。仅改文档与审计清单，不改代码、版本、镜像、工作流或现网；未执行 HAOS 添加仓库/安装端到端验证。

## 应用商店安装教程维护（2026-12-03）

统一首页、应用 README 和应用 DOCS 的安装入口：先在 HA 应用商店添加仓库根 URL（不是 Marketplace），再搜索应用并点击安装。依据[官方应用仓库文档](https://developers.home-assistant.io/docs/apps/repository/)核对菜单路径及仓库同步后应用显示行为，并核对 My Home Assistant 入口仅预填地址、仍需确认。安装按 `config.yaml` 使用现有架构镜像；未修改镜像、代码或版本，未在任何 HA 上添加仓库或安装。

## 不作出的声明

没有 HAOS/Supervisor 真机/VM 端到端验证，没有真实 Ingress HTTP/HTTPS iframe、MA 普通用户版本联机、小米扫码或音箱出声验收。CI 是隔离容器和合成协议测试，不是生产安装成功。0.1.0 明确 experimental。Node 22 Alpine 浮动基础 tag，锁 npm 依赖但不宣称逐字节可复现镜像。后续版本发布前应锁基础 digest 并在独立 HAOS 验收；任何生产安装仍需另行授权。
