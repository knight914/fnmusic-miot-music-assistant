# 从零部署：小爱语音 → Music Assistant（单台设备）

AI 开始前先读 [AGENTS.md](../AGENTS.md)。这不是无人值守部署：MA 手动出声确认、普通用户令牌与真实小米扫码必须由用户参与。

本教程与仓库默认 **main** 一起维护，直接克隆即可，无需切换文档分支；使用独立桥接容器和 Linux Docker host 网络。所有服务只绑定宿主机回环地址，不需要音箱 SSH，不使用 Minis 隧道。项目非官方、不提供音源，也不解除会员、试听、版权或地区限制。

按顺序做；某步没有达到“应看到”的结果，就先停在该步。下面的维护命令在 **Docker 宿主机**执行；只有标明“管理电脑”的 SSH 命令例外。需要管理员权限：先 `sudo -i` 进入 root Bash，后续在同一个终端执行。不要在共享主机/录屏终端输入凭据。

## 0. 先确认音箱能由 MA 手动播放

1. 按 [Music Assistant 官方安装文档](https://www.music-assistant.io/installation/) 安装 MA。记下当前 MA 版本、私网 IPv4、WebSocket 端口；不要把 Home Assistant 的地址当作 MA 地址。
2. 在 MA 配置自己的音乐源与目标播放器。在 MA 界面选择目标音箱，搜索一首已获授权的完整歌曲，点击播放，再试暂停、继续、停止。
3. **必须真实听见该音箱播放**，并确认 MA 队列/进度在变化。如果 MA 本身无声，先修复音源、播放器和网络，本桥接不能解决输出链路问题。
4. 若设备没有可用的 MA 播放器接入，才考虑 MiAir：[MiAir Next 参考链接](https://github.com/mrdeer1997/miair-next)。该链接此前核验返回 404，不能提供可核实的通用安装指令。已经能播放的 MiAir 不要重装；尚未接入的设备需要先找到对应型号可用的 MiAir 项目及其文档。**本项目不能保证所有小爱机型可接入**。
5. 国内音源扩展是可选第三方项目，不是 MA 本体或本桥接依赖：[3.5.0 发布说明](https://github.com/andychao2024/music-assistant-providers/releases/tag/3.5.0)、[Gitee](https://gitee.com/andychao2020/music-assistant-providers)。版本以原项目兼容说明为准。

**应看到：** MA 界面能独立让指定音箱完整播放。只听见小爱的原生试听不算通过。

## 1. 检查宿主机

以下以 Debian/Ubuntu 为例；其他发行版安装等价工具，不要在 iOS/Minis 的模拟 Linux 内照搬 Docker 部署。

```bash
sudo -i
apt-get update
apt-get install -y git curl openssl ca-certificates iproute2
# Node.js 22 和 Docker 请按各自官方文档安装，勿盲跑来历不明的安装脚本。
node --version
npm --version
git --version
docker version
docker info --format '{{.OSType}}'
date -Is
ss -ltn '( sport = :8776 or sport = :19778 )'
```

- [Node.js 官方下载](https://nodejs.org/en/download)：本教程使用 Node **22.x**，npm 必须可用。
- [Docker Engine 官方安装](https://docs.docker.com/engine/install/)：`docker version` 应同时有 Client 和 Server，最后输出 `linux`。`Cannot connect` 表示 Docker daemon 尚未启动；权限不足则检查 root 会话/安装。
- `ss` 应没有服务占用 8776、19778。若已占用，先查明来源，不停止未知进程。本教程辅助页代理端口固定为 8776，不宜单独改主服务端口。
- 时间应正确，启用主机 NTP；云对话按毫秒时间戳去重，错误时钟会丢掉新消息。
- 宿主机需要访问 GitHub/npm、镜像仓库、小米登录/对话服务和 MA；音箱也需能访问 MA 实际音频输出地址。

## 2. 克隆默认仓库并安装构建

默认 main 已包含完整教程与 `docs/helpers`；不需要切换分支。

```bash
install -d /opt
cd /opt
git clone \
  https://github.com/knight914/xiaomi-speaker-musicassistant-tutorial.git fnmusic-miot-ma
cd /opt/fnmusic-miot-ma
git branch --show-current
git rev-parse HEAD
sh scripts/preflight.sh
# 先检查 FAIL/WARN；解决冲突并人工核对目录后，才继续下列命令。
cd miot-service
npm ci --ignore-scripts --no-audit --no-fund
npm run check
npm run build
npm test
node --test ../docs/helpers/setup.test.mjs ../scripts/preflight.test.mjs
cd /opt/fnmusic-miot-ma
```

**应看到：** 默认分支为 `main`；构建产生 `miot-service/bundle/main.js`；测试全部通过。保存自己的 commit 号供回滚。npm 失败先查 Node 版本、网络和锁文件，不删除锁文件“修复”；不要用空 JSON 替代 `src/data` 字典。资源来源见 `miot-service/upstream-data-provenance.json`。

若 `/opt/fnmusic-miot-ma` 已存在：不要覆盖。先用 `git remote -v` 确认是本仓库，`git status --short` 确认无个人改动，`git branch --show-current` 确认当前为 `main`，再执行 `git fetch origin`、`git merge --ff-only origin/main`，并重新构建。非 main、存在改动或不能快进时先停下，不 reset、不丢弃变更；本教程不要求旧工作副本切分支，可改用另一全新源码目录并同步调整后续源码路径。已有其他服务请使用另一个全新部署目录，不共用认证数据。

构建镜像：

```bash
docker build -f miot-service/Dockerfile.ma -t fnmusic-miot-ma:local miot-service
docker image inspect fnmusic-miot-ma:local --format '{{.Id}}'
```

**应看到：** 镜像构建成功并有 sha256 ID。Dockerfile 会安装自身依赖，但不会替你构建 bundle，因此前面的 `npm run build` 不能省。默认基础镜像是 `node:22-alpine`；正式固定生产版本时用你自行核实的镜像 digest 传入 `--build-arg NODE_IMAGE=node:22-alpine@sha256:实际digest`，不要照抄虚构 digest。

## 3. 创建全新的私密数据目录与独立主机令牌

统一目录如下；源码与私密数据严格分开：

| 位置 | 用途 |
|---|---|
| `/opt/fnmusic-miot-ma` | Git 源码 |
| `/srv/fnmusic-miot-ma/ma.env` | Docker 环境文件（600） |
| `/srv/fnmusic-miot-ma/data` | 唯一运行数据卷，容器内 `/data/ma` |
| `/srv/fnmusic-miot-ma/admin` | 认证文件，容器内 `/data/admin` |

下面会询问 **MA WebSocket URL，不是令牌**。填第 0 步核实的真实地址，例如格式 `ws://MA私网IPv4:实际端口/ws`。不能原样输入中文；端口不得凭本教程猜测。当前运行代码接受 localhost、私网/回环 IPv4（也接受实现列出的 100.64/10 地址），不接受普通 DNS 名、IPv6、公网地址或 URL 查询参数。

```bash
cd /opt/fnmusic-miot-ma
umask 077
read -r -p '输入实际 MA WebSocket URL: ' MA_URL
node docs/helpers/setup.mjs init /srv/fnmusic-miot-ma "$MA_URL"
unset MA_URL
chown -R 1000:1000 /srv/fnmusic-miot-ma
chmod 700 /srv/fnmusic-miot-ma /srv/fnmusic-miot-ma/data /srv/fnmusic-miot-ma/admin
chmod 600 /srv/fnmusic-miot-ma/ma.env /srv/fnmusic-miot-ma/admin/host-token
```

**应看到：** `Created private environment...`，不显示任何 token。工具自动随机生成 64 位十六进制 **MIOT_TOKEN**，写入环境文件及 `admin/host-token`，不进入命令历史。它只用于本桥接 HTTP/辅助页，不是小米 token，也不是 MA JWT。

工具拒绝覆盖已有 `ma.env`。目录已存在时先检查自己是否重复部署，不能把旧飞牛/其他 MIOT 数据复制进来。

初始化环境中 `MA_TOKEN=setup-only-not-a-valid-jwt` 是明确无效的临时启动占位，三个 mapping 同样为 `SETUP_DISABLED`。这是为了先进入扫码设置；不会让 MA 认证成功，首次默认监听/语音均为关闭。后面映射工具会移除占位令牌。**绝不能用初始化卷直接启用监听。**

## 4. 首次启动主服务（保持监听关闭）

在当前 root Bash 定义启动函数；开新终端需要重新粘贴此函数。它不读取 token 到终端，也不把 env 文件当 shell 脚本执行：

```bash
run_ma() {
  docker run -d --name fnmusic-miot-ma --restart unless-stopped \
    --network host --read-only --tmpfs /tmp \
    --env-file /srv/fnmusic-miot-ma/ma.env \
    --mount type=bind,src=/srv/fnmusic-miot-ma/data,dst=/data/ma \
    --mount type=bind,src=/srv/fnmusic-miot-ma/admin,dst=/data/admin,readonly \
    fnmusic-miot-ma:local
}
run_ma
docker ps --filter name=fnmusic-miot-ma
docker logs --tail 30 fnmusic-miot-ma
node docs/helpers/setup.mjs api /srv/fnmusic-miot-ma /ma/info
node docs/helpers/setup.mjs api /srv/fnmusic-miot-ma /conversation/status
```

**应看到：** 容器运行，日志有 `ready (authenticated private HTTP; no playback on startup)`；`/ma/info` 返回 HTTP 200、`backend: ma`；监听状态 `is_enabled: false`。此时 `/ma/status` 返回 503/unknown 属于预期：还没有真实 JWT 和 player mapping。

没有 `-p` 映射；HTTP 只在宿主机 `127.0.0.1:8776` 可访问。Docker Desktop 的 host 网络不保证等价，本教程仅覆盖 Linux Engine。

- `EACCES`：检查数据目录确属 UID/GID 1000，且所有父目录有可遍历权限。容器以 `node`（1000）运行；不要为了方便改成 root/777。
- `independent_host_token_required`：环境文件丢失或 token 不足 32 字符。
- `ma_mapping_required`、`ma_private_url_and_token_required`：初始化 env 未正确生成、URL 不受支持或令牌占位被提前删掉。
- 容器反复重启：先 `docker stop fnmusic-miot-ma`，修正后再启；不要删数据碰运气。

## 5. 真正启动登录辅助页

`host/ma-admin.mjs` 是**另一个进程**，主服务不会自动启动它。本教程在宿主机前台启动，只在设置期间运行；不是镜像内额外守护服务。它的代理固定连接本机 8776，所以第 4 步主服务必须先运行。

### 5.1 创建本地 HTTPS 证书

```bash
cd /opt/fnmusic-miot-ma
openssl req -x509 -newkey rsa:2048 -sha256 -nodes -days 7 \
  -keyout /srv/fnmusic-miot-ma/admin/key.pem \
  -out /srv/fnmusic-miot-ma/admin/cert.pem \
  -subj '/CN=localhost' \
  -addext 'subjectAltName=DNS:localhost,IP:127.0.0.1' \
  -addext 'basicConstraints=critical,CA:TRUE'
chown 1000:1000 /srv/fnmusic-miot-ma/admin/key.pem /srv/fnmusic-miot-ma/admin/cert.pem
chmod 600 /srv/fnmusic-miot-ma/admin/key.pem
chmod 644 /srv/fnmusic-miot-ma/admin/cert.pem
openssl x509 -in /srv/fnmusic-miot-ma/admin/cert.pem -noout -fingerprint -sha256
```

**应看到：** 证书生成及 SHA-256 指纹。只复制 `cert.pem` 给管理电脑，不复制 `key.pem`。可通过已验证主机密钥的 SSH/SCP 复制公钥证书，在管理电脑的证书管理器中临时信任，并核对指纹。不接受来源不明的证书，不关闭浏览器全局证书校验；用完撤销临时信任。

### 5.2 前台启动辅助页

在宿主机另一个 root 终端执行（主终端保留供后续维护）：

```bash
cd /opt/fnmusic-miot-ma
MA_WS_URL="$(node -e 'const fs=require("fs");const s=fs.readFileSync("/srv/fnmusic-miot-ma/ma.env","utf8");console.log(s.split("\n").find(x=>x.startsWith("MA_WS_URL=")).slice(10))')" \
ADMIN_ROOT=/srv/fnmusic-miot-ma/admin \
node miot-service/host/ma-admin.mjs
```

**应看到：** 进程留在前台（不一定打印日志）。主终端 `ss -ltn '( sport = :19778 )'` 可看到 `127.0.0.1:19778`。`EADDRINUSE` 表示已有进程，先查清；缺少 key/cert/host-token 则回看前一步。不要用 `nohup`、公网反代或改 0.0.0.0。

### 5.3 从管理电脑打开

若浏览器就在宿主机上，直接打开 **https://localhost:19778**。若宿主机是无桌面的服务器，在自己的管理电脑终端执行下面命令；将“部署用户名”和“宿主机地址”替换成已有 SSH 登录信息：

```bash
ssh -N -o ExitOnForwardFailure=yes -L 19778:127.0.0.1:19778 部署用户名@宿主机地址
```

保持这个 SSH 窗口打开；浏览器仍访问 **https://localhost:19778**，而不是服务器 IP。证书必须先按 5.1 通过安全渠道信任。这里是普通 SSH 转发，与 Minis 无关。若电脑已有 19778 服务，先解决冲突；不能随意换浏览器端口，辅助页 Origin 白名单只允许 `https://localhost:19778` 和 `https://127.0.0.1:19778`。

浏览器提示 Basic 登录：用户名任意（如 `admin`），密码是私密文件 `admin/host-token` 中的 **MIOT_TOKEN**。使用宿主机可信本地编辑器打开文件并私下转入密码管理器/登录框；不要运行 `cat` 把 token 打进日志，不要放进命令行参数、聊天、issue 或截图。辅助页使用相同的独立主机 token，不另有默认密码。

**应看到：** 页面标题“独立 MA 认证”。401 检查 Basic 密码；502 检查主服务 8776；403 检查浏览器 URL/Origin；连接拒绝检查前台辅助进程和 SSH 是否仍在运行。

### 5.4 保存 MA 普通用户 JWT，再扫码小米

1. 在 **MA 自己的用户菜单**中，以专用普通用户创建长期用户令牌（JWT）。不同 MA 版本菜单位置可能不同；若你的版本没有此功能，先核实 MA 版本/官方用户认证文档，不能拿 HA token 替代。
2. 把 JWT 只粘贴进辅助页的密码输入框，点击“保存并只读验证”。不要把它写到 shell 命令/聊天。页面应返回 `success: true`，宿主机 `admin/ma-token` 已以 600 保存。这个操作仅 auth，不播放。
3. 点击“获取二维码”，用目标音箱所属小米账号扫码并确认；可用页面的小米登录链接。不要公开二维码/链接。
4. 点击“检查扫码结果”，必要时再次点击，直到 `state: success`。成功响应的 `account_id` 是真实账号 ID，可能与最初 `qr_...` 临时 ID 不同。再点“认证状态”，应 `logged_in: true`、`is_valid: true`。
5. 二维码过期则重新获取；多重验证/地区/账号限制可能要求你先在官方小米客户端完成验证。本页面不是完整旧前端，不保证可处理所有密码、短信或风控流程。

**应看到：** MA 只读认证成功、小米扫码成功。`token_validation_failed` 不一定只是 token 错，也可能 MA URL/网络不通；先在 MA 界面确认用户令牌有效，再查主机到 MA 网络。**23/system token 错误请看第 10 节**。

设置完成后在辅助页进程窗口按 `Ctrl+C`，管理电脑的 SSH 窗口也按 `Ctrl+C`。无需一直运行认证页。后续主服务会读取同一个 admin 卷中的 `ma-token`；这是文件内容更新，必须重启/重建才能被加载。

## 6. 获取设备和 MA player，停机写入单台映射

### 6.1 先读取已有账号与 MA 播放器

回到宿主机主终端：

```bash
cd /opt/fnmusic-miot-ma
node docs/helpers/setup.mjs api /srv/fnmusic-miot-ma /auth/status
node docs/helpers/setup.mjs api /srv/fnmusic-miot-ma /accounts
node docs/helpers/setup.mjs players /srv/fnmusic-miot-ma
```

**应看到：** 小米账号有效；最后一个命令列出 MA `player_id/name/available/synced_to/group_members`。它只调用 MA WebSocket 的 `auth`、`players/all`，不播放、不改队列。选第 0 步真实出声的那个、`available` 不为 false 的独立 player；不要把同步从机/分组当作独立音箱。

`/accounts` 工具只显示账号 ID、设备 ID/名称和 managed，不直接输出服务凭据。仍含私人设备信息，别公开。三个 ID 含义：

| 环境变量 | 必须取自 |
|---|---|
| `MA_ACCOUNT_ID` | 本独立服务 `/accounts` 的 `account_id`，不是临时二维码 ID |
| `MA_DEVICE_ID` | 该账号设备列表的 `device_id`，不是 MIoT DID、IP 或音箱名称 |
| `MA_PLAYER_ID` | MA `players/all` 返回的 `player_id`，不是播放器显示名 |

**重要实现限制：** MA 模式未注册旧设备管理路由；`GET /mina/devices` 和旧 `/config` 返回 409，不能用旧 UI 勾选设备。扫码只保存认证，未必填充设备列表；所以看到 `devices: []` 不能直接启用监听。使用下一步停机维护工具获取真实设备，不手编未知 JSON 字段。

### 6.2 安全停机并刷新小米设备

此步骤会访问小米云的设备列表，但不会创建监听器或播放器。主服务必须停止，避免两个进程同时写同一 JSON。

```bash
docker stop fnmusic-miot-ma
docker inspect --format '{{.State.Running}}' fnmusic-miot-ma
node docs/helpers/setup.mjs disable /srv/fnmusic-miot-ma STOPPED
cd /opt/fnmusic-miot-ma/miot-service
./node_modules/.bin/esbuild ../docs/helpers/refresh-devices.ts \
  --bundle --platform=node --format=esm --target=node22 \
  --outfile=../docs/helpers/refresh-devices.local.mjs
cd /opt/fnmusic-miot-ma
node docs/helpers/refresh-devices.local.mjs /srv/fnmusic-miot-ma/data STOPPED
chown -R 1000:1000 /srv/fnmusic-miot-ma
node docs/helpers/setup.mjs inspect /srv/fnmusic-miot-ma
```

**应看到：** inspect 输出 `false`；构建辅助脚本成功；工具列出真实账号和音箱，所有设备 `managed: false`；最后 `monitor/voice` 都为 false。`STOPPED` 是人为确认参数，不是自动停机器，必须真的先停容器。若提示没有账号、未认证或空列表，保持停止，检查扫码/小米网络；该工具遇到空结果不会抹掉原设备缓存。可能已完成部分账号刷新，所以失败后也须重新 inspect，不能盲开监听。

辅助脚本直接复用仓库的 `AuthService`、`MinaHTTPClient.getDeviceList()`、`AccountManager.updateDeviceList()`；不复制其他项目认证、不调用播放。编译产物 `refresh-devices.local.mjs` 只在本地使用，不需要提交 Git。

### 6.3 写入目标并检查

下面 `read` 输入三个**真实 ID**；不要粘贴 token。停止状态下执行：

```bash
read -r -p '小米 account_id: ' ACCOUNT_ID
read -r -p '小米 device_id: ' DEVICE_ID
read -r -p 'MA player_id: ' PLAYER_ID
node docs/helpers/setup.mjs map /srv/fnmusic-miot-ma STOPPED "$ACCOUNT_ID" "$DEVICE_ID" "$PLAYER_ID"
unset ACCOUNT_ID DEVICE_ID PLAYER_ID
chown -R 1000:1000 /srv/fnmusic-miot-ma
node docs/helpers/setup.mjs inspect /srv/fnmusic-miot-ma
```

**应看到：** `One device mapped; both switches OFF`；所有账号合计恰好一台 `managed: true`，正是你选的目标，`monitor/voice` 仍为 false。工具验证目标已在真实存储中，缺设备拒绝写入；它不会替你证明小米设备与 MA player 是同一实体，需要依据第 0 步的出声测试确认。

为便于理解而非让你手填：`data/storage.json` 顶层是 KV 对象，`config` 是一个 **JSON 字符串**，`accounts` 是另一个 **JSON 字符串（解析后为账号数组）**。账号字段 `id/devices`，设备字段 `device_id/device_name/managed`；账号还含 pass_token、services 等认证资料，不能公开。工具只修改两开关/debug 和已有设备的 managed，保留其他字段，写前产生 `storage.json.backup-时间戳`（600），再原子替换。不要用一般 JSON 编辑器把字符串改成对象，也不要在运行中写文件。

### 6.4 重建容器以加载真实环境

环境变量改过必须 **rm + run**；`docker restart` 不会读取更新的 env 文件。数据 bind 路径与前面完全一致，不会因删除容器丢失。

```bash
docker rm fnmusic-miot-ma
run_ma
node docs/helpers/setup.mjs api /srv/fnmusic-miot-ma /ma/status
node docs/helpers/setup.mjs api /srv/fnmusic-miot-ma /conversation/status
```

**应看到：** `/ma/status` HTTP 200，返回 `backend: ma` 以及目标活动 `queue`；监听仍 `is_enabled: false`。主服务刚启动时可能需要稍后再检查账号自动认证；但 MA 503 不应跳过：先查 JWT、URL、player 是否存在且可用、有无活动队列。该接口只读，不会自动开始播放。

## 7. 最后才开启监听

确认下面每一项后再执行：

- [ ] 第 0 步手动 MA 播放通过；JWT 认证通过。
- [ ] `/ma/status` 200，确实是目标 player 的队列。
- [ ] inspect 只有一台 `managed: true`，且映射就是同一台。
- [ ] 关闭其他会同时接管这台音箱的语音桥接实例；不改旧卷，不让两个桥接抢播。
- [ ] 主机时间正确；没有启用调试、抓包或对话 webhook。

```bash
docker stop fnmusic-miot-ma
node docs/helpers/setup.mjs enable /srv/fnmusic-miot-ma STOPPED
chown -R 1000:1000 /srv/fnmusic-miot-ma
node docs/helpers/setup.mjs inspect /srv/fnmusic-miot-ma
docker start fnmusic-miot-ma
node docs/helpers/setup.mjs api /srv/fnmusic-miot-ma /conversation/status
```

**应看到：** 工具确认单 mapping，两开关 ON；状态 `is_enabled: true`、`device_count: 1`，`devices[0]` 是目标账号/设备，`is_running: true`。轮询成功后该设备 `primed: true`，即已建立历史基线。若暂时 0 台，可稍后重查；持续 0 台先查小米登录、网络、stored managed，不连续重启。若大于 1 台，立即停机 disable，不能继续测试。

新发现设备时上游 `updateDeviceList` 默认 managed=true；本工具已在刷新后全部关闭再单独选择。后续重新扫码、换账号、刷新列表或更新版本后，**重新执行停机 inspect/单台映射检查**。不要把单设备保证当作所有后续变更的永久保证。

## 8. 第一次说什么，怎样算成功

等 `primed: true` 后，再对目标音箱说一条**新口令**：

1. “播放 [一首 MA 手动搜索确实可播放的明确歌名]”；必要时说“播放 [歌手] 的 [歌名]”。
2. 在 MA 界面看该目标队列、当前曲目和播放进度，并实际听声音。
3. 再说“暂停”“继续”“下一首”“停止”。
4. 验证“上一首”时，先让 MA 队列至少两首且位于第二首；第一首没有上一条应不动作。

**通过标准：** 新口令触发 MA 搜索和目标队列变化，真正由 MA 输出；停止/暂停确实作用于该队列。小爱可能先说“试听/开会员”或先播原生试听，这并不证明桥接失败，也不证明 MA 成功。项目不能禁止小爱原生提示、保证零延迟或解除音源限制。

监听首轮只建立历史基线，不执行旧记录；首轮空列表也使用启动时间下界。不要为了补旧口令倒改时间、编辑历史时间戳或重放存储，直接说一条新口令。

## 9. 日常查看与安全停用

```bash
cd /opt/fnmusic-miot-ma
docker ps --filter name=fnmusic-miot-ma
docker logs --tail 80 fnmusic-miot-ma
node docs/helpers/setup.mjs api /srv/fnmusic-miot-ma /ma/info
node docs/helpers/setup.mjs api /srv/fnmusic-miot-ma /ma/status
node docs/helpers/setup.mjs api /srv/fnmusic-miot-ma /conversation/status
```

日志/状态含私人信息的可能性不能排除，不要原样贴到公开 issue。不要开 HTTP wire dump，不运行 `docker inspect` 全量输出（会含 env），不 `cat ma.env/storage.json/ma-token/host-token`。API 工具的 Bearer 从文件读入，不进入 argv 或 shell history；Docker 管理员仍可读环境/卷，因此宿主机也必须可信。

只想关闭桥接、保留登录：

```bash
docker stop fnmusic-miot-ma
node docs/helpers/setup.mjs disable /srv/fnmusic-miot-ma STOPPED
chown -R 1000:1000 /srv/fnmusic-miot-ma
docker start fnmusic-miot-ma
```

应恢复 `is_enabled: false`，不再监听/分流；这不是停止 MA 自己的播放，也不会重置音箱。

## 10. 常见故障：按顺序排，不盲重试

| 现象 | 核查与处理 |
|---|---|
| MA 认证 23、system token、`ma_auth_failed_23` | 使用 MA 自己普通用户的长期 JWT，不是 HA system token、HA 长期令牌或集成内部 token。重新从 MA 用户菜单生成，开辅助页保存，停机再启动读入。错误号含义随 MA 版本变化，不只凭 23 就判断唯一原因。 |
| 辅助页验证成功，但服务 `/ma/status` 503 | 服务未重读 token、env mapping 未重建、MA player 不可用/无活动队列都有可能。先运行 players 工具确认 JWT 与列表，再核对 ID；`/ma/status` 故意仅给 unknown，不泄露上游响应。 |
| 辅助页一直验证失败 | 核对同一 MA_WS_URL、端口、`/ws` 路径、协议及可信 TLS 证书；宿主机到 MA 是否可达；JWT 是否过期/已撤销。不要关闭 TLS 验证或改公网 URL。 |
| 小爱有反应，桥接没有新消息 | 查看 `/auth/status`、`/conversation/status` 的目标、`is_running/primed`、时钟。确认是在基线后说的新话、账号正确；风控/网络/云记录延迟不是重启就能修复。 |
| `devices: []` / 监听 0 台 | MA 模式没有 `/mina/devices` 管理接口。按 6.2 关闭监听并停机运行刷新脚本；别手写设备字段/复制旧账号库。 |
| 搜索不到、含糊点歌不播放 | 先在 MA 用相同歌名/歌手搜索。桥接搜索 MA 已配置源（不只 library），再做可用性/版本/明确歌手过滤；无合格候选或歧义会失败关闭，不乱播。试明确曲名，而不是把媒体 URL 当搜索词。 |
| 队列没变或超时 | 看目标队列和 player 可用性。写命令超时代表结果未知，不代表一定没执行；先查看 MA，不连续重复点歌/重试。同步队列/分组可能被保护拒绝。 |
| 队列/进度变化却无声 | 回到第 0 步，在 MA 手动播放同曲同设备。检查播放器输出、MiAir、音量、音源权限和音箱到音频地址网络；桥接不代理音频，也没有通用音量/多房间修复功能。 |
| “上一首”不动 | strict previous 只跳紧邻上一队列项目；首项无上一首、队列发生变化会中止，不用原生 previous/seek(0) 冒充。 |
| “继续”不动 | 队列已结束/没有可恢复项目会拒绝，不保证重新搜索或恢复旧飞牛队列。 |
| 小爱先播试听，MA 没接管 | 先确认新消息被收到、候选可用和 MA 队列结果。当前 stop→idle→play 特例仅针对代码中的特定 player ID，不是所有设备通用接管。不要宣称换 ID 就兼容，不在教程中修改核心逻辑。 |
| 历史口令重播/启动意外播放 | 立即 stop，离线 disable。保存私密日志自查是否运行其他旧实例、重复桥接、错误时钟/存储版本；不要公开对话。当前代码设计不重放首轮历史，异常必须调查，不能作为正常现象忽略。 |
| 原项目 UI/旧接口返回 409，WebSocket 被断开 | 独立主机的预期隔离：旧 `/config`、设备 UI、媒体流、AI 聊天、旧 player WS 不开放；使用本文的离线维护脚本，不接旧前端解决。 |

当前仍有明确边界：辅助页不是完整小米账号风控客户端；无通用设备管理 HTTP API，需停机脚本；MA 不同版本 `players/all` 或用户菜单若不兼容，需要先按该 MA 版本官方资料核实，不能虚构新路由。教程不能弥补未接通的 MiAir/播放器链路。

## 11. 备份、回滚与卸载

备份必须在主服务停止后，将整个 `/srv/fnmusic-miot-ma` 保存到你管理的**加密备份介质**，同时记录第 2 步 commit、镜像 ID、MA 版本与 Node/npm 版本。卷含登录和令牌，禁止 Git/公开网盘明文备份。脚本产生的 `.backup-*` 同样敏感，权限 600 不等于加密。

回滚：停止并移除本桥接容器，备份当前独立目录，再从自己的可信备份恢复**整套匹配的 env/admin/data**、UID 1000 权限和此前镜像，先离线 disable，使用第 4 步同样的 bind 路径重建，再重新做只读/单设备验证。不要把“只 `git checkout` 旧源码”当作已回滚镜像；不要覆盖旧飞牛服务，不重装 MiAir、不重启音箱。泄漏/过期凭据应撤销重建，不从备份复活。

卸载（不自动删资料）：

```bash
docker stop fnmusic-miot-ma
docker rm fnmusic-miot-ma
# 确认不用这一本地镜像后才执行：
docker image rm fnmusic-miot-ma:local
```

关闭仍运行的辅助页和 SSH 转发，在 MA 撤销本项目专用 JWT，在管理电脑撤销临时证书信任。私密数据先加密备份、确认不再需要后再自行删除；本教程不提供一条误删全部数据的快捷命令。

## 验证与授权说明

本文依据实际 `host/ma.mjs`、`host/ma-admin.mjs`、storage/config/account/auth 和 MA transport 实现编写；新增工具仅位于 `docs/helpers`，不改核心运行代码。脚本有停机确认/结构校验，但不是容器锁，操作者须确保服务真正停止。发布副本的离线检查与模拟测试见 [AUDIT.md](AUDIT.md)，**不等同于全新 Docker/小米扫码/真机播放端到端实测**。

来源、MIT 与上游 Apache-2.0 等授权见 [NOTICE.md](../NOTICE.md)、[LICENSE](../LICENSE)、[LICENSE.upstream](../LICENSE.upstream)。字典的 6 个上游资源及 SHA-256 见 provenance 文件，不是账号运行数据。不要误称整个衍生项目“仅 MIT”。


## 通用部署预检与接管模式

克隆后、任何安装/初始化/容器操作之前，在目标宿主机运行：

```sh
sh scripts/preflight.sh
```

预检检查 Linux、Docker Linux daemon、Node.js 22/npm/git/openssl、默认容器名、目录和 8776/19778 端口冲突。不读环境/令牌文件、不调用 MA/HA、不安装或控制服务。目录存在需人工确认，不可清空；端口检测仅代表当时可绑定。非零返回必须先解决；零返回也不代表认证、音箱出声或部署完成。

### MA_TAKEOVER_MODE

| 值 | 行为 |
| --- | --- |
| `none`（默认） | play 直接请求 MA replace，不额外 stop，兼容普通 MA 播放器 |
| `stop_idle_play`（显式启用） | 先验证 target 是独立队列/单独播放器，再 stop，确认 idle 且队列未变化后 replace |

MiAir 如需先释放旧连接再接管，可选 `stop_idle_play`，**仅将 mapping 指向要控制的单独设备**；不做自动 MiAir 检测、不依据私人 player ID 判断。同步播放器、多成员分组、共享队列仍拒绝；stop 超时结果未知，不自动重试或补偿；未 idle/队列变化/请求过期则中止播放，不 clear。

helper 初始化和 Docker 默认均为 `none`。需要启用时，在主服务已停止且已确认单台 mapping 的情况下，由用户在本机编辑 `/srv/fnmusic-miot-ma/ma.env`，将唯一的 `MA_TAKEOVER_MODE=none` 改为 `MA_TAKEOVER_MODE=stop_idle_play`，不要输出整个环境文件；随后按第 4 步 rm + run 重建桥接容器，不能只 restart。不要改 MA/MiAir 配置，不重启音箱，不对组设备试播。回退同样停服务、改回 `none`、重建并重新核对。未知模式启动即拒绝。

回归测试入口：`node --test docs/helpers/setup.test.mjs scripts/preflight.test.mjs`；核心测试在 `miot-service` 执行 `npm test`。这些测试使用合成状态/隔离本机服务，不构成 fresh Docker 或真实认证/播放证明。支持范围见 [首页支持矩阵](../README.md#接管策略与支持矩阵)。

## HA 应用 0.1.1 的可选密码登录

本页独立 Docker/临时 HTTPS 辅助工具的人工扫码步骤保持不变；新增密码入口仅指 HA 应用的 Ingress Web UI，不意味着独立工具新增密码功能。HA 用户见[完整应用指南](HA_APP_STORE_COMPLETE_INSTALL.md)及[密码登录限制](HA_PASSWORD_LOGIN.md)：HTTPS 下支持一次性密码及图形验证码，不保存明文；短信/邮箱/风险验证明确未成功，改用原生扫码。任何方式登录成功都不自动开启监听或播放。
