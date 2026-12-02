# HA Add-on 构建验证

## 已实际执行

在 feat/ha-addon-20261202 本地工作区执行：

```sh
node scripts/stage-ha-addon.mjs
node scripts/verify-ha-addon.mjs --context-build
node --test scripts/verify-ha-addon.test.mjs
git diff --check
```

结果：上下文审查通过；复制到 /tmp 的独立 context 内 npm ci 安装 6 个锁定依赖，npm run build 成功生成约 1.5 MB bundle；全部 host .mjs 语法检查通过；新增打包边界回归 6/6 通过；diff 检查通过。临时构建副本已清理。此结果不是 Docker 镜像构建成功，也不是 HAOS 端到端成功。

审查项：源/暂存树文件列表和每文件 SHA256 完全一致；6 个可信资源按 provenance 校验；许可证/NOTICE 一致；禁止符号链接、node_modules、bundle、.git、.env、storage/setup/credential JSON 混入；Docker COPY 不得逃逸 context；默认 manual 启动、无主机网络/HA API/Supervisor API/Docker API、无设备映射或额外宿主权限。自包含是指构建输入不依赖 context 外的源码，并不表示断网可构建：基础镜像与 npm 锁定包首次仍需下载。

回归项：独立 context 正向、暂存源码漂移拒绝、状态/密钥候选文件拒绝、COPY 越界拒绝、符号链接拒绝、未明确声明非生产引擎拒绝。

## 真正镜像构建的最小执行方式

当前设备未检出 docker/podman/nerdctl。本轮没有使用 HA 的生产 Docker 引擎，也没有访问其凭据或修改现有服务。

仅在用户明确提供/批准非生产本地 Unix Docker 引擎后运行：

```sh
node scripts/stage-ha-addon.mjs
node scripts/verify-ha-addon.mjs --context-build
node scripts/verify-ha-addon.mjs --docker-build --non-production-engine
```

脚本拒绝 DOCKER_HOST/DOCKER_CONTEXT 覆盖和远端 socket；构建 linux/amd64、linux/arm64 两个本地标签，不 push、不启动容器、不 deploy。引擎须具备双架构原生构建或预先配置好的仿真能力；脚本不会安装 binfmt。若一架构失败则立即报错，不宣称两架构成功。以上构建会下载基础镜像/npm 包、消耗 CPU/网络/磁盘并创建本地镜像/cache；需在临时非生产主机或 VM 进行。基础 node:22-alpine 目前仍是浮动 tag，npm 使用 lockfile；未宣称逐字节可重复镜像，发布前应单独批准并确定基础镜像 digest。

## HAOS 隔离验收最小方案与影响

当前没有具体可用测试 VM，本轮不请求不存在环境的授权。待有明确独立 HAOS/Supervisor 测试实例时，验收范围仅为该实例创建独立 /data 及构建/启动/停止测试加载项；不包括现有 HA、MA、MiAir 的安装/重启/更新，不包括仓库 push、镜像发布、真实扫码或播放。

1. 对 VM 做快照。加载项仅 manual 启动，保留无 host network、无映射端口与无 API 权限配置。
2. 用独立模拟 MA 服务和虚构响应完成 Ingress HTTP/HTTPS iframe、子路径静态资源、Cookie/CSRF、扫码失效/退出清理、worker 异常、配置写故障验收；不导入生产 backup、账号或 secret。
3. 重启仅测试加载项，确认每次默认禁用监听、旧历史不执行、模拟普通用户角色校验和失败关闭；查看独立 /data 权限及清理结果。
4. 停止并卸载测试加载项，移除独立模拟服务/VM 或恢复快照。

预期影响仅限临时 VM 的 CPU、内存、磁盘、网络和独立测试 /data。真实账号/设备人工验收和任何生产安装必须另行明确授权，不能以“继续”推定。
