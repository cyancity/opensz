# OpenSZ 验收功能卡

先完成[环境检查](../SKILL.md)，再选择报障或改动涉及的操作。默认运行 `npm run verify -- all desktop`，每次以独立存档开始。串联顺序如下。触屏回归用相同场景名，替换第二个参数。

| 功能卡 | 场景名 | 代码入口 |
| --- | --- | --- |
| [接取首个委托](tasks.md) | `tasks` | [src/sz3/life/LifeHud.jsx](../../../src/sz3/life/LifeHud.jsx) |
| [定位、临时改道和恢复](map.md) | `map` | [src/sz3/CityMap.jsx](../../../src/sz3/CityMap.jsx) |
| [叫车、试驾与下车](drive.md) | `drive` | [src/sz3/SzDrive.jsx](../../../src/sz3/SzDrive.jsx) |
| [工坊导入、试玩和卸载](mod.md) | `mod` | [src/mods/Workshop.jsx](../../../src/mods/Workshop.jsx) |
| [反馈与对话授权](privacy.md) | `privacy` | [src/feedback/Feedback.jsx](../../../src/feedback/Feedback.jsx) |
| [公共天台、导览与车型展览](roof.md) | `roof` | [src/cars/Showroom.jsx](../../../src/cars/Showroom.jsx) |

[门店购物、手持动作与手机](shops.md) 需要在三次到店时分别初始化余额和位置，独立运行 `npm run verify -- shops desktop`。上述六项串联的 `all` 不会改写门店测试档或重复跑门店。CI 已单独使用 `npm run test:shops` 运行同一套操作。

未覆盖的路径走[人工排查](../feature-map.md)，先复现再补自动化。功能增减时同步修改卡片、路径、驱动、Issue 表单和预设测试列表。
