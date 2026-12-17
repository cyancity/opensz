# 接取首个委托

## Sub-features

福田站迎宾、任务折叠、恢复任务、目的地与步骤。入口见 [src/sz3/life/LifeHud.jsx](../../../src/sz3/life/LifeHud.jsx)。

## How to get to it (user POV)

游戏菜单 → 城市委托 → 福田站迎宾 → 接受委托。展开任务，记下步骤与目标，再折叠并重开。

## Driving it with Playwright

从项目根目录构建后运行 `npm run verify -- tasks portrait`，再替换为 `landscape`、`tablet`、`desktop`。见 [tasks()](../journey.mjs)。

从按钮「游戏菜单」或可见的 `[data-tool="jobs"]` 进入。在 `.life-job` 内按标题定位福田站迎宾，核对「接受委托」可点。桌面用 Escape 退出，手机走触屏流程。复读 `.life-route` 中的标题、地点和 `1 / 总数`，前后一致。

查看 `inbox/verification/tasks-portrait-*/state.json` 的步骤和对应截图。完成时 `outcome` 为 `passed`，且没有 console、资源或网络错误。回归前保留失败现场。

## Gotchas

全新存档可能已有新手委托。先检查 `.life-track`，不要重复接单。只检查任务栏可见不足以证明进度没变。
