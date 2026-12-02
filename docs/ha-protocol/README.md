# 公开协议核对与本地浏览器实证

仅下载公开源码/文档；未连接用户 HA、MA 或账号。获取于本轮开发（设备工作日期 2026-12-02）。raw main/dev 为当时内容而非固定 release；GitHub commits API 返回 403，未虚构提交号。下列 SHA256 是已实际下载内容哈希；完整研究副本存于 /var/minis/shared/fnmusic-ma/ha-protocol-evidence，不作为产品运行依赖或复制进镜像。

## Music Assistant

- https://raw.githubusercontent.com/music-assistant/server/main/music_assistant/controllers/webserver/auth.py
  - SHA256 `09820cf4ff3342103525110d39447c3fcf7dd9f6e86a2e467b6c92b1dd65f858`
  - 实际存在 `@api_command("auth/me")`，返回 `get_current_user()` 的 `User`；不需要猜测不存在的接口。
- https://raw.githubusercontent.com/music-assistant/server/main/music_assistant/controllers/webserver/websocket_client.py
  - SHA256 `cee443eb2c2fb9a0b2705bf960b85cb0125e88630dd1305ffc6b42425225ffdc`
  - `_handle_auth_command` 调用 `authenticate_with_token(token)`，成功响应真实结构为 `{"authenticated": True, "user": user.to_dict()}`。
- https://raw.githubusercontent.com/music-assistant/models/main/music_assistant_models/auth.py
  - SHA256 `9ebceebb2cf146883b1296c582c501bd807e041473305a06e296e4b57daf3dac`
  - `User` 包含 `user_id`, `role`, `enabled`；内置角色含 admin/user/guest/service。

实现直接核验官方 auth 已返回的服务端 User，避免冗余 auth/me 查询：authenticated 必须 true、非空 user_id、enabled 必须 true，role 只接受 user/admin。service/guest/未知角色/缺失身份均拒绝且不发送 players/all。JWT claims 仅作提前拒绝，绝不授予权限。无身份字段的旧版本失败关闭，不降级到 claims 或仅 auth 成功。此为公开当前协议兼容性证据，并非对用户现有 MA 版本的连线验证。

## Home Assistant Ingress / CSP

- https://contributors.home-assistant.io/apps/guides/ingress/
  - 官方要求仅允许来源 172.30.32.2、使用相对 URL，X-Ingress-Path 为每安装变化的前缀。该文档没有要求 CSP `frame-ancestors *`；不应以猜测放宽。
- https://raw.githubusercontent.com/home-assistant/supervisor/main/supervisor/api/ingress.py
  - SHA256 `dee6f7325084519ade1b408111f23376ad24ed344b53870afbde106c9388c822`
  - `_init_header` 复制请求头并添加 forwarded-for；不能把任意 forwarded-proto 当独立认证或可靠的外部 TLS 证明。
- https://raw.githubusercontent.com/home-assistant/frontend/dev/src/panels/iframe/ha-panel-iframe.ts
- https://raw.githubusercontent.com/home-assistant/frontend/dev/src/util/iframe.ts
  - 通用 HA iframe sandbox 包含 allow-same-origin / allow-scripts。此仅作为通用 iframe 旁证，不冒充已验证的 hassio 专用组件。

实际 WebKit 实证：运行 `node scripts/ha-browser-fixture.mjs`（仅本地合成 controller），浏览器打开 `http://127.0.0.1:18764/`，同源 iframe 路径 `/api/hassio_ingress/synthetic/`。

1. `frame-ancestors 'self'` 下 iframe 文档成功加载、相对 app.js 执行、标题为“小米音箱 · Music Assistant”。
2. HTTP `api/session?secure=0` 后浏览器自动附带 HttpOnly cookie，一次性 CSRF POST 返回 200；document.cookie 无 ha_setup。
3. 同一 HTTP 环境要求 `secure=1` 后 POST 返回 401，实证无条件 Secure cookie 会使 HTTP 设置流程不可用。
4. 前端据真实 `location.protocol` 申请 secure=1（HTTPS）或 secure=0（HTTP）；服务端不读取 forwarded scheme 授权。Cookie 始终 HttpOnly、SameSite=Strict、host-only、路径限 Ingress 前缀；原 socket 来源限制和一次性 CSRF 保持。

HTTP 本身不提供传输保密性；不声称省略 Secure 可使 HTTP 等同 HTTPS。HTTPS 响应 Secure 标志有 Node 回归，真实 HAOS HTTPS/反代/多级 iframe 仍须另行验收。保留 CSP 'self'；没有为未知跨源嵌套放宽到 *。
