<h1 align="center">来了就是深圳人 · OpenSZ</h1>

<p align="center"><b>下班了，去福田转一圈。和街坊聊几句，骑车上深南大道，找块空地画个八字。</b><br>
手机和电脑浏览器都能玩的开源 3D 城市游戏，卡通描边画风。<br><b>早期试玩，正在开发。</b>目前集中打磨福田中心区。</p>

<p align="center">
  <a href="https://github.com/cyancity/opensz/actions/workflows/ci.yml"><img alt="Verify city" src="https://github.com/cyancity/opensz/actions/workflows/ci.yml/badge.svg?branch=main"></a>
  <a href="LICENSE"><img alt="Apache 2.0" src="https://img.shields.io/badge/code-Apache--2.0-15665d"></a>
  <a href="docs/OPEN_ASSETS.md"><img alt="OpenStreetMap · ODbL" src="https://img.shields.io/badge/map-OSM%20%2F%20ODbL-456397"></a>
</p>

<p align="center">
  <a href="https://cyancity.github.io/opensz/"><b>在线试玩</b></a>　·　<a href="#本地运行">本地运行</a>　·　<a href="README.en.md">English</a>　·　<a href="https://github.com/cyancity/opensz/issues/new/choose">报错与纠偏</a>　·　<a href="docs/MODS.md">模组工坊</a>　·　<a href="CONTRIBUTING.md">参与开发</a>
</p>

<p align="center">
<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/images/hero-dark.png">
  <img src="docs/images/hero-light.png" width="860" alt="一辆白色跑车在福田路口侧滑漂移，前轮反打，车尾冒着轮胎烟">
</picture>
</p>

## 在线试玩

用支持 WebGL 2 的浏览器打开 **[cyancity.github.io/opensz](https://cyancity.github.io/opensz/)**，手机和电脑都行，不用安装和注册。你会从福田站出来，站在深南大道边上，存档留在当前浏览器。

## 本地运行

想改代码或者在自己电脑上跑，需要 Node.js 24 和 npm。依赖版本锁在 `package-lock.json`，地图和基础资源随仓库提供。

```sh
git clone https://github.com/cyancity/opensz.git
cd opensz
npm ci --ignore-scripts
npm run dev
```

打开终端显示的本机地址。想做静态站点，运行 `npm run build`，再用 `npm run preview` 查看 `dist/`。

## 在福田能做什么

<table>
<tr>
<td width="50%" valign="top">
<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/images/street-dark.png">
  <img src="docs/images/street-light.png" width="420" alt="福田站外的人行道，路牌指向深南大道和益田路，路上有出租车和公交车">
</picture>
<p><b>走上街，和街坊搭话</b></p>
<p>WASD 走路，Shift 奔跑。走近街坊按 <b>E</b> 交谈，按 <b>L</b> 看附近能聊的人。聊熟了选「交朋友」，会播一段模拟扫码的过场。之后走到好友身边按 E，选「在这里合影」。</p>
</td>
<td width="50%" valign="top">
<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/images/drift-dark.png">
  <img src="docs/images/drift-light.png" width="420" alt="追尾视角下的跑车在路口漂移，屏幕下方排着画八字的四步按键提示，再往下是车速表">
</picture>
<p><b>找块空地漂移</b></p>
<p>后驱车在空地低速锁 M1 画小圈、M2 画大圈，打满方向点按 W 就能定圆，反打画八字，不用手刹。定圆时屏幕会像音游一样把画八字的四步按键排出来，跟着按就行。另有手刹转向、弹射起步和 Shift 补油。</p>
</td>
</tr>
</table>

<table>
<tr>
<td width="50%" valign="top">
<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/images/work-dark.png">
  <img src="docs/images/work-light.png" width="420" alt="「程序员加班」工作场景：左边是深夜的工位插画，右边是要标出超时回执的日志表">
</picture>
<p><b>打工、送外卖、接委托</b></p>
<p>按 <b>J</b> 打开城市委托。福田站迎宾、便利店早班、展会签到、深南大道步行调查、商户小程序验收、商铺产品拍摄、会展新品图册、连锁门店全季视觉，一共 8 个委托。另有平安金融中心加班、会展中心兼职和外卖驿站送餐。每份活先放一段开场过场，再进一个动手的小场景，做完看收工卡和结算。</p>
</td>
<td width="50%" valign="top">
<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/images/map-dark.png">
  <img src="docs/images/map-light.png" width="420" alt="福田中心区的大地图，标着银行、交易所、公交站和共享单车点">
</picture>
<p><b>看地图，换个去处</b></p>
<p>按 <b>M</b> 打开地图，中键标记地点，关图后按 N 开始或停止步行带路。路边有共享单车：按 F 上车，W 蹬车，按住 <b>W+C</b> 翘头。也可以按 H 叫车自己开。</p>
</td>
</tr>
</table>

<table>
<tr>
<td width="50%" valign="top">
<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/images/roof-dark.png">
  <img src="docs/images/roof-light.png" width="420" alt="福田天台俯视：屋顶分成 A 到 D 四块地，右侧是升级提示「从福田站起步」">
</picture>
<p><b>上天台吹风</b></p>
<p>顶栏点「天台 MOD」上楼。屋顶分 A 到 D 四块地，到 Lv.2 就能建房、开工作室、停自己的车，布置存在本地。顶部还能切到观景天台、城市导览和车型展览。</p>
</td>
<td width="50%" valign="top">
<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/images/workshop-dark.png">
  <img src="docs/images/workshop-light.png" width="420" alt="模组工坊里的示例模组「深圳湾晚风」，可选试驾车和路线，右下是「允许并试玩」">
</picture>
<p><b>在创意工坊装模组</b></p>
<p>打开模组工坊，先看权限，再点「允许并试玩」。点「停用预览」恢复原场景。手机和电脑都能导入 JSON，也能自己做一张漫游卡。</p>
</td>
</tr>
</table>

## 手机也能玩

<p align="center">
<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/images/touch-dark.png">
  <img src="docs/images/touch-light.png" width="480" alt="横屏触控界面：左下是摇杆，右下是跳跃和动作按钮">
</picture>
</p>

手机和平板横竖屏都能玩。左下摇杆走路，推到外圈奔跑；点「交互」和街坊说话，骑车时按住「抬轮」翘头。开车有单手辅助和双拇指两种布局，双拇指模式下也能锁挡漂移。

| 想做的事 | 键鼠 | 手机或平板 |
| --- | --- | --- |
| 走路、奔跑、跳 | WASD 移动，按住 Shift 奔跑，空格跳 | 拖摇杆，推到外圈奔跑，点「跳跃」 |
| 交谈、交朋友 | E 和最近的街坊交谈，L 看附近的人，K 找存过的街坊 | 点街坊或「交互」，选「交朋友」→「模拟扫码」 |
| 合影、拍照 | 走近街坊好友按 E，选「在这里合影」。B 打开手机拍照，P 进纯净拍照 | 和街坊交朋友后点「在这里合影」。菜单 → 手机 → 拍照 |
| 骑共享单车 | F 上下车，W 蹬车，A / D 转向，空格刹车，按住 W+C 翘头 | 点「骑车」，摇杆上推蹬车，按住「抬轮」翘头 |
| 开车 | H 叫车，F 上车。W 加速，A / D 转向，S 刹车和倒车，空格手刹 | 菜单 → 试驾跑车，走近点「上车」。左手转向，右手踏板 |
| 漂移 | 后驱车空地锁 M1 或 M2，打满方向点按 W 定圆，反打画八字。照屏幕上的四步提示按 | 双拇指模式锁一挡或二挡，打满方向点按油门 |
| 换挡、弹射 | ↑ / ↓ 换挡，一挡按 ↓ 锁 M1。停稳按住 W+S 2 秒，松 S 弹射 | 点「自动」锁挡，− / + 换挡。同时按住油门和刹车 2 秒，松刹车弹射 |
| 接活 | J 打开城市委托，到点按 E | 菜单 → 城市委托，到点点「交互」 |
| 地图、带路 | M 地图，中键标记，N 开始或停止带路 | 点小地图，选地点 → 步行去这里 |
| 设置、帮助 | O 设置，Tab 看全部按键 | 菜单 → 设置 → 操作，可换摇杆和左右手 |

## 下班后还有几分钟

按 **B** 或在菜单里选 手机 → 城市漫游。可以一个人玩，也可以让附近的朋友用手势帮你选。时长不含路上时间。

| 从这里出发 | 选这个故事 | 你要做的 |
| --- | --- | --- |
| 福田站 · 2–5 分钟 | 下一班车来之前 | 走到公交候车亭，剪一段 12 秒的声音明信片。 |
| 皇庭广场南门 · 3–6 分钟 | 给换乘的人留一只手 | 给通勤的人包一束花，让对方空出一只手看路线。 |
| 会展中心北广场 · 4–8 分钟 | 散场后还演一场 | 用两块纸板和一盏灯演一出皮影。 |

## 约一个朋友

按 **Shift+K** 或选 手机 → 联系朋友 → 一起逛深圳。点「生成双人邀请」，把链接私下发给朋友；对方打开后选「接受并生成回执」，把回执码发回来，你粘贴后点「确认连线」。先在同一网络试，不同网络可以双方都勾选「尝试跨网络连接」，部分网络仍会拦直连。

连上后能约在长椅喝茶碰杯，也能停车按 I 请朋友坐副驾，用你的镜头看这段路。详见[双人同行说明](docs/TOGETHER.md)。

## 一起把路修对

- [报告故障或提出玩法](https://github.com/cyancity/opensz/issues/new/choose)。写明设备、地点、朝向和复现步骤，地理纠偏请附可核对的来源。别公开原始反馈文件、地址栏或聊天记录，图片只附遮好个人信息的副本。
- [创作模组](docs/MODS.md)。API 1 支持车辆外观、场景物件和路线，API 2 支持有动作的漫游卡，外部脚本不会随作品执行。试试[福田晨读角](src/mods/examples/garden.json)，或[做一条三站漫游路线](docs/workshop/README.md)。
- [提交代码](CONTRIBUTING.md)。先运行 `npm run test:all`、`npm run review`、`npm run build` 和 `npm run audit:release`。[玩家视角验收](.agents/verify/SKILL.md)覆盖桌面、手机横竖屏和平板。

```mermaid
flowchart LR
  A[键鼠和触控] --> B[步行、骑车、驾驶与委托]
  B --> C[Three.js 卡通描边街景]
  D[地图数据与附近街区分片] --> C
  E[获准的本地模组] --> C
  B --> F[浏览器存档]
```

## 数据、隐私与许可

角色、余额、街坊回忆和模组都存在当前浏览器，货币只在游戏里用。相机只拍游戏画布，模拟扫码也不用摄像头。双人直连时双方可能看到对方的网络地址，邀请和回执只发给信得过的朋友。街坊默认在本地回复；启用自选 AI 服务后，对话上下文会发给你配置的服务商。见[可选服务与隐私](docs/COMMUNITY.md)和[安全报告](SECURITY.md)。

源代码采用 [Apache-2.0](LICENSE)。地图数据 © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright)，适用 [ODbL 1.0](https://opendatacommons.org/licenses/odbl/1-0/)。模型、纹理、音效和第三方组件见[素材来源](docs/OPEN_ASSETS.md)。感谢地图贡献者和开源社区。

这是独立开发的城市游戏。商户、车型和地名只用于场景表达，不代表官方合作。场景比例、门店位置和价格都有简化，请勿用于现实导航或消费决策。
