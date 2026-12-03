# Marketplace 配套集成（本地原型）

这是现有**独立桥接**的只读诊断面板，不是 HA 应用（add-on）、独立播放器或独立小爱桥接。当前未发布到 Marketplace，未验证 Marketplace 安装器，也不支持连接只有 Supervisor Ingress 的 HA 应用。原有 HA 应用商店和 Docker 教程不变。

## 隔离环境试用

- 先按 [独立桥接部署说明](DEPLOYMENT.md) 的人工关口配置专用测试实例，从本分支源码构建；现有发布镜像没有这个接口。保持监听关闭即可试验诊断。
- 在测试桥接的受保护配置中设置 `MIOT_COMPANION_SECRET`：使用独立随机的 32 字节密钥、以 64 个小写十六进制字符保存。不要使用桥接管理密钥、MA JWT 或 HA 令牌，不要写到命令参数、日志或聊天。未设置时没有配套接口。
- 仅在网络命名空间确实共享回环时用 `http://127.0.0.1:<port>`；HA Container/OS 的回环通常不是桥接宿主机。跨主机仅接受证书可验证的私网 HTTPS origin。若使用私网反代，只转发精确路径 `GET /companion/v1/status`，其余路径一律拒绝；保留上游回环绑定，不在公网暴露，不记录 Authorization，不关闭 TLS 校验。原型不提供反代部署或现网迁移。
- 在隔离 HA 的配置目录放置完整的 `custom_components/xiaomi_speaker_ma_companion/`，重启隔离 HA 后，在「设置 → 设备与服务 → 添加集成」搜索 `Xiaomi Speaker MA Companion`，填写 origin（不加路径）和配套密钥。密钥保存在 HA 配置条目中，HA 配置目录及备份须按凭据保护。轮换密钥后删除并重新添加该条目。

## 诊断含义

`GET /companion/v1/status` 使用独立 Bearer 密钥，只返回 `{"version":1,"target_status_available":true}` 或相同结构的 `false`。它复用现有映射目标的只读播放器／活跃队列检查，不返回队列内容、设备身份或上游错误。诊断实体约每分钟刷新：**开** = 桥接读到状态；**关** = 桥接可访问但读不到状态；**不可用** = 配套 HTTP/认证/协议失败。开不表示音箱正在播放或实际出声。集成没有服务调用、播放实体、扫码、配置写入或启停监听能力。

## 0.1.0 本地打包与发布门槛

运行 `python3 scripts/package-companion.py <源码目录之外的新目录>`，生成独立的 HACS 源码根目录 `repository/`（包括 `hacs.json`、许可证和单一 integration），及供手动安装的版本化 ZIP 和 `SHA256SUMS`。不要将原桥接／HA 应用仓库作为 HACS Integration 添加。当前没有配套集成公开仓库、下载入口或已验收 Marketplace 安装路径。

- 必须在隔离 Core 中运行 `python scripts/test-companion-core.py <输出目录>/repository`，至少验收错误密钥、创建配置条目、传感器开／关／不可用、重复条目及卸载；随后对计划支持的当前 Core 版本重复验证。候选最低版本为 Core 2026.11.0（首个内置 Marketplace 版本）；本地 Ubuntu 工作流 `.github/workflows/companion-core-smoke.yml` 用 Python 3.14.2 验证 2026.11.0 和 2026.11.3，在实验分支推送时触发。[云端测试](https://github.com/knight914/xiaomi-speaker-musicassistant-tutorial/actions/runs/47109284912) 两版均通过隔离 Core 配置、实体状态、卸载及删除测试；未验证 Marketplace 安装。
- 必须在隔离环境验证本分支桥接与上述包实际联通，然后验证目标 Marketplace/HACS **Integration** 分类的下载、安装、更新和卸载。HACS 包装符合源码目录约定不等于 HACS 已安装，更不等于任何其他 Marketplace 支持。若要加入 HACS 默认列表，另查 [HACS 收录要求](https://www.hacs.xyz/docs/publish/include/)（验证、品牌、正式 Release 等）；发布需要单独授权。

## Supervisor 路径评估

现有应用只注册 Ingress 8099，没有映射端口，不使用宿主网络，也没有 HA／Supervisor API 权限。Ingress `ha-ingress.mjs` 在处理路由前检查 Supervisor 代理的来源地址，再用浏览器会话授权原 `/api/status`；该接口不是脱敏配套 API。原有隔离回归测试通过，但不等于真实 HAOS 网络验证。

Standalone 方案适合已运行独立桥接且能提供共享回环或私网 HTTPS 的用户，不适合作为现有 Supervisor 安装用户的即插即用方案。如果扩展 Supervisor，建议以独立、默认关闭的 TLS 监听器提供同一最小只读协议，专用密钥和明确启用，不改 Ingress 信任、不共享浏览器会话、不引入广权限令牌、不默认映射主机端口。须先在隔离 HAOS 验证 Core 到应用的寻址、证书信任、关闭时无监听、密钥拒绝、断线与撤销，再决定发布；此分支未实现该传输。

## 本地论坛草稿（未发布）

> Xiaomi Speaker MA 的只读配套集成已打成本地 0.1.0 候选包，还不是 Marketplace 安装入口。它只显示独立桥接能否读取已映射目标的 MA 状态，不接管播放、配对或监听，也不能连接当前仅支持 Ingress 的 Supervisor 应用。回环与打包检查已通过；隔离 Core 测试已通过，Marketplace 安装尚未验收。现有 HA 应用仍按原应用商店教程安装。
