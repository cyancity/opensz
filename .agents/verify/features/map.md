# 定位、临时改道和恢复

## Sub-features

大地图以玩家为中心、全城缩放、取消、标点、任务导航接续。入口见 [src/sz3/CityMap.jsx](../../../src/sz3/CityMap.jsx)。

## How to get to it (user POV)

先接委托。点小地图或游戏菜单里的大地图，点全城再回到我的位置。桌面右键打开菜单后取消，再用中键标记。触屏点地图后选「标记此处」。关闭再打开，恢复任务导航。

## Driving it with Playwright

从项目根目录构建后运行 `npm run verify -- map portrait`，再替换为 `landscape`、`tablet`、`desktop`。见 [map()](../journey.mjs)。

检查 `.city-atlas > canvas` 中心和比例尺。在宽度 63%、高度 46% 处操作，取消后没有 `.atlas-pin`。重开仍有标记和 `.life-pending`，点「恢复任务导航」后标题、地点、总步骤与原记录一致。

查看 `inbox/verification/map-portrait-*/state.json` 的步骤和对应截图。完成时 `outcome` 为 `passed`，且没有 console、资源或网络错误。回归前保留失败现场。

## Gotchas

依赖任务前置。地理事实要另用来源、街景和楼层资料核对。画布使用 CSS 坐标，不能把设备像素当点击坐标。
