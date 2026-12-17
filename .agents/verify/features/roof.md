# 公共天台、导览与车型展览

## Sub-features

天台 MOD 编辑入口、公共空间、城市视角、切车、返回街景。入口见 [src/cars/Showroom.jsx](../../../src/cars/Showroom.jsx)。

## How to get to it (user POV)

下车并停止进行中的配送或值班，进入天台 MOD。依次打开观景天台、城市导览、望深南、车型展览，换到下一辆后返回福田。

## Driving it with Playwright

从项目根目录构建后运行 `npm run verify -- roof portrait`，再替换为 `landscape`、`tablet`、`desktop`。见 [roof()](../journey.mjs)。

从 `[data-tool="garage"]` 进入，检查「我的天台 MOD」选中，等待加载页消失。切观景天台后显示公共观景天台与启用本地 MOD。核对导览标题，切车后 `.rg-spec h1` 改变。用 `.rg-exit` 回到街道，检查同一存档。

查看 `inbox/verification/roof-portrait-*/state.json` 的步骤和对应截图。完成时 `outcome` 为 `passed`，且没有 console、资源或网络错误。回归前保留失败现场。

## Gotchas

此流程不打开本地文件。私有车包不能进入截图和公开 CI。正在驾驶或执行限时工作会阻止离场。完整任务保留检查需跑 all。
