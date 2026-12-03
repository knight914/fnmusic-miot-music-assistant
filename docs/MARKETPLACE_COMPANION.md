# Marketplace 配套集成（0.1.0 实验版：手动试装）

这是现有**独立桥接**的只读诊断面板，不是 HA 应用（add-on）、独立播放器或独立小爱桥接。当前未发布到 Marketplace，未验证 Marketplace 安装器，也不支持连接只有 Supervisor Ingress 的 HA 应用。原有 HA 应用商店和 Docker 教程不变。

## 试装前准备

- 一套可重启、可写配置目录的**隔离 HA**，不要在生产 HA 上试装。建议使用下方已跑过隔离 Core 测试的版本；这不是对所有 HA 安装类型的兼容承诺。
- 一套**专用独立桥接**，用包含 companion 源码的本分支构建，不用现有发布镜像。按[独立桥接教程](DEPLOYMENT.md)完成 MA 手动播放并确认出声、专用 MA 普通用户 JWT、小米真人扫码和单台映射。沿用教程的构建和配置流程，但把第 2 节克隆命令替换为下方命令，在全新目录中操作；桥接容器名、镜像标签、端口和数据目录也应与现有服务隔离。完成映射和只读检查后停止，不进入第 7 节启用监听。
- 从 **HA Core 自身**能访问桥接的地址：仅在确实共享回环网络命名空间时用 `http://127.0.0.1:<port>`；HA Container/OS 的回环通常不是桥接宿主机。其他情况用证书受 HA 信任的私网 HTTPS origin。若已有私网反代，只允许 `GET /companion/v1/status`，拒绝其余路径；上游保持回环绑定，不公网暴露、不记录 Authorization、不关闭 TLS 校验。没有合适网络路径就先停止，本指南不部署反代。

## 手动试装

1. 在管理电脑的全新目录取得本分支源码。也可用本分支 GitHub 页面 **Code → Download ZIP** 下载源码并解压；不要下载默认分支或 HA 应用发布镜像。

   ```sh
   git clone --branch docs/marketplace-companion-guide-20261203 --single-branch \
     https://github.com/knight914/xiaomi-speaker-musicassistant-tutorial.git xiaomi-companion-test
   ```

2. 在**测试桥接**的受保护环境文件中填写 `MIOT_COMPANION_SECRET`：独立随机的 32 字节密钥，保存为 64 个小写十六进制字符。用本机可信工具生成并私下填入，不复用桥接管理密钥、MA JWT 或 HA 令牌，不放入命令参数、Git、日志或聊天。按桥接教程重建测试容器以加载环境文件；仅重启不会重读文件。未设置该密钥时接口关闭。
3. 找到隔离 HA 的**实际配置目录**（含 `configuration.yaml`，HAOS/Container 内通常是 `/config`；从宿主机访问时使用对应挂载目录）。备份测试配置，将源码中的完整 [集成目录](../custom_components/xiaomi_speaker_ma_companion/)复制到配置目录下的 `custom_components/`，没有该父目录就新建。复制后应有 `<HA 配置目录>/custom_components/xiaomi_speaker_ma_companion/manifest.json`，不要多套一层目录，也不要只复制 `manifest.json`。如果同名目录已存在，先确认归属，不直接覆盖。
4. 重启**隔离 HA**。打开 **设置 → 设备与服务 → 添加集成**，搜索 **Xiaomi Speaker MA Companion**。填写 `Bridge origin`（仅协议、主机、可选端口，不加 `/companion/v1/status` 或 Ingress 路径）及 `Read-only companion key`（第 2 步的同一密钥）。密钥保存在 HA 配置条目中，配置目录和备份都要按凭据保护。

## 验证与移除

- 打开该集成条目的实体列表，也可在 **开发者工具 → 状态**查看其二元诊断实体。添加成功说明 HA 能认证并读取配套接口；等约一分钟，按下文区分开、关和不可用。无需启用语音监听或通过集成试播。要验证断线状态，只对专用测试桥接做停启，并等待轮询更新。
- 移除时先在 **设置 → 设备与服务**中打开该集成条目的菜单并删除。再删除本次复制的 `custom_components/xiaomi_speaker_ma_companion/`，重启隔离 HA，确认条目及其实体不再出现；不要删除其他集成或手改 `.storage`。若不再试用，从测试桥接配置删除 `MIOT_COMPANION_SECRET` 并重建测试容器，并撤掉专为试装设置的私网转发。仅删除 HA 条目不会撤销桥接侧密钥。

## 常见问题

- **找不到集成？** 确认目录层级和完整文件，重启 Core 后再搜索英文全名；仍不出现就看 HA 的系统日志。不要去应用商店或 Marketplace 粘贴 GitHub URL。
- **Invalid companion key？** 核对两端是否用同一专用密钥，以及测试桥接是否已重建。轮换后删除并重新添加 HA 条目，不能用 HA 或 MA 令牌替代。
- **Could not read the companion API？** 从 HA Core 的网络视角核对 origin、回环、证书信任和桥接版本。浏览器能打开 Ingress 不代表 Core 能访问配套接口。不要公开贴带凭据的日志。
- **只有 Supervisor 应用，或想让音箱播放？** 此集成不适用：它不配对、不提供播放器、也不控制播放。原有 HA 应用请看[应用商店教程](../README.md#在-home-assistant-应用商店安装010-实验版)。

## 诊断含义

`GET /companion/v1/status` 使用独立 Bearer 密钥，只返回 `{"version":1,"target_status_available":true}` 或相同结构的 `false`。它复用现有映射目标的只读播放器／活跃队列检查，不返回队列内容、设备身份或上游错误。诊断实体约每分钟刷新：**开** = 桥接读到状态；**关** = 桥接可访问但读不到状态；**不可用** = 配套 HTTP/认证/协议失败。开不表示音箱正在播放或实际出声。集成没有服务调用、播放实体、扫码、配置写入或启停监听能力。

## 测试覆盖与发布门槛

运行 `python3 scripts/package-companion.py <源码目录之外的新目录>`，生成独立的 HACS 源码根目录 `repository/`（包括 `hacs.json`、许可证和单一 integration），及供手动安装的版本化 ZIP 和 `SHA256SUMS`。不要将原桥接／HA 应用仓库作为 HACS Integration 添加。当前没有配套集成公开仓库、下载入口或已验收 Marketplace 安装路径。

- 必须在隔离 Core 中运行 `python scripts/test-companion-core.py <输出目录>/repository`，至少验收错误密钥、创建配置条目、传感器开／关／不可用、重复条目及卸载；随后对计划支持的当前 Core 版本重复验证。候选最低版本为 Core 2026.11.0（首个内置 Marketplace 版本）；[Ubuntu 工作流](../.github/workflows/companion-core-smoke.yml) 用 Python 3.14.2 验证 2026.11.0 和 2026.11.3，历史运行来自实验功能分支。[云端测试](https://github.com/knight914/xiaomi-speaker-musicassistant-tutorial/actions/runs/47109284912) 两版均通过隔离 Core 配置、实体状态、卸载及删除测试；这是隔离 Core 测试，不是本指南在实际 HAOS/Container 的手动试装验收。尚未验证真实独立桥接到 Core 的联通、私网 HTTPS 部署、真机出声或 Marketplace/HACS 安装。
- 必须在隔离环境验证本分支桥接与上述包实际联通，然后验证目标 Marketplace/HACS **Integration** 分类的下载、安装、更新和卸载。HACS 包装符合源码目录约定不等于 HACS 已安装，更不等于任何其他 Marketplace 支持。若要加入 HACS 默认列表，另查 [HACS 收录要求](https://www.hacs.xyz/docs/publish/include/)（验证、品牌、正式 Release 等）；发布需要单独授权。

## Supervisor 路径评估

现有应用只注册 Ingress 8099，没有映射端口，不使用宿主网络，也没有 HA／Supervisor API 权限。Ingress `ha-ingress.mjs` 在处理路由前检查 Supervisor 代理的来源地址，再用浏览器会话授权原 `/api/status`；该接口不是脱敏配套 API。原有隔离回归测试通过，但不等于真实 HAOS 网络验证。

Standalone 方案适合已运行独立桥接且能提供共享回环或私网 HTTPS 的用户，不适合作为现有 Supervisor 安装用户的即插即用方案。如果扩展 Supervisor，建议以独立、默认关闭的 TLS 监听器提供同一最小只读协议，专用密钥和明确启用，不改 Ingress 信任、不共享浏览器会话、不引入广权限令牌、不默认映射主机端口。须先在隔离 HAOS 验证 Core 到应用的寻址、证书信任、关闭时无监听、密钥拒绝、断线与撤销，再决定发布；此分支未实现该传输。
