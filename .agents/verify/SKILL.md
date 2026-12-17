---
name: verify-shenzhen
description: 通过 Playwright 在独立的生产预览中复现 OpenSZ 福田街景、手机、天台和工坊问题，检查功能改动、故障反馈和 PR，保留前后画面。
---
# Verify OpenSZ

## Launch
从仓库根目录使用 Node 24。运行 `npm ci --ignore-scripts`、`npx playwright install chromium` 和 `npm run build`。已有 Google Chrome 时可以设置环境变量 `CITY_CHANNEL=chrome` 跳过浏览器下载。
[启动器](launch.mjs) 仅监听本机临时端口，每轮创建全新浏览器和 qa-cloud 存档，禁用外部网络、写请求与 WebSocket。无需登录或修改真实存档。

## Doctor
运行 `npm run verify -- doctor desktop`。确认加载页消失、WebGL 2 可用，街景截图中心有内容，控制台和本地资源无错。失败先修环境和构建。运行时使用当前 dist，每次改代码须重建。

## Drive
从[功能地图](feature-map.md)定位，或用 `npm run verify:changed -- HEAD` 检查工作区已跟踪的改动。按[功能卡](features/README.md)补查报告中具体入口。
单项示例为 `npm run verify -- map portrait`。全回归分别运行 `npm run verify -- all desktop`（常规六项）和 `npm run verify -- shops desktop`（购物、手持和手机）。后者也可用 `npm run test:shops -- desktop` 单跑。再依次改为 `portrait`、`landscape`、`tablet`。触控模拟不能证明真机帧率或手感。
另跑 `npm run test:all`、`npm run review` 和 `npm run audit:release`。地图和驾驶改动补 `npm run test:bot`。公共服务端独立测试，不向真实用户发送数据。

## Evidence
在输出的 `inbox/verification/<功能>-<视口>-*/` 核对 state.json 与各步 JPG。报告构建版本、操作、预期、实际、首个失败步骤与证据。通过需 outcome=passed、step=complete、faults 为空。退出码 1 为交互失败，2 为环境异常。
用眼检查遮挡、越界、交接和提示。未覆盖的反馈保留原问题，等待人工复测。最小复现先写回功能卡、[映射](map.yaml)与驱动。

## Cleanup
[验证器](run.mjs) 在 finally 中关闭上下文、Chrome 和预览。检查 timeline 最后为 cleanup、目录内保留证据。不要终止其他进程、清理玩家存档或把敏感截图提交到仓库。
