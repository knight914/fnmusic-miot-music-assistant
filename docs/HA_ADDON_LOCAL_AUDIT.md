# HA Addon 本地审计（2026-12-02，继续开发后）

基线 main c5786b155fe360ba9887cab3dd66ef535059504b；本地分支 feat/ha-addon-20261202。未 commit/push、未创建 release/镜像发布、未部署或访问现网 HA/MA/MiAir/音箱；未读取真实凭据、未真实扫码、未播放。

## 已完成

- MA 普通用户身份：实读官方 auth.py、websocket_client.py、models/auth.py，auth/me 实际存在，但 auth 成功结果已经包含服务端验证的 User，因此直接核验该身份；authenticated=true、非空 user_id、enabled=true、role=user/admin 才可查询 players/all。service/guest/未知/缺失身份拒绝，不使用未验证 JWT claims 授权。旧服务若不返回身份则失败关闭。协议 URL/内容哈希与适用范围见 docs/ha-protocol/README.md。
- Ingress：来源始终依据 socket，仅 172.30.32.2；不使用 forwarded header 认证。HTTP 场景不再强制 Secure，HTTPS 前端依据 location.protocol 申请 Secure；HttpOnly/SameSite=Strict/host-only/前缀 Path 和一次性 CSRF 保留。实际 WebKit 同源 iframe HTTP 夹具中普通 cookie POST=200、Secure cookie POST=401、HttpOnly 不可见，证实原问题及修正。CSP 保持 frame-ancestors 'self'，实际同源 iframe/相对 app.js 成功，不猜测放宽。真实 HAOS/HTTPS 仍未验证。
- QR：180 秒本地截止、account 精确匹配、waiting/scanned/success/expired/error 状态白名单、禁止 scanned 回退、终态不可再次 poll；配置变更/进程退出失效。只返回受控状态字段，不回传 tokenInfo；链接必须 HTTPS。UI 终态/失败清除 QR，状态提示不再被“操作完成”覆盖。
- 退出：显式退出全部账号，停止 worker、清内存 MA token/mapping、删除独立 bridge 状态和小米密钥、原子写空 setup，不自动启动。写失败明确失败，进程仍停止；若文件系统拒绝写入，不声称落盘旧 token 已删除。
- worker：异常退出 status 不误报、启动 error/exit/timeout 失败关闭并回收、超时后迟到 ready 不复活；不继承无关宿主凭据，日志丢弃。
- 配置：0600/0700、写入清理临时文件、先停止再修改、失败不自动恢复监听/重试；写失败不覆盖原始错误。
- 旧历史：新增 Addon controller + 真实 ConversationMonitor 生命周期测试，启用/重启首批不交付、旧/等于启动时间记录不执行、只交付严格更新记录；不发实际播放命令。原 MA 监控时间戳屏障保持。
- 打包：stage 白名单源与 6 个可信资源 SHA256；新增精确暂存对照、COPY 边界/符号链接/状态密钥候选文件审查及隔离引擎门槛；保留许可证。详见 HA_ADDON_BUILD_VALIDATION.md。

## 可复现检查

```sh
cd miot-service
npm run build
node --test tests/ha*.test.mjs
node --test --test-concurrency=1 tests/ma*.test.mjs
cd ..
node scripts/stage-ha-addon.mjs
node scripts/verify-ha-addon.mjs --context-build
node --test scripts/verify-ha-addon.test.mjs
git diff --check
sha256sum -c MANIFEST.sha256
```

实际结果：HA 29/29、原 MA 串行 66/66、打包边界 6/6，共 101/101。一次最终并发 npm test 曾为 65/66：ma-host 子进程退出断言得到 null 而非 0（超时）；关闭本轮浏览器夹具后独立复测 ma-host 1/1、串行完整原 MA 66/66，未修改或放宽其断言。此前并发 npm test 亦实际通过过 66/66；不隐瞒本次资源/时序敏感失败。主源码 bundle 与复制到 /tmp 的独立 context npm ci/build/全部 host 语法检查成功；体积约 1.5 MB 的提示不是失败。MANIFEST 按当前所有未忽略 tracked+untracked 源文件重建，自身排除。

## 未完成且不得宣称成功

没有真实 Docker 双架构镜像构建，没有 HAOS/Supervisor 端到端验收，没有真实 MA 版本联机/扫码/账号设备验收。当前公开源码协议可查并有合成隔离测试，不等于生产服务已兼容。小米验证码/二次验证不扩展，失败停止，不绕过。

本机无非生产容器引擎；未借用 HA 生产 Docker。待存在明确可用的非生产引擎后可按构建脚本生成本地双架构标签；当前不请求不存在 VM 的授权。HAOS 后续最小验收仅在具体独立测试实例执行：无生产凭据、模拟 MA、manual 启动、独立 /data，核验实际 HTTP/HTTPS Ingress/iframe/重启/失效/迁移后清理。影响限测试实例资源，不动现有 MA/MiAir。生产安装、远端写仓库、镜像发布、真实账号与设备人工验收分别仍须明确授权。
