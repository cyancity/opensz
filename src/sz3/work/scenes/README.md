# 任务场景模块约定

每个任务场景是 `src/sz3/work/scenes/<名字>/index.jsx`，在 `src/sz3/work/registry.js` 的 `sceneLoaders` 里加一行：

```js
'job:job_pingan':()=>import('./scenes/pingan/index.jsx'),
```

键：`job:<地点id>`、`step:<委托id>`（一个模块管这个委托的全部环节，用 `scene.index` 分支）、`delivery:pickup`、`delivery:dropoff`。

## 模块导出

```js
export const meta={title:'程序员加班',place:'平安金融中心 · 58F',intro:['两三句开场白'],done:'交接完成'}
export function Panel({scene,finish,reduced}){...}   // 必须：真正动手干活的交互
export function Intro({scene,reduced}){...}          // 可选：自定义开场过场（SVG/CSS 动画），不写就用默认标题卡
export function Outro({scene,result,reduced}){...}   // 可选：自定义收工画面
export function World({scene}){...}                  // 可选：Canvas 里的 3D 道具，按 scene.anchor=[x,z] 摆放（1u=5m）
```

- 外壳 `Shell.jsx` 负责节奏：开场（约 2.8 秒，可跳过）→ `Panel` → 你调用 `finish({bonus,title,note})` → 收工卡（约 1.9 秒）→ 自动结算。
- `finish` 的 `bonus`：打工是表现奖（元，上限工资一半），外卖送达是小费（上限 5 元），委托忽略。
- `scene` 字段：`kind`、`key`、`anchor`、`yaw`；打工有 `locId`；委托有 `id`、`index`、`step`（标题、简介、选项、`correct`）；外卖有 `order`（目的地名、报酬）。
- 场景打开期间 `panel==='work'`，玩家移动和 E 键都会停；右上角「先不做了」由外壳提供。
- **不要 import `../../store.js`**（会成环），结果只通过 `finish` 交回。可以用 three、@react-three/fiber、@react-three/drei 和项目里的纯工具函数。
- 美术只用原创 SVG / CSS / three 几何体，不用外部图片和字体；音效只能 WebAudio 合成。
- 每个模块自带一个 css 文件，类名加自己的前缀，别改 `work.css`。
- 减少动态效果（`reduced`）时去掉大幅动画，交互仍然完整。
