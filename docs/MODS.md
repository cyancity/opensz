# OpenSZ 模组工坊与社区创作

[English](MODS.en.md) · [跟做三站漫游卡](workshop/README.md) · [贡献指南](../CONTRIBUTING.md) · [资源与许可](OPEN_ASSETS.md)

从福田街景打开「游戏菜单」。工坊无需账号。先按内容选入口，文件扩展名相同也可能用不同格式。

| 想做什么 | 入口 | 哪一步生效 |
| --- | --- | --- |
| 试车、摆装饰、走路线 | 模组工坊 → 导入 JSON（API 1） | 「允许并试玩」开启一次街景预览 |
| 设计带动作的步行路线 | 模组工坊 → 漫游卡 → 导入漫游卡（API 2） | 安装后在「创意路线」开始或继续 |
| 分享四格天台 | 天台 MOD → 朋友试摆 | 手工勾选并「应用布局」才改当前角色的天台 |
| 在展厅看自己的模型 | 天台 MOD → 车型展览 → 更多车辆操作 → 启用本地 MOD | 选取 GLB 后在本次展厅会话显示 |
| 分享城市脚本 | 脚本 → 脚本代码 | 「模拟约一天」看结果，「开始挂机」控制角色 |

## 离线自测自己的作品

在项目根目录使用 **Node 24 最新补丁版**。Windows、macOS 和 Linux 都可以直接运行下列命令。第一条只需源码和 Node，检查场景与漫游卡导入。第二条需要本机已有项目依赖，检查展车组合和样例路线。默认只用仓库样例和内存数据，无需 `inbox/`。

```sh
node --v8-pool-size=1 --test --test-concurrency=1 docs/workshop/offline.test.mjs
node --v8-pool-size=1 --test --test-concurrency=1 docs/workshop/exhibit.test.mjs
```

**换成自己的文件**。按需新建 `inbox/`，只放普通文件和目录，不用软链接或目录联接。下列两项可分别运行。

- 场景可复制 [garden.json](../src/mods/examples/garden.json) 到 `inbox/demo.json`，用 `1:demo.json`。漫游卡可改用 [west-beat.json](workshop/west-beat.json)，指定 `2:demo.json`。UTF-8 JSON 最大 128 KiB。
- 展车放在 `inbox/tide-demo/` 第一层，放 1–9 个自包含 GLB（每个 ≤24 MiB），可附 `pack.json`（≤16 KiB，连模型合计 ≤48 MiB）和 `roof.json`（另计 ≤32 KiB）。如需样例，先建好 `inbox/`，用 `node docs/workshop/showcar.mjs inbox/tide-demo` 写入全新子目录。

变量只填简单名称，限英文字母、数字、短横线和下划线，JSON 文件名另可含点。不要填路径。

**Windows PowerShell**

```powershell
$env:OPENSZ_WORK = '1:demo.json'
node --v8-pool-size=1 --test --test-concurrency=1 docs/workshop/offline.test.mjs
Remove-Item Env:OPENSZ_WORK

$env:OPENSZ_EXHIBIT = 'tide-demo'
node --v8-pool-size=1 --test --test-concurrency=1 docs/workshop/exhibit.test.mjs
Remove-Item Env:OPENSZ_EXHIBIT
```

**macOS / Linux（Bash、Zsh）**

```sh
OPENSZ_WORK=1:demo.json node --v8-pool-size=1 --test --test-concurrency=1 docs/workshop/offline.test.mjs
OPENSZ_EXHIBIT=tide-demo node --v8-pool-size=1 --test --test-concurrency=1 docs/workshop/exhibit.test.mjs
```

确认有对应变量名的测试通过、出现数量摘要且退出码为 0。已装依赖时，另跑 `node docs/workshop/check.mjs 2 inbox/demo.json` 检查自制漫游各站，场景用 `1` 检查预留车型槽，确认 `issues` 为空。单测不联网、不写存档、不渲染模型。实际通行、车位和显示效果仍需进游戏验证。分享结果前请删去本机路径和私人内容。

## 自定义能力对照

| 目标 | 可以改 | 文件不能做的事 |
| --- | --- | --- |
| 街景与任务 · API 1 | 组合四种物件，设位置、大小、颜色、朝向，按顺序走到目标点 | 添加道路、碰撞、可坐座位、任务分支或奖励。长椅只是[预览物件](../src/mods/Preview.jsx) |
| 街车 · API 1 | 选[公开车型槽](../src/mods/session.js)，改标题、车漆 | 导入车模、改加速或车况、解锁资产。`custom-1` 至 `custom-4` 尚未接入 |
| 人物与任务 · API 2 | 为固定站点指定[轮盘动作](../src/sz3/avatar/gestures.js)、打卡、拍照或同行条件 | 新增骨骼、动画、服装、NPC 台词或脚本回调。人物外观另在「我的 → 定制外观」调整 |
| 我的天台 · `sz3-roof` v1 | 用内置模块拼四格，传递布局建议 | 导入任意建筑、转移车辆或资产、实时同步编辑 |
| 展台 · `roof-layout` v1 | 随静态 GLB 提供几何布景、展位和文字牌 | 单独安装展台、改四格天台或让展车上路 |

**共创时先约定入口和坐标。** 例如「在长椅旁鼓掌」可分两份作品演示。用 API 1 摆椅子、走到旁边，再停用预览，用 API 2 在福田固定坐标做鼓掌站。切换后椅子消失，漫游卡无法引用它。文件名和 `id` 相同也不会关联。

## API 1 · 从导入到停用

| 操作 | 手机、平板 | 电脑 |
| --- | --- | --- |
| 选样例 | 点「使用示例」，展开「选择示例」 | 点击「使用示例」，用鼠标或方向键选择 |
| 保存副本 | 点「下载示例」或「下载作品」，查浏览器下载列表或系统文件 | 点击下载，保存为 `id.json` |
| 导入 | 点「导入 JSON」，用系统文件选择器选一份文件 | 点击「导入 JSON」，选择一份本地文件 |
| 核对并试玩 | 看权限、数量、平面图，选「试驾」「路线」，点「允许并试玩」。到车旁点「上车」 | 同样选择并确认，到车旁按 F |
| 停用 | 点街景「试玩」状态条 →「停用预览」 | 点击同一状态条 →「停用预览」 |

横竖屏入口相同，窄屏可上下滚动中间的详情。平面图箭头是起点，图上方朝前，虚线连接所选路线。它只画作品内容。选开阔处开始，物件和站点不会自动避开道路或建筑。车辆另找附近空位，找不到就换个位置重试。

1. **只试一次**。导入、下载不会安装或启动。每次启动都需授权，同一时间只预览一份 API 1 作品。先停车下车再开始、切换或停用。关掉工坊仍在试玩，停用或刷新后结束。车辆试驾受限时，混合作品可点「仅试玩非车辆内容」，纯车辆作品需等待限制解除。
2. **保留作品**。点「安装到本机」，核对名称、编号和权限，再点「同意并安装」。刷新后从「已安装」选作品，重新点「允许并试玩」。安装本身不授予试玩权限。
3. **升级或并存**。同一 `id` 的内容变化时，点「替换安装」，核对新旧权限，再点「同意并替换」。取消不改库。想保留两份先改新文件的 `id`。列表被别的页面改过时重新选择、核对。替换或移除正在预览的同编号作品会停用预览。
4. **卸载**。从「已安装」选择作品，点「移除 → 确认移除」。下载文件和正式存档保留。只停用则作品仍在库中。

### 可改写的示例

| 作品 | 内容 |
| --- | --- |
| [深圳湾晚风](../src/mods/demo-mod.json) | 原版兼容示例，一辆试驾车、树、长椅、金色小塔和两站路线 |
| [福田晨读角](../src/mods/examples/garden.json) | 两张长椅、两本书、三站散步路线，只用场景和任务权限 |
| [海湾光廊](../src/mods/examples/port.json) | 三道彩色门、两种试驾车、两条路线，用到三项权限 |

后两份原创 JSON 采用 [MIT-0](../src/mods/examples/LICENSE.txt)，可改写和再分发。该许可只涵盖这两份示例数据。下载的 JSON 只包含声明式数据，不打包车模、照片或其他本地资源。

### 权限和最小文件

每个 JSON 代码块单独保存。API 1 必填 `api: 1`、`id`、`title`、`permissions`。下表各内容数组可省略，省略视为空。权限必须与非空数组一一对应，不可遗漏、重复或多报。全空作品即使通过基础结构校验，工坊也拒绝。每项需填齐示例中的字段。

| 权限 | 数组 | 上限与行为 |
| --- | --- | --- |
| `vehicles` 试驾车辆 | `vehicles` | 8 个，选一辆。车的 `id` 在作品内唯一。`model` 可用 `coupe`、`sedan`、`suv`，只取公开车型。`custom-1` 到 `custom-4` 仅预留，格式可通过，选中后无法启动 |
| `scene` 摆放场景 | `objects` | 128 件。`kind` 为 `box`、`bench`、`tree` 或 `tower`。按实例合批显示，不改变公共道路碰撞 |
| `missions` 本地任务 | `missions` | 8 条，选一条。每条含 `title` 和 1–16 个 `steps`，按顺序距目标小于 2.8 米即推进。看地面环和状态条，无正式任务收益 |

**一辆车**。`paint` 和物件的 `color` 均为 `#RRGGBB`。

```json
{
  "api": 1, "id": "sea-car", "title": "Sea ride",
  "permissions": ["vehicles"],
  "vehicles": [{"id":"blue","title":"Blue","model":"coupe","paint":"#4285AD"}]
}
```

**一张长椅**。以开始试玩时脚下为原点，X 向右，Y 向上，−Z 沿当时视角向前。单位为米，`y` 是当地地面偏移，范围 −50 至 150。`w`、`d` 为 0.05–40，`h` 为 0.05–100。`yaw` 为 −2π 至 2π 弧度。

```json
{
  "api": 1, "id": "rest-stop", "title": "Rest stop",
  "permissions": ["scene"],
  "objects": [{"kind":"bench","x":2,"y":0,"z":-5,"w":2,"h":1,"d":0.6,"color":"#B78562","yaw":0}]
}
```

**一站路线**。上面的长椅和这条路线也可以合成一份作品，保留一套顶层字段，放入两个数组，将 `permissions` 改为 `["scene","missions"]`。

```json
{
  "api": 1, "id": "short-walk", "title": "Short walk",
  "permissions": ["missions"],
  "missions": [{"title":"Walk","steps":[{"x":0,"z":-6,"text":"Go forward"}]}]
}
```

**合并后复测**。站在前方至少 9 米的空地，确认平面图中长椅在右前方，第一站在正前方。向前走约 6 米，观察「体验完成」。目标按水平距离判定，写上「坐下」也不会检查动作。连续站点建议相隔超过 5.6 米，避免一次进入两个判定圈。删掉 `missions` 权限却保留路线，再导入应被拒绝。

### 两种工坊文件的共同检查

- 选择单个 UTF-8 `.json`，文件和规范化后的紧凑 JSON 各不超过 128 KiB。漫游卡还核对实读大小。只接受对应版本的普通 JSON，未知字段、版本不符、必填项缺失、`null` 代替数组、数字字符串或越界值都会失败。`x`、`z` 各为 −500 至 500 米的有限数值。
- 编号用 1–32 个字符，以英文字母开头，后续限英文字母、数字、下划线和连字符。避开原型保留名。标题最多 48，步骤 `text` 最多 120，按 JavaScript 字符串长度计算。至少有一个汉字、英文字母或数字，不留首尾空格。可用内部空格和 `,!?，。！？、·《》【】_-`，英文句点不在允许范围内。
- 编号和文案会过滤疑似网址、联系方式、脚本标记和长数字串。建议用简短单句，漫游卡另有更严格的词语和句号检查。报错先核对入口、字段路径和权限，再缩到最小例子逐项加回。详见 [API 1 校验](../src/mods/modSchema.js)、[工坊读写](../src/mods/library.js)与 [API 2 校验](../src/mods/activities/schema.js)。
- 两种作品都不能执行代码、联网、读取其他文件或直接访问钱包、聊天、正式任务和存档。宿主负责授权、显示和判定。正常游戏的时间、位置等仍按原有规则保存。

## API 2 · 漫游卡

1. 在「漫游卡」选「查看站点」。可直接玩[福田站的双人明信片](../src/mods/activities/futian.json)，或「导出示例」后改用新 `id`。内置卡 `futian-postcard` 只读。请自己保留导入文件，当前界面仅提供内置卡导出。
2. 用「导入漫游卡」选文件，检查站点、坐标和要求，再「确认安装」。同编号不会覆盖，改编号或先「卸载 → 确认卸载」。卸载会中断对应漫游并清除相关进度。安装不会开始漫游。
3. 先停用 API 1 预览，否则「去创意路线」不可用。用此按钮，或走「手机 → 城市漫游 → 创意路线」。选卡和路线，按「开始漫游」或「继续漫游」，才授权本次由游戏检查位置、动作、快门结果和同伴姿态。
4. 步行跟随街头箭头。在距目标小于 2.8 米、路面平坦且路径畅通时完成要求。电脑按 E 交互、按 Y 选动作，触屏点「交互」或「动作」。拍照用「手机 → 拍照」的新快门。受阻时先下车、结束工作或带路、避开车流和行人。委托和地点优先使用交互键。
5. 点街头漫游提示返回详情。「回到街头」继续当前活动，「暂存退出」留进度。换路线前先走完，或暂存后点「放弃进度，换条路线 → 确认放弃进度」。

**一站打卡**。坐标固定相对福田站出生点，X 向东，Z 向南，不随玩家转向。沿用 API 1 的路线和步骤限制，至少一条路线。权限恰为 `missions` 和 `activities`，不接受 `vehicles`、`objects` 或额外字段。

```json
{
  "api": 2, "id": "east-walk", "title": "East walk",
  "permissions": ["missions","activities"],
  "missions": [{"title":"East","steps":[{"x":10,"z":0,"text":"Check in"}]}],
  "activities": [{"mission":0,"step":0,"template":"checkIn"}]
}
```

`activities` 共 1–16 条。`mission` 和 `step` 是从 0 开始的有效整数下标，每站最多绑定一次，未绑定的站点步行到达即通过。下面每行都能单独替换示例中 `activities` 的第一项，可同步改 `text`。

| 绑定示例 | 到站要求 |
| --- | --- |
| `{"mission":0,"step":0,"template":"checkIn"}` | 手动交互打卡，不加参数 |
| `{"mission":0,"step":0,"template":"gesture","gesture":"wave"}` | 必填 `gesture`，手动做出指定动作。自动待机和拍照姿势不计 |
| `{"mission":0,"step":0,"template":"photo"}` | 到站后成功拍一张游戏照片，自拍动作不能代替快门 |
| `{"mission":0,"step":0,"template":"companion","solo":"heart"}` | 面向相距 0.8–2 米、站立且无遮挡的街头同伴交互，或做指定单人动作。`solo` 必填 |
| `{"mission":0,"step":0,"template":"wavePair","solo":"wave"}` | 双人互挥尚未开放，只能做单人动作。省略 `solo` 可通过格式检查，但路线无法启动 |

`gesture` 和 `solo` 使用相同的动作编号。只改 `text` 会改变提示，判定仍看绑定。

| 轮盘动作 | 编号 | 轮盘动作 | 编号 |
| --- | --- | --- | --- |
| 挥手 | `wave` | 跳舞 | `dance` |
| 点赞 | `like` | 打电话 | `call` |
| 比心 | `heart` | 伸懒腰 | `stretch` |
| 鼓掌 | `clap` | 蹲下 | `crouch` |
| 自拍 | `selfie` | 坐下 | `sit` |

未知模板、多余参数、越界或重复绑定会被拒绝。安装成功不保证能开局。[路线检查](../src/mods/activities/ui/route.js)还会拦截不安全的落脚点和与地点交互重叠的 `checkIn`。按提示调整对应站点，更新卡片后重试。

**判定时机**。先等街头提示变为本站要求，再手动选动作，留在圈内等动作开始播放。按住交互键不会连续打卡。`photo` 要在按快门和取景时都满足到站条件，且照片编码成功。`companion` 检查[同街景在线玩家](../src/mods/activities/ui/peers.js)，路人 NPC 不计。双方需步行或站立，不能蹲坐，由做任务的人面向同伴。没有同伴时直接做 `solo`。把 `gesture` 改成待机动作 `browse` 会被拒绝。

### 本机存储与升级

| 数据 | 范围和恢复行为 |
| --- | --- |
| API 1 作品库 `opensz-mod-library-v1` | 同站点同浏览器的角色共用。最多 24 份，序列化整库 512 KiB。导入、安装、恢复和启动均校验。只恢复数据，不恢复授权、车辆、任务进度或起点。整库损坏或版本不兼容时保留原数据，个别无效或重复项会跳过并提示，下次更改列表时清理。存储不可用仍能单次试玩 |
| API 2 卡库 `opensz-walk-shelf-v2` | 按角色隔离，最多另装 24 张，整库 512 KiB。异常时保留原数据，显示内置卡和可确认的有效项，暂停写入。存储不可用仍有内置示例 |
| 漫游进度 `opensz-walk-progress-v2` | 每个角色一条暂存和最近完成的一条。进度不存照片、同伴资料或授权。进度存储不可用时新记录仅留本页 |
| 四格天台和最近一次可撤回的布局 | [按角色保存](../src/cars/plot/trialSession.js)。朋友试摆草稿请在关闭前导出。展厅 GLB 和布景仅留在会话中 |
| [城市脚本](../src/sz3/script/runtime.js) | 代码和挂机标记按角色保存。试别人的脚本前先停止挂机并备份自己的代码 |

**换角色复测**。在同一浏览器、同一站点用两个不同的测试角色。甲安装一份 API 1 和一张 API 2，完成一站后暂存。在「游戏菜单 → 我的 → 本机角色」切到新角色乙。乙应看得到 API 1 作品，需要重新授权，卡库应只有内置卡，也没有甲的进度。切回甲选「继续漫游」。**乙移除共享作品，甲也会失去该库条目**。请只用测试副本。角色按[本地存档槽](../src/sz3/life/profiles.js)区分，同名会打开同一份进度，分档不提供身份认证。

更换设备、浏览器、站点或清理站点数据可能失去本地内容，请另存文件。避免多个页面同时编辑。

API 2 专用于路线，不能给 API 1 文件只改 `api` 就升级。迁移时取出路线、按福田站重算坐标、补活动绑定和权限，再从漫游卡入口导入。旧 API 1 文件仍走原入口。另有[进度转换](../src/mods/activities/schema.js) `upgradeActivitySave(input, work, mission = 0)`，只在完整规范化卡片及路线下标匹配时，把 v1 连续完成的布尔 `steps` 转为 v2 从 0 连续递增的 `completed` 下标。跳站、错版或改过内容都不能继承完成记录。

## 天台 MOD · 朋友试摆与手工合并

角色达到 Lv.2 后，从「天台 MOD」展开天台编辑器。用「导出 MOD」备份当前布局。以下是独立的 `.roof.json` 提案，最多 8192 字节。

```json
{
  "format": "sz3-roof", "version": 1,
  "layout": {"A":{"type":"garden","style":"jade","rotation":0}}
}
```

**提案表示整张布局。** A、B、C、D 分别是西北、东北、西南、东南。上例只在 A 放庭院，省略或填 `null` 的格子按空地比较。如果只想改 A，先看「选中效果」，不要直接全选。

- `type` 可用 `home`、`villa`、`studio`、`garden`、`parking`，每种最多一个，两类住宅合计最多一栋。`style` 选 `cedar`、`jade` 或 `sand`。`rotation` 整数 0、1、2、3 对应南、东、北、西。未知地块、额外或重复字段、格式和版本不符会被拒绝。
- 触屏点「朋友试摆 → 选择布局文件」，或长按粘贴全文再点「查看差异」。电脑点击选文件或用 Ctrl / ⌘ + V 粘贴。编辑器的「导入布局」也会进入比较。可点「仅试摆」或「用我的布局试摆」，选格子和模块、换位、调色、旋转。草稿可试未拥有的模块，不解锁、不改正式布局。
- 「复制建议」后长按复制或按 Ctrl / ⌘ + C，也可「导出建议」。文件只含布局。点「对比我的天台」，在「完整建议」和「选中效果」之间切换。手工勾选要用的组，移动、交换、连环换位和关联住宅替换一起确认。未解锁或未拥有的组不可采用，未选部分保持原样。
- 「应用布局」才写入当前角色。状态改变时按提示重新比较或刷新。符合条件时「撤回试摆」只撤回最近一次应用的布局，不回滚资产、余额或任务。再次编辑后旧撤回失效，存储受限时可能仅本页有效。详见[提案检查](../src/cars/plot/proposal.js)和[撤回规则](../src/cars/plot/proposalHistory.js)。

**两人试摆练习**。假设接收者的 B 区有庭院、D 区有车位，A、C 为空。朋友把上例发来，比较时只勾「A、B 一起调整」，不勾清空 D 的建议。确认「选中效果」中 A 是庭院、B 为空、D 仍有车位。只想回传配色就选「仅试摆」，将庭院改为暖砂、朝东（`sand`、`1`），导出建议后取消。普通编辑器里的调色、旋转和购建会直接操作本人的天台，请在试摆窗口里改建议。

## 车型展览 · 本地 GLB 与场景

从「天台 MOD → 车型展览 → 更多车辆操作 → 启用本地 MOD」进入，也可以从「出行 → 天台咖啡」进入观景天台后点「启用本地 MOD」。电脑在文件选择器多选，触屏用系统文件选择器的多选功能。一次选齐所需文件。只选一个合规的 `car.glb` 即可。拖动旋转，电脑还可用滚轮缩放、左右键切车。「关闭本地 MOD」或离开展览即结束。仅本机内存预览，不上传、不安装、不替换街车，也不能填充 `custom-*`。

**可选 `pack.json`**。与 `car.glb` 一起选。清单不超过 16 KiB，`cars` 与文件一一对应。`id` 匹配 `[a-z][a-z0-9_-]{0,47}`，文件名严格为 `id.glb`。可另填 `title`、`brand`、`variant`、`parts`（受限文本各最多 72 字符）、`color` 和 `dims`（毫米，长、宽、高、轴距、后轴位置）。

```json
{"version":1,"cars":[{"id":"car"}]}
```

**可选 `roof.json`**。随 GLB 另选一份，最多 32 KiB，不能单独导入或当作四格提案。保留全部字段。主车在中心，`slots` 给[其他展车](../src/cars/vehicleStream.js)用，每行是 X、Z 米数和旋转弧度。下例在旁边留一个展位，只有一辆车时可填 `[]`。展位、方盒、圆盘、圆环、水池、标牌的上限依次为 12、256、8、12、16、4。只用[场景解析器](../src/cars/roofLayout.js)允许的材质、坐标和尺寸。

```json
{
  "kind":"roof-layout", "version":1, "slots":[[7,0,0]],
  "lift":null, "panel":null, "boxes":[], "pools":[], "signs":[],
  "discs":[["stone",0,0.042,0,3,0.084,3]],
  "rings":[["gold",2.9,0.03,0.085]]
}
```

**改造金边圆台**。圆盘依次填材质、中心 X/Y/Z、顶半径、高、底半径。圆环以原点为中心，填材质、外半径、环宽、高度，环宽须小于半径。展车以 +Z 为前方，+Y 朝上。用[本地样车](workshop/showcar.mjs)生成整包，保留它的 `tide.glb` 和 `pack.json`，将副本的 `roof.json` 换成上例，重新多选导入。双环应变为单圈金边。

[车包检查](../src/cars/privateVehicles.js)按以下限制执行。

- 1–9 个不同名的自包含静态 GLB 2.0，每个最多 24 MiB，GLB 加 `pack.json` 合计最多 48 MiB。`roof.json` 单独计。拒绝外部资源、数据 URI、脚本、未允许的扩展、骨骼蒙皮、动画和相机。
- 每个 GLB 一个场景、一个缓冲区，JSON 块最多 2 MiB。最多 1024 个节点、512 个绘制图元、50 万个三角形。仅支持三角形网格，不能有变形目标或稀疏访问器。
- 内嵌 PNG/JPEG 最多 32 张，每边最多 4096 像素，累计不超过 16,777,216 像素。模型须有三维体积，按车长缩放后宽度小于 2.8 米，高度小于 2.7 米。
- 自填 `dims` 时，长 3000–6000、宽 1200–2600、高 900–2500。后轴位置严格在负半车长和 0 之间，后轴位置加轴距严格在 0 和半车长之间。导入失败时先单选一个模型排查，再逐份加回清单和场景。

## 社区脚本

在「游戏菜单 → 脚本」里分享或试用的是[城市脚本语言](../src/sz3/script/README.md)的纯文本。请手动复制到「脚本代码」，电脑用键盘粘贴，触屏长按粘贴。编辑器会在本机按角色保存文本，先备份原稿，点「示例脚本」里的条目会替换代码。工坊 JSON 不能携带或运行这些指令。

```text
说 "早上好"
停止
```

先读完整脚本，点「模拟约一天」查看模拟结果。模拟从当前状态开始，以 1440 游戏分钟为目标，不把模拟结果写回角色。按行号修正语法错误，解析失败无法启动。默认每游戏日最多 500 步，超限等到次日，单个循环超过 1000 次会跳出。

「开始挂机」会实际控制角色并可能改变位置、时间、状态和余额。可用「暂停」「继续」「停止」。关闭面板不停止挂机，暂停也可能保留离线标记。如需结束请点「停止」。贡献内置示例时按 [examples.js](../src/sz3/script/examples.js) 提供 `id`、`name`、`desc` 和 `code`，由维护者审查后手工合并。

## 验证与投稿

在已装好依赖的项目根目录，按需逐行运行。依次验证教程和示例、API 1、漫游卡、天台提案、展厅资源和城市脚本。单测使用本地数据，不能代替实际设备上的路线和显示检查。

```sh
node --v8-pool-size=1 --test --test-concurrency=1 docs/workshop/manual.test.mjs docs/workshop/local.test.mjs src/mods/workshopExamples.test.mjs
node --v8-pool-size=1 --test --test-concurrency=1 src/mods/modSchema.test.mjs src/mods/library.test.mjs
node --v8-pool-size=1 --test --test-concurrency=1 src/mods/activities/schema.test.mjs src/mods/activities/progress.test.mjs src/mods/activities/shelf/shelf.test.mjs src/mods/activities/walk.test.mjs src/mods/activities/ui/walk.test.mjs
node --v8-pool-size=1 --test --test-concurrency=1 src/cars/plot/proposal.test.mjs src/cars/plot/proposalHistory.test.mjs
node --v8-pool-size=1 --test --test-concurrency=1 src/cars/privateVehicles.test.mjs src/cars/terrace.test.mjs
node --v8-pool-size=1 --test --test-concurrency=1 src/sz3/script/test.mjs
```

这些命令跑仓库内的测试用例。要在自己的 Node 单测中检查新文件，按上述大小限制读取，并调用相应入口。

| 输入 | 检查入口 |
| --- | --- |
| API 1 文件 | [`readWorkFile(file)`](../src/mods/library.js) 校验导入。[`prepareTrial(input, {consent, anchor, car, mission, findSpace})`](../src/mods/trial.js) 另查授权、起点、选择和车位 |
| API 2 文件 | [`readWalkFile(file)`](../src/mods/activities/shelf/shelf.js) 校验导入。逐条调用 [`routeIssue(work, mission)`](../src/mods/activities/ui/route.js)，返回空字符串表示通过静态检查 |
| 天台提案 | [`readProposal(text)`](../src/cars/plot/proposal.js) 只检查提案，采用前另查当前角色的等级和模块 |
| 展厅文件组 | [`openRoofBundle(files, openPrivatePack)`](../src/cars/roofLayout.js) 预检组合，模型加载时再查实际尺寸 |
| 城市脚本 | [`parse(text)`](../src/sz3/script/parser.js) 检查语法，[`simulate(ast, startSnap, {gameMinutes: 1440})`](../src/sz3/script/simenv.js) 用测试状态模拟 |

### 投稿清单

- 投稿附最小文件、来源、许可、请求权限、拒绝样例、桌面和触屏复现步骤、停用或撤回方式及旧存档影响。公开前人工检查文字、模型和截图，移除个人信息、真实车牌、私聊、密钥、本机路径和未经授权的素材。自动过滤无法替代人工检查。
- 新道路和建筑走地图数据 PR。按[地图导入约定](../tools/cityTiles/README.md)沿用 WGS84 原点和每世界单位 5 米。地图维护者用 `npm run assets:city` 重生成地形与分块（会覆盖生成文件），再跑 `node --test --test-concurrency=1 "tools/cityTiles/*.test.mjs"`。附区域来源和许可、街区边缘步行与驾车验证、近远景截图。
- 新权限、脚本语法和经济规则单独提代码 PR，由维护者审核和手工合并。破坏字段或坐标含义的改动需新版本、明确的转换器和旧例回归测试。保留旧版解析，遇到未知版本拒绝加载。
