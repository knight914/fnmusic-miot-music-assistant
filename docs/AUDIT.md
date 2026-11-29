# 本地发布候选审计

## 默认首页整合（2026-11-29）

- 已核实祖先链：main `4a6c06b` → simple `f37c8ef` → step `90749bf`。本次从 step 新建 `docs/default-deployment-integration-20261129`，通过单个 PR 正常合并到 main；不直接 push main、不 force push、不改默认分支名称。合并状态与最终 SHA 以 GitHub PR 记录为准。
- README 和完整教程使用默认仓库克隆与相对链接，不再要求部署者切文档分支。保留全部源码、许可证与上游署名；新增 helpers 随完整增量一起交付。旧审计中的分支名仅为历史记录，不是部署要求。
- 统一 `/opt/fnmusic-miot-ma` 源码与 `/srv/fnmusic-miot-ma` 私密数据路径；补充 iproute2（ss 命令）和 helper 测试命令；既有目录只允许确认 main 后安全快进，不覆盖个人修改。
- Node v22.23.2：本机标准 npm ci 因工作区符号链接 EPERM 失败；使用 `--no-bin-links` 安装成功，check/build 通过，原有测试 56/56、helper 模拟测试 2/2 通过，refresh-devices 完整 bundle 与语法检查通过。
- 发布文件秘密模式扫描仅输出计数；MANIFEST 按全部跟踪文件重建并逐项校验，排除清单自身。未调用真实 MA、小米、音箱或现网服务；未进行 fresh Linux Docker 镜像/真机端到端验收，不作相反承诺。MiAir 型号兼容与历史 404 参考链接仍是外部限制。

## 逐步部署教程修订（2026-11-29）

- 基于干净 `docs/simple-setup-20261129` / `f37c8ef` 新建 `docs/step-by-step-deploy-20261129`，不修改 main、不合并、不变更核心运行代码或现网。
- 深读独立 host/admin、storage、config、auth、account、MA transport/backend 与监听状态实现；确认 admin 需独立启动，旧设备管理/config API 不可用，扫码本身不会保证填充设备列表。
- 重写 DEPLOYMENT 为逐步命令/结果/排错教程；固定指定分支克隆、统一源码/数据路径、UID1000 bind 权限、默认关闭监听、临时占位启动、安全生成独立主机 token、MA 普通用户 JWT、证书与普通 SSH 本地转发、单 managed 映射及卸载回滚。
- 仅新增 docs/helpers：setup.mjs（初始化、脱敏账号列表、只读 MA players/all、停机映射/开关）；refresh-devices.ts（停机复用原认证与设备列表实现、备份并关闭所有 managed）；setup.test.mjs（合成存储和本机 mock WebSocket）。本地编译产物不发布。
- 本轮实际验证 Node v22.23.2：标准 npm ci 在 Minis 工作区受 symlink EPERM 限制；验证环境改用 `npm ci --no-bin-links --ignore-scripts --no-audit --no-fund` 成功。`npm run check`、`npm run build`、`npm test` 通过，原有 56/56 测试通过；新增工具模拟测试 2/2 通过。设备刷新脚本完整 bundle/语法检查通过，无账号合成存储路径安全拒绝、未访问小米。
- 教程 Linux 的 esbuild CLI 命令在本地等价使用 `node node_modules/esbuild/bin/esbuild`（仅因 no-bin-links）；helper 依赖完整打包，避免 docs 目录模块解析失败。
- 发布范围脱敏扫描：JWT、私钥块、GitHub token、Minis 个人工作路径签名均无命中（只输出摘要，不输出匹配内容）；MANIFEST.sha256 按已跟踪发布文件重新生成、排除清单自身，逐项 SHA-256 校验通过。真实运行目录/凭据未放入仓库。
- 未安装/运行 Docker，未重新扫码、连接真实 MA/小米、操控音箱或变更现网；不声称全新 Docker/真机端到端已实测。
- 仍需部署者解决的外部缺口：MiAir 参考链接此前 404，不虚构机型安装；小米风控/短信并非辅助页完整功能；MA 用户菜单和 players/all 须与实际版本兼容；设备仍须停机维护、人工确认小米设备与 MA player 对应关系。

## 上一轮文档更新（2026-11-29）

- 新建分支：`docs/simple-setup-20261129`；仅修改教程文档，未修改部署代码、现网配置、设备或认证数据。
- `README.md` 改为短版；完整原教程移至 `docs/DEPLOYMENT.md`，并由 README 链接。
- README 明确区分：MA 官方安装、可选第三方国内音源插件、MiAir 仅特定场景需要、宿主 Node 22/Docker 与 MiAir 机型要求；保留 MA 普通用户 JWT（非 HA system token）、单设备 mapping、私网与安全认证说明。
- 链接核验：MA 官方安装页 HTTP 200；国内插件 GitHub release 3.5.0 HTTP 200；Gitee 仓库 HTTP 200；`mrdeer1997/miair-next` 当前 HTTP 404，因此未据此声称硬件型号或 SSH 必须，明确以该项目恢复可访问后的文档为准。
- 脱敏扫描仅输出摘要：未发现 JWT、私钥、GitHub token、个人路径或真实私网凭据；未输出任何命中片段。

## 原有审计

- 原项目分支：feat/ma-isolated-20261129；原项目 HEAD：ab4bdd9ad097e022ef130103c991495fdcfb0bb1。
- 本地离线检查此前为 npm run check/build/npm test：56 tests 全部通过；本轮未改代码，未重新构建 Docker。
- 未调用设备、播放、认证或部署命令；本轮仅修改 README、docs/DEPLOYMENT.md、MANIFEST.sha256、本文档。
- 许可证与上游归属按 NOTICE.md、LICENSE.upstream 保留。
