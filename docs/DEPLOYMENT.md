# fnmusic-miot Music Assistant 适配（非官方）

这是 fnmusic-miot 的 **MA 独立运行模式**：保留小米账号认证、对话记录监听与语音路由，把找歌和队列控制交给 Music Assistant。它不是 Music Assistant、小米或 MiAir 官方项目，不包含 MiAir 魔改、音箱固件或音乐资源，不解除会员、试听、版权或地区限制。

## 架构与隔离边界

```text
小爱音箱 → 小米云对话记录 → 独立 MIOT 账号/监听器
                               ↓ 单台显式 mapping
                         MA WebSocket API
                               ↓
                     MA 已配置的播放器/音乐源
```

独立入口为 `miot-service/host/ma.mjs`，须显式设置 `MUSIC_BACKEND=ma`。独立数据目录、独立主机 Bearer Token、独立 MA 用户令牌，不读取旧飞牛服务数据。旧飞牛曲库、媒体流、网关、DLNA、AI 聊天与旧播放器入口不启动；不支持的旧路由返回 409，主机拒绝 WebSocket upgrade。源码仍保留部分上游模块供编译依赖，不代表这些功能在 MA 模式启用。

## 前期准备

1. 已运行 Music Assistant，并能从 MA 界面让目标音箱正常播放完整可用曲目。**先解决 MA 到音箱的播放问题，再安装本桥接。**
2. 继续使用已经可用的 MiAir/播放器配置；本项目不附 MiAir 改版，不替换音箱现有服务。
3. 从 **Music Assistant 自己的用户菜单**创建专用长期用户令牌（JWT）。不要使用 Home Assistant 的 system token、HA 长期令牌或集成内部令牌冒充 MA 用户 JWT。令牌权限及有效性以所用 MA 版本为准。
4. 能用目标音箱所属的小米账号扫码登录。本桥接需独立扫码，不复制旧服务 cookie、账号库或认证备份。
5. Linux Docker 主机（示例使用 host 网络）、Node.js 22、npm、Git；部署主机须能访问 MA WebSocket 与小米认证服务。准确校时，建议 NTP。
6. 选定一台音箱：`MA_ACCOUNT_ID` 是本独立 MIOT 创建的账号标识，`MA_DEVICE_ID` 是该账号下音箱设备标识，`MA_PLAYER_ID` 是 MA 的播放器标识。三者不是同一种 ID，禁止凭名称猜测。
7. 服务与令牌仅限可信私网/本机，禁止公网暴露。环境文件和认证卷应只允许部署管理员读取。

## 来源锁定与构建

基础来自 `https://github.com/le5inioo/fnmusic-miot`（本导出基线见 `docs/AUDIT.md`）；MIOT 核心来自 `https://github.com/songloft-org/songloft-plugin-miot`。保留根目录 MIT 署名及源码注释，不把他人版权改为自己的名字。

`src/data/` 在旧项目中被泛化的 `data/` ignore 规则误排除；本导出明确纳入 **6 个 SHA-256 验证过的上游字典/日历资源**，它们不是账号运行数据。锁定版本与逐文件 SHA 在 `miot-service/upstream-data-provenance.json`。禁止用空 JSON、空拼音表或来源不明文件替代。

```sh
cd miot-service
npm ci --ignore-scripts --no-audit --no-fund
npm run check
npm run build
npm test
```

如须恢复字典资源，单独准备可信上游 checkout 并固定到 provenance 所列 commit，再运行：

```sh
node scripts/restore-upstream-data.mjs /path/to/trusted/upstream-checkout
```

恢复脚本检查 commit 并从 Git 对象读取，不复制 checkout 中的未跟踪文件；恢复后还须与发布时 provenance 的文件 SHA 比较。npm 锁文件包含完整依赖完整性信息；发布时应记录所用 Node 镜像 digest、MA 版本及 npm 版本。默认镜像标签不是不可变锁，应在正式生产构建传入已核实的 digest。

## 创建独立私密目录

下面所有大写替换项均为占位，**不要直接照抄运行**。只在新目录操作，禁止指向现有飞牛/MIOT 数据卷。

```sh
install -d -m 700 /ABSOLUTE/NEW/MA_DATA /ABSOLUTE/NEW/MA_ADMIN
# node 官方镜像默认 UID 1000；按实际容器 UID 设置新目录所有者。
sudo chown 1000:1000 /ABSOLUTE/NEW/MA_DATA /ABSOLUTE/NEW/MA_ADMIN
```

创建私密环境文件（不要进 Git，不要贴到 issue）：

```dotenv
MUSIC_BACKEND=ma
MIOT_HOST=127.0.0.1
MIOT_PORT=8776
MIOT_DATA_DIR=/data/ma
MIOT_TOKEN=REPLACE_WITH_RANDOM_HOST_TOKEN_AT_LEAST_32_CHARS
MA_WS_URL=ws://REPLACE_WITH_PRIVATE_IPV4:MA_PORT/ws
MA_TOKEN_FILE=/data/admin/ma-token
MA_ACCOUNT_ID=REPLACE_WITH_INDEPENDENT_ACCOUNT_ID
MA_DEVICE_ID=REPLACE_WITH_XIAOMI_DEVICE_ID
MA_PLAYER_ID=REPLACE_WITH_MA_PLAYER_ID
```

`MA_WS_URL` 当前只接受 localhost 或受支持的私网/回环 IPv4 字面量，不能填写任意 DNS 名称；请用实际 MA 私网 IPv4 替换占位。即使先做小米扫码，启动时也需要非空 MA_TOKEN：推荐先用安全编辑器把 MA JWT 写入独立卷 `ma-token`；若文件尚不存在，则在私密环境文件暂设 `MA_TOKEN=setup-only-not-a-valid-jwt`，只可用于关闭监听的初始化，不能通过 MA 只读验证；保存真实 JWT 并重启后删除此占位环境值。

`MIOT_TOKEN` 与 MA JWT 必须不同；可用 `openssl rand -hex 32` 在本地生成前者。用安全编辑器填写，避免命令历史保存凭据。`MA_TOKEN_FILE` 内容为真正 MA 用户 JWT；文件权限设为 600。环境文件同样设为 600。首次扫码阶段可暂用非空、明显无效的 mapping 占位，保持监听和语音控制关闭；映射未填真实值前不要启用控制。

## Docker 部署示例

先完成前面的源码构建，再在仓库根目录：

```sh
docker build -f miot-service/Dockerfile.ma \
  --build-arg NODE_IMAGE='node:22-alpine@sha256:REPLACE_WITH_VERIFIED_DIGEST' \
  -t fnmusic-miot-ma:local miot-service

docker run -d --name fnmusic-miot-ma --restart unless-stopped \
  --network host --read-only --tmpfs /tmp \
  --env-file /ABSOLUTE/PRIVATE/ma.env \
  -v /ABSOLUTE/NEW/MA_DATA:/data/ma \
  -v /ABSOLUTE/NEW/MA_ADMIN:/data/admin:ro \
  fnmusic-miot-ma:local
```

不发布端口、不设置播放探针。host 网络为 Linux 示例，不宣称在所有 Docker Desktop/移动环境等价可用。固定回环监听意味着只能从宿主本地访问；需要远程管理时用受控 SSH 隧道，不改成公网监听。

## 独立认证与单台 mapping

主机 API 全部需要 `Authorization: Bearer <MIOT_TOKEN>`。不要在共享终端用带明文 token 的 curl，也不要把二维码链接/轮询响应截图公开。

1. 可通过 `/auth/qrcode`（POST，JSON `{}`）获取登录二维码与链接，以小米账号扫码；再调用 `/auth/qrcode/poll`（POST，请求体含上一步返回的 `account_id`），最后查看 `/auth/status` 与 `/accounts`。
2. 发布副本提供本机 HTTPS 辅助页 `host/ma-admin.mjs`，**可选，不是主服务自动启动项**。它读取 `ADMIN_ROOT` 下的 `key.pem`、`cert.pem`、`host-token`，监听 `127.0.0.1:19778`；用户名任意、密码为独立 MIOT_TOKEN。须自行生成/信任本机证书，且启动辅助页进程前设置与服务一致的 `MA_WS_URL`，在可信本机访问。辅助页只提供扫码和 MA 令牌只读认证；不会开启播放。令牌写入 `ma-token` 后重启主服务使其生效。用完关闭辅助进程，勿将证书私钥提交。
3. 读取独立账号返回的设备列表及 MA 中已确认的 player ID，更新私密环境文件三个 mapping，重建容器使环境生效。v1 只支持单台，不用多设备数组，不进行隐式名称匹配。
4. 首次运行默认 `conversation_monitor_enabled=false`、`voice_command_enabled=false`。本独立模式未开放旧 `/config` 写接口。**停掉容器后**，用本地脚本修改新数据卷 `storage.json` 内 JSON 字符串值 `config`，设上述两个开关为 true；账号 `accounts` 同样是 JSON 字符串，只保留目标设备 `managed=true`，其他设备设 false，再启动容器。不要直接编辑运行中的存储或旧服务数据。

可使用如下无凭据的本地开关脚本（路径按新数据卷调整）：

```sh
docker stop fnmusic-miot-ma
node --input-type=module - /ABSOLUTE/NEW/MA_DATA/storage.json <<'JS'
import fs from 'node:fs';
const file=process.argv[2];
const data=JSON.parse(fs.readFileSync(file,'utf8'));
const cfg=JSON.parse(data.config || '{}');
cfg.conversation_monitor_enabled=true;
cfg.voice_command_enabled=true;
cfg.debug_log_enabled=false;
data.config=JSON.stringify(cfg);
// 先人工核实 accounts 内 managed 设备只有 mapping 指定的一台。
fs.writeFileSync(file+'.tmp',JSON.stringify(data,null,2),{mode:0o600});
fs.renameSync(file+'.tmp',file);
JS
docker start fnmusic-miot-ma
```

启用前应通过 `/ma/info` 检查隔离模式，通过 `/ma/status` 只读检查 MA 通信，再确认 `/conversation/status` 仅监听目标设备。没有证据证明当前声音来自 MA 时，不算完成部署。

## 语音能力与边界

- 支持播放/放一首/来首/我想听等中文点歌；支持明确的歌手请求和上一首、下一首、暂停、停止、继续等控制。
- 搜索走 MA，可搜索已配置音乐源，不强制仅本地 library。候选需通过歌名、版本、可用性、显式歌手过滤；保留 MA 返回排序。不确定、无可用曲目、歧义或映射不符则失败关闭，不乱播。
- **strict previous**：读取活动队列，定位紧邻上一条队列项目 ID，再调用 play_index。不调用可能从第 5 秒以后重播当前曲的原生 previous，不 seek(0)，首项无上一首时不写入，队列变化时中止。
- **stop → idle → play 接管**：必要时先停止，轮询验证 idle 后才提交新播放；共享/同步队列或分组播放器禁止冒险接管，超时/结果不明不盲重试。
- 小爱可能先说“试听版/开会员”等原生提示，甚至先播原生试听。这是小米服务行为；桥接只能在获取新对话后请求 MA 接管，不能保证抑制提示、零延迟或原生试听完全不出现。
- 不支持 AI 聊天、音量/定时/多房间自动编排或任意旧插件 UI 能力。网络、供应商、版权、MA API 版本均可能影响结果。
- 首轮成功轮询只建立历史基线，不执行旧指令；首轮为空也保留启动时间下界；严格毫秒时间戳、去重和停启 generation 防止历史重放。校时异常会保守丢消息，应校准时钟，而不是重放历史。

## 日志、安全与诊断

默认不要启用 debug、HTTP wire dump、代理抓包或小米响应正文日志。错误日志使用安全代码，不应输出 JWT、cookie、设备 ID、原始对话或上游正文；这不等于所有上游模块绝不会打印个人信息，分享前仍须逐项脱敏。账号状态、二维码响应、storage.json、docker inspect/env、容器日志、备份、音频和用户媒体都不是可发布源码。

若令牌曾进入 Git/公开日志：先吊销更换，再处理历史；仅删除当前 README 不会清理 Git 对象。本导出不含 `.git`，建议新建干净历史，不从旧分支 merge 或复制旧 `.git`，不要推送旧 tags。

## 测试与真实验证声明

本地发布副本通过源码构建、语法检查和 56 项离线自动测试，详见 `docs/AUDIT.md`。mock 覆盖不等于真机端到端验收：测试使用合成账号/设备与候选数据，不访问现网。用户已确认此前部署成功；本次仅整理导出，未重新访问设备、重新扫码或操控音箱。不能据此宣称所有型号、MA 版本和音乐源均已实测。

建议部署者逐项验收：MA 界面播放 → 专用 MA 用户令牌认证 → 独立小米扫码 → 单台 mapping → 监听只接收新记录 → 点歌确实来自 MA → strict previous → 暂停/恢复/停止 → 并发取消与失败不乱播。保留结果而不是公开原始用户数据。

## 卸载和回滚

```sh
docker stop fnmusic-miot-ma
docker rm fnmusic-miot-ma
```

关闭自己启动的可选认证辅助进程，移除自己的管理隧道；在 MA 撤销本项目专用令牌。数据卷先加密备份并保留，不自动删除账号资料。回滚只重建本桥接容器并使用此前可信镜像/独立卷备份，不覆盖旧飞牛服务数据、不重装 MiAir、不重启音箱。若恢复卷含过期或泄漏凭据，重新认证而非沿用。

## 许可证与发布状态

保留根目录 fnmusic-miot 的 MIT 及原作者署名；**上游 songloft-plugin-miot 固定版本实际为 Apache-2.0，不是 MIT**，已通过官方 GitHub Contents API 获取完整文本存入 `LICENSE.upstream`。衍生源码须同时遵守相关原始授权，不得将整个项目误称“仅 MIT”。`LICENSE.ws` 保留 ws MIT 文本，npm 依赖各有自己的许可；修改及来源说明见 `NOTICE.md`。**目前是本地候选导出，不是已经发布的 GitHub 版本。** 仓库创建和推送由后续发布步骤执行。
