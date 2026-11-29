# 本地发布候选审计

## 本轮文档更新（2026-11-29）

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
