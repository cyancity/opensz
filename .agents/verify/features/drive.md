# 叫车、试驾与下车

## Sub-features

从街道呼叫跑车，车况、速度、上车和下车状态切换。入口见 [src/sz3/SzDrive.jsx](../../../src/sz3/SzDrive.jsx)。

## How to get to it (user POV)

步行时选游戏菜单里的试驾跑车。桌面按 F，手机点上车。确认速度和车况，停车后用同一按键或触屏下车。

## Driving it with Playwright

从项目根目录构建后运行 `npm run verify -- drive portrait`，再替换为 `landscape`、`tablet`、`desktop`。见 [drive()](../journey.mjs)。

点 `[data-tool="car"]`。等待上车提示，桌面用 `page.keyboard.press("f")`，触屏用 `.sz-touch` 内上车、下车按钮。查看 `.sz-drive-hint` 的 km/h 与 status。检查下车后驾驶状态消失，任务保持。

查看 `inbox/verification/drive-portrait-*/state.json` 的步骤和对应截图。完成时 `outcome` 为 `passed`，且没有 console、资源或网络错误。回归前保留失败现场。

## Gotchas

长距离通过性需另跑 `npm run test:bot`，保留种子和卡住的路段。自动行驶不能替代手感验收。公共街区只允许汽车试驾。
