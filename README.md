# fnmusic-miot Music Assistant 适配（非官方）

把小爱音箱的新对话请求转交给 Music Assistant（MA）搜索和播放。本项目不是 MA、小米、MiAir 或任何音源插件的官方项目，也不提供音乐资源、会员或版权绕过。

## 思路来源与特别鸣谢

特别感谢以下项目与作者：

- [le5inioo/fnmusic-miot](https://github.com/le5inioo/fnmusic-miot)：本项目主要思路来源。感谢其“小爱语音监听/分流”的架构，本项目在此基础上改接 MA 后端；并非复制其全部功能。
- [songloft-org/songloft-plugin-miot](https://github.com/songloft-org/songloft-plugin-miot)：底层 MIOT 能力上游；其 Apache-2.0 归属按 [NOTICE.md](NOTICE.md) 和 `LICENSE.upstream` 保留。
- [Music Assistant 官方安装文档](https://www.music-assistant.io/installation/)：MA 本体请按官方文档安装。
- [MiAir Next](https://github.com/mrdeer1997/miair-next)：仅作为 MiAir 相关参考；链接当前返回 404，无法据此核实其机型或 SSH 要求，因此不宣称全部小爱兼容，也不宣称必须越狱或 SSH。
- 国内扩展参考：[GitHub releases 3.5.0](https://github.com/andychao2024/music-assistant-providers/releases/tag/3.5.0)、[Gitee 仓库](https://gitee.com/andychao2020/music-assistant-providers)。它们是可选的第三方 MA 音源插件，不是 MA 本体、不是本项目必需，也不是官方合作；请按原项目兼容版本安装。插件和音源的可用性、完整性、合法性由使用者自行确认。

## 前期准备（先看这部分）

1. **安装并验证 MA**：按 [MA 官方安装文档](https://www.music-assistant.io/installation/) 部署。先在 MA 界面确认目标播放器能播放，再接本项目。
2. **播放器/音源**：使用 MA 已配置的播放器与音源。国内音源插件仅在你确有需要时按其 3.5.0/原项目兼容说明安装；不要把插件当作 MA 安装步骤或本项目依赖，也不要把第三方宣传语当作兼容性保证。
3. **MiAir（仅特定场景需要）**：只有在目标小爱设备没有可用的 MA 原生输出/播放器接入时，才考虑按 [MiAir Next 项目](https://github.com/mrdeer1997/miair-next) 文档准备 MiAir。MiAir 的支持机型、硬件要求、是否需要 SSH 只能以该项目当前文档为准；本项目不声称所有“小爱”都支持，不要求越狱。小爱音箱 SSH 不是本项目必需，前期 SSH 仅用于排障。
4. **宿主机**：Linux Docker 示例需要 Node.js 22、npm、Git、Docker，以及能访问 MA WebSocket 和小米服务的网络。这里的宿主机要求与 MiAir 支持机型是两回事：不要用其中一方的要求替代另一方。
5. **认证**：从 **MA 自己的用户菜单**创建专用长期用户 JWT。它是 MA 普通用户令牌，不是 Home Assistant system token、HA 长期令牌或集成内部令牌。另准备可扫码登录目标音箱的小米账号。
6. **安全与网络**：服务只放在可信私网/本机，令牌和环境文件权限设为 600，不公网暴露。v1 只支持一台显式 mapping：`MA_ACCOUNT_ID`、`MA_DEVICE_ID`、`MA_PLAYER_ID` 三者分别来自本项目小米账号、设备和 MA 播放器，不能凭名称猜测。

## 本项目部署步骤

详细、可复制的目录、环境变量、Docker、扫码、mapping、启用监听、诊断、回滚与安全说明见 **[docs/DEPLOYMENT.md](docs/DEPLOYMENT.md)**。请先读完整文档；不要把下面的示例占位符直接用于生产。

```sh
cd miot-service
npm ci --ignore-scripts --no-audit --no-fund
npm run check
npm run build
npm test
```

核心入口是 `miot-service/host/ma.mjs`，运行时设置 `MUSIC_BACKEND=ma`。首次启动保持监听和语音控制关闭，完成 MA 认证、单台 mapping 和只读状态检查后再启用。不要改旧飞牛/MIOT 数据卷；本教程不要求、不执行任何部署代码或现网设备变更。

## 可以尝试的语音

在监听已启用且 mapping 正确后，可说：

- “播放一首周杰伦的歌”
- “来首 [歌名]”
- “上一首 / 下一首 / 暂停 / 继续 / 停止”

搜索和播放由 MA 及其已配置音源决定。首次验证建议从明确歌名开始。

## 限制与安全边界

- 本项目只保证当前实现的单设备路径，不保证不同小爱型号、MiAir 机型、MA 版本、播放器、插件或音源都兼容；先按各自官方/原项目文档验证。
- 小爱可能先播原生试听或提示会员；本项目不能保证零延迟、消除原生提示或绕过会员/地区/版权限制。
- 不支持 AI 聊天、音量/定时、多房间自动编排等旧入口；网络、供应商和 MA API 变化可能影响结果。
- 不公开二维码、cookie、JWT、设备 ID、原始对话、日志或 `storage.json`。若凭据进入 Git 或日志，应立即吊销并更换；仅删除 README 不会清理 Git 历史。
- 源码、上游归属和许可证见 [NOTICE.md](NOTICE.md)、`LICENSE` 与 `LICENSE.upstream`。本项目为非官方适配，不能冒称与上述项目有官方合作。
