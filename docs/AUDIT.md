# 本地发布候选审计

## 状态

- 原项目分支：feat/ma-isolated-20261129。
- 原项目 HEAD：ab4bdd9ad097e022ef130103c991495fdcfb0bb1；MA 工作修改尚未 commit，所以此 SHA 不是 MA 完整源码 SHA。
- 导出路径：/var/minis/workspace/fnmusic-ma-publish。
- 本轮未 commit、未新建 Git 仓库、未创建远端仓库、未 push；未调用设备、播放、认证或部署命令。原工作区和运行数据未修改。
- 用户已选择新建公开仓库并授权干净新历史初始化；实际创建/push 留给主会话。建议名称 fnmusic-miot-music-assistant。

## 白名单导出与隐私

仅导出受选源码、npm 锁文件、测试、许可证及经 SHA 验证的构建字典；不复制旧 Git 历史。原项目中的认证/容器验证报告、隧道脚本、inspect、备份、日志、音频、用户媒体和数据卷不进入导出。旧前端（包括字体）、飞牛适配器和未使用宿主入口不分发。

发现并已在导出副本修正：host/ma-admin.mjs 的具体 MA 私网地址改为 MA_WS_URL；实测 MA 候选响应含个人 provider instance/曲库 ID/图片 proxy 信息，已整体替换为合成夹具并同步测试断言；对话 fixture 改为合成内容与固定合成时间戳。原件不删除。

最终源码文本扫描检查私网实址、JWT、私钥、GitHub token、个人 home 路径、硬编码凭据及不应发布路径：未发现未豁免项。测试白名单仅 tests/ma-host.test.mjs 第 12、13 行的显式 offline/fake 认证值；它们不是可用凭据。扫描只输出文件/行号/类别，不输出命中片段。

URL 分类复核：GitHub/官方原始资源、npm registry、Apache、国务院日历来源、小米官方认证 API、上游默认 AI 接口，以及 localhost/回环/变量/示例占位。未发现个人域名。192.168.x.x 是不可用示例，不是真实地址。源码中的账号/设备字段名、合成 a/d/p/fake ID 和原作者合法署名保留；不把正常接口字段误当泄漏删除。

不包含 .git、node_modules、bundle、dist、.env、证书私钥、storage.json 或构建二进制。发布树中 src/data 是上游字典资源，已特别从 runtime data ignore 中豁免。

## 真实执行结果

Node v22.23.2；使用本机已有依赖临时复制到导出副本离线验证，随后已移除。

- npm run check：成功。
- npm run build：成功，约 1.5 MB bundle（验证后移除，不发布）。
- npm test：56 tests，56 pass，0 fail；duration 5755.002 ms。
- 测试含 mock MA RPC/传输、本机宿主启动与鉴权/隔离路由、候选选择、自然语言、严格上一首、接管、历史基线与取消。网络防护测试阻止子进程意外访问外网。
- 原项目 git diff --check：成功；diff/status 已检查，原有 5 个修改文件及 MA 未跟踪文件保持原状。
- 本机无 docker 命令，未执行 Docker 镜像构建或容器验证。Dockerfile 和示例仅静态核对；不得宣称镜像已实构建。
- 用户此前确认现网部署成功。本轮没有重做真机验收；离线合成测试不能证明所有 MA 版本/播放器/音乐源端到端兼容。

## 教程自洽检查

示例与当前代码一致：ma.mjs 入口、独立目录、私网 IPv4 MA WS 地址、非空令牌、单台三个 mapping；默认关闭监听；不支持旧 config API，采用停止新容器后修改新存储配置；token file 必须可读，初始为空文件或不含 token 会使启动失败。HTTPS 辅助页单独启动且仅本机，主容器默认只读挂载令牌目录；若用辅助页保存令牌，辅助进程需在独立受控环境拥有该目录写权限。首次创建目录须给容器 UID 1000 正确所有权，父目录也须允许遍历。

## 许可证

保留 fnmusic-miot MIT 原署名。GitHub raw 地址首次 TLS 失败后，已用官方 GitHub Contents API 获取固定版本上游 LICENSE，确认 Apache-2.0，完整保存为 LICENSE.upstream。Git tree 复核未发现根 NOTICE。NOTICE.md 标明来源和修改，不误称全项目仅 MIT；ws MIT 单独保留。公开分发镜像/二进制时仍须收集打包 npm 依赖许可证。

## 后续发布边界

仅以本导出建立干净新历史，禁止从原 .git 复制对象、合并旧历史或推送旧 tags。首次公开推送前核实目标 owner/可见性/默认分支，再核对清单哈希。首次 push 为默认分支的用户例外授权已记录，但本任务未执行。实际远端地址与提交 SHA 应由后续发布步骤生成，不能把原基线 SHA 当成公开提交。

校验文件为 MANIFEST.sha256（每个发布文件 SHA-256，不包含自身）；外部源码压缩包为 fnmusic-ma-publish.tar.gz，SHA-256 见相邻 .sha256 文件。无新 commit，因此“最终 Git SHA”不存在，使用清单和压缩包哈希标识本候选。
