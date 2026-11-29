# 第三方来源与修改说明

- fnmusic-miot：https://github.com/le5inioo/fnmusic-miot ，导出基线 ab4bdd9ad097e022ef130103c991495fdcfb0bb1。原 MIT License / Copyright (c) 2026 le5inioo 保留于 LICENSE。
- songloft-plugin-miot：https://github.com/songloft-org/songloft-plugin-miot ，资源固定版本 82e6ee863d2f70833ad90d6d2113749fc2fca74d。该版本 LICENSE 经官方 GitHub Contents API 获取，**Apache License 2.0** 原文保留于 LICENSE.upstream。核心 MIOT、认证、监听及相关源码来自该上游/下游衍生树；不声称这些源码全部只受 MIT 管理。已检查该版本完整 Git 树，无根 NOTICE 文件。
- ws：MIT 文本保留于 LICENSE.ws；其余 npm 依赖按锁文件安装，分发二进制/镜像时仍须携带对应依赖许可证。
- 本衍生版新增 MA 独立运行入口、WebSocket 传输、单台映射、队列控制、保守候选选择、认证辅助页和回归测试；修改 main.ts、conversation/monitor.ts、voicecmd/ai_analyzer.ts、voicecmd/dispatcher.ts、build.mjs 以支持 MA 隔离与历史基线。
- 发布导出额外修改：认证页 MA 地址改从 MA_WS_URL 读取；替换真实候选响应为合成夹具；移除旧前端、飞牛适配器和未使用宿主入口；包脚本专用于 MA；修正源码字典 ignore 边界；新增部署/安全/回滚文档。相关改动均只在导出副本进行。
- src/data 字典/日历数据来自上述固定上游版本，逐项 SHA-256 记录于 miot-service/upstream-data-provenance.json。原源码中的第三方来源及署名注释保留。

这是一份修改来源声明，不是上游背书，也不替代各许可证条款。不得删除原作者版权、将 Apache 授权源码重新声称为仅 MIT，或将音乐源内容、用户媒体和私有凭据作为源码发布。
