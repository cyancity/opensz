# 从玩家描述找到现场

| 玩家描述 | 入口和复现步骤 | 控件 | 代码 |
| --- | --- | --- | --- |
| 委托不见了、进度回退 | [接取首个委托](features/tasks.md) | `[data-tool=jobs] · .life-route` | [src/sz3/life/LifeHud.jsx](../../src/sz3/life/LifeHud.jsx) |
| 我在哪、地图太远、标记没了 | [定位、临时改道和恢复](features/map.md) | `[data-tool=map] · .atlas-pin` | [src/sz3/CityMap.jsx](../../src/sz3/CityMap.jsx) |
| 上不去车、下车卡住、车况异常 | [叫车、试驾与下车](features/drive.md) | `[data-tool=car] · .sz-drive-hint` | [src/sz3/SzDrive.jsx](../../src/sz3/SzDrive.jsx) |
| 工坊装不上、重开后权限不对 | [工坊导入、试玩和卸载](features/mod.md) | `[data-tool=mod] · .mod-lab` | [src/mods/Workshop.jsx](../../src/mods/Workshop.jsx) |
| 自动发出、截图未移除、密钥设置 | [反馈与对话授权](features/privacy.md) | `[data-tool=flag] · .npc-provider` | [src/feedback/Feedback.jsx](../../src/feedback/Feedback.jsx) |
| 天台进不去、展车切换、返回后丢档 | [公共天台、导览与车型展览](features/roof.md) | `[data-tool=garage] · .rg-exit` | [src/cars/Showroom.jsx](../../src/cars/Showroom.jsx) |
| 门店买不了、付款扣错、拿饮料或拍照异常 | [门店购物、手持动作与手机](features/shops.md) | `.hand-shop · .hand-actions · [data-tool=phone]` | [src/sz3/hand/PocketHud.jsx](../../src/sz3/hand/PocketHud.jsx) |

键鼠端可在街面用 Tab 查看操作说明，地图可用中键标记，F 上下车。触屏用游戏菜单、右侧按钮和地图点击。若报告写明入口，要复测该入口，包括与自动化路径不同的快捷键。

进场一直黑屏先跑 doctor，核对 [加载页](../../src/EntryLoading.jsx)、浏览器错误和请求。楼层、路名和建筑轮廓需真实参考照片与坐标复核。碰撞、帧时和发热问题要附路段、方向、速度、机型和浏览器，补行车测试或真机录像。页面正常打开不能作为上述问题已修复的依据。

项目改动可用 [map.yaml](map.yaml) 定位功能卡。多个模块会合并所需场景，遇到未映射路径会运行六项串联的 `all` 和独立的 `shops`。详见[执行步骤](SKILL.md)。
