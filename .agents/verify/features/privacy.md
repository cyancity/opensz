# 反馈与对话授权

## Sub-features

自动截图预览、移除、对话设置的默认权限与请求范围。入口见 [src/feedback/Feedback.jsx](../../../src/feedback/Feedback.jsx)。

## How to get to it (user POV)

在街面菜单点上报问题，查看预览并移除，关闭帮助。开启 NPC 试验入口时，再打开遇见街坊的对话设置并退出。

## Driving it with Playwright

从项目根目录构建后运行 `npm run verify -- privacy portrait`，再替换为 `landscape`、`tablet`、`desktop`。见 [privacy()](../journey.mjs)。

点击 `[data-tool="flag"]`，核对 `.sfb-form img` 有 JPEG 像素且非空，公开静态版本没有提交入口，附带位置默认关闭。点移除截图，再打开 `[data-tool="chat"]`，在 `.npc-provider[open]` 中确认未预选分享。核查无上传或外部请求。

查看 `inbox/verification/privacy-portrait-*/state.json` 的步骤和对应截图。完成时 `outcome` 为 `passed`，且没有 console、资源或网络错误。回归前保留失败现场。

## Gotchas

仅在隔离环境中验证。禁用真实密钥、真实存档、私人照片和提交动作。启动器使用 `npc=1`，静态版本不发出反馈、公告或社区对话请求。这里不验证第三方 API 和远端入库。
