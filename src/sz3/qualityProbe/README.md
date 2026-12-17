# 街景验收接口 `window.__cityQA.p0`

`src/sz3/cityQa.js` 注册 `window.__cityQA = api` 后调用本目录 `index.js` 的 `installP0(api)`，卸载时先调用返回的 `detachP0()`。无需再安装。

复测时在本机开发版（`localhost` 或 `127.0.0.1`）用 `?map=sz&qa=1&profile=qa` 打开街景。接口会核对实际存档键与隔离档名。待街景就绪后，用 `const api = window.__cityQA` 获取下列接口。另开仅带 `?perf=1` 的页面，确认无法布景。游戏会正常保存隔离档的时钟、位置和处罚。

- `api.p0.read()` 同步读取快照。除验收协议字段，还包含 touch、guide、screen、effects 和车辆速度、踏板、挡位、火星数。缺少采样时省略对应证据。
- `await api.p0.damage(50 | 30 | 0)` 使用产品车损曲线与真实冷却。仅限当前驾驶车辆，可重复同值，越过目标后拒绝回升。该步骤不证明发生过碰撞。
- `await api.p0.placePedestrian()` 复用 `eastbound` 选点与上车流程。时钟更新且车辆停稳后，`fixtures.js` 调用 `avatar/crowdMotion.js` 的 `placeQAPedestrian`，传入 `holdMs: 4000` 让行人在车前停留 4 秒。确认行人已进入人群后，游戏时间设为第 1 日 10:00。先读快照，再及时踩油门，复查接触记录和处罚历史。布景本身不会踩油门。

## 采样位置

渲染和事件模块只导入 `qualityProbe/samples.js` 的具名导出 `p0Sample`。
在开发条件内使用可选链，如 `if (import.meta.env?.DEV) p0Sample?.contact()`。
不向 window 另挂采样方法。使用实时绑定，不能提前缓存空值。

| 调用 | 时机与实测含义 |
| --- | --- |
| `spawn(px,pz,walkers,active)` | People 首批行人就位后，坐标单位 u。仅保留首次有效采样，与出生帧对齐需要在首帧前安装 |
| `camera(v,mode)` | 驾驶相机选定近远模式后传入该车和模式 ID |
| `trialIcon(drawn)` | 小地图每次绘制是否实际画出叫来的车 |
| `map({chunks,segments,labels,hatched})` | 全城图最近一次绘制的统计，包含零值，不使用小地图结果 |
| `beginSmoke(vehicles)` | 每次 fillPuffs 开始，包含无烟和修复完成的帧 |
| `smoke(v,data.params,start,index)` | 该车点写完后，按点下标传半开区间。opacity 与当前片元着色器的基准系数同步，未计混合、距离和淡出 |
| `impact({shakeMs,kind,strength,stopMs})` | 实际生成撞击脉冲后传入时长和强度。脉冲本身不能确认闪屏 |
| `flash()` | 仅在 contact.js 实际执行 artFx.hit 后同步调用。若本次没有脉冲，省略抖动时长。该信号只能证明调用，最终像素需看画面 |
| `contact()` | 真实 hitPedestrians 返回非空命中时调用。接触时间与处罚历史分开采集 |

## 局部单测

在项目根目录运行 `node --v8-pool-size=1 --test --test-concurrency=1 src/sz3/qualityProbe/probe.test.mjs`。
覆盖隔离条件、车损、采样时序、实际点缓冲区、动作、快照及模拟车辆前移后的真实行人碰撞检测。
浏览器触控、画面、刷新后的存档和完整处罚流程需要另行实测。
