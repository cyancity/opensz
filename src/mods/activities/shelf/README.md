# 工坊漫游卡

沿用工坊原入口。选择「漫游卡」后可导出内置福田示例，修改 JSON 中的 `id`，在本机文件选择器中导入并核对站点。确认安装只保存作品。试玩入口为「手机 → 城市漫游 → 创意路线」。

## 工坊与手机

`src/sz3/StreetExtensions.jsx` 传入 `<Workshop onOpenWalk={id => openWalk('walk', id)} />`。点「去创意路线」时，工坊先关闭，再同步调用可选回调 `onOpenWalk(id)`。宿主打开手机的「创意路线」，没有未完成的路线时会选中该作品。选卡不授予试玩权限，也不会自动开始。

省略 `onOpenWalk` 时只显示路径提示。旧模组预览期间「去创意路线」按钮禁用，其他入口的互斥由宿主处理。若已有另一条路线的进度，先完成或放弃该路线才能另开一条。只有点「开始漫游」或「继续漫游」才授权本次读取游戏位置、动作、快门结果和同伴姿态。

## 运行期读取

```js
import {shelf} from './src/mods/activities/shelf/shelf.js'

const works = shelf.list()
const work = shelf.get(works[0].id)
const unsubscribe = shelf.subscribe(() => refresh(shelf.list()))
// 宿主销毁时调用 unsubscribe()
```

- `list()` 同步返回冻结数组，第一项为内置 `futian.json`，后续为当前角色的安装项。每项都是通过 API 2 校验的冻结作品，可以直接交给 `startActivity(work, {mission, epoch, consent})`。每次开局重新确认并分配 epoch。
- `get(id)` 精确匹配字符串编号，未命中返回 `undefined`。`subscribe(fn)` 在本页成功写入后同步通知，也监听当前角色的跨页存储变更及清空事件。回调无参数，应重读作品。卸载或作品快照不一致时，运行期需停止对应会话、释放占用并处理失效进度。
- 安装和卸载由工坊确认后分别调用 `shelf.install(work, {consent:true})` 与 `shelf.remove(work, {consent:true})`。卸载需要当前列表中的原对象。内置卡不可卸载，同编号不会覆盖。更换作品需先卸载原卡。

## 数据边界

- 只接受本机选择的单个 .json 文件，声明大小与实读字节数一致，最多 128 KiB，严格按 UTF-8 解码。文件经 `parseActivity` 解析，写入及恢复再经 `normalizeActivity` 校验。只展示纯文本。相对坐标 x、z 各限 ±500 米。地图投影、落脚点、动态阻挡、模板可用性与现场输入由运行期检查。
- 存储使用 `scopedKey('opensz-walk-shelf-v2')`，随游戏分档页面加载。每个角色最多安装 24 张，整个 JSON 最多 512 KiB。只保存版本与作品数组，不保存文件句柄、运行态、授权或游玩历史。完全损坏或存储不可用时仍提供福田示例。存在无效记录或重复编号时只展示可确认的合格项，暂停写入并保留原数据。
- 本地分档不提供身份认证。浏览器多页同时写入没有跨页事务保证。自由文案仍需创作者自行检查隐私。

## 串行单测

在项目根目录运行以下命令。

```sh
node --v8-pool-size=1 --test --test-concurrency=1 src/mods/activities/shelf/shelf.test.mjs src/mods/activities/schema.test.mjs src/mods/activities/progress.test.mjs
```

在 375×812 和 844×390 分别检查文件选择与取消、同一文件重选、切换页签后才完成的文件读取和卸载确认。无进行中的路线时点「去创意路线」，确认手机选中了对应卡片，尚未开始试玩。切换角色后应仅显示该角色的卡片与内置示例。
