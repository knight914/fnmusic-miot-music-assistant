# 0.1.1

- 新增 HTTPS Ingress 账号密码及图形验证码登录，保留原生扫码；不保存明文密码。
- 短信/邮箱/风险验证明确提示未成功并建议扫码；默认监听关闭、CSRF 与 Ingress 边界不变。
- 屏蔽 worker 上游 console 诊断；详细限制见 docs/HA_PASSWORD_LOGIN.md。

# 0.1.0

- 实验性 amd64/aarch64 GHCR 镜像与 HA Ingress 加载项；原生架构 Actions 构建和空配置容器测试。
- 普通 MA 用户服务端身份核验、小米人工扫码、真实设备/player 单一映射。
- 初装及重启监听关闭；配置串行、私有文件权限、退出清理、历史屏障和 worker 失败关闭。
- 未完成 HAOS/Supervisor 或真实账号/出声端到端验收，不操作现网服务。
