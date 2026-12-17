<h1 align="center">来了就是深圳人 · OpenSZ</h1>

<p align="center"><b>下班了，去福田见个面。沿深南大道兜风，在皇庭广场喝茶。</b><br>
手机和电脑浏览器都能玩的开源 3D 城市游戏。<br><b>早期试玩，正在开发。</b>目前集中打磨福田中心区。</p>

<p align="center">
  <a href="https://github.com/cyancity/opensz/actions/workflows/ci.yml"><img alt="Verify city" src="https://github.com/cyancity/opensz/actions/workflows/ci.yml/badge.svg?branch=main"></a>
  <a href="LICENSE"><img alt="Apache 2.0" src="https://img.shields.io/badge/code-Apache--2.0-15665d"></a>
  <a href="docs/OPEN_ASSETS.md"><img alt="OpenStreetMap · ODbL" src="https://img.shields.io/badge/map-OSM%20%2F%20ODbL-456397"></a>
</p>

<p align="center">
  <a href="https://cyancity.github.io/opensz/"><b>在线试玩</b></a>　·　<a href="README.en.md">English</a>　·　<a href="https://github.com/cyancity/opensz/issues/new/choose">报错与纠偏</a>　·　<a href="docs/MODS.md">模组工坊</a>　·　<a href="CONTRIBUTING.md">参与开发</a>
</p>

<p align="center">
<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/images/hero-dark.png">
  <img src="docs/images/hero-light.png" width="680" alt="深南大道上驶过的公交、出租车和路边的棕榈树">
</picture>
</p>

## 先逛十分钟

从[福田站](https://cyancity.github.io/opensz/?map=sz&stop=avenue)出来，往前走几步，拖动空白处看路牌。想做第一件小事，点左上「任务 → 福田站迎宾 → 接受委托」，帮刚下车的人核对换乘卡。也可以直接去[茶饮店](https://cyancity.github.io/opensz/?map=sz&stop=nayuki)，点杯草莓茶，切到第一人称摇一摇。

浏览器需要支持 WebGL 2。手机横竖屏都能玩，免安装，免注册。上面的地点链接会把默认角色带到现场，清掉临时标记。两个人打开同一地点，各玩各的。想看到彼此，请用[一起逛深圳](docs/TOGETHER.md)。

<p align="center">
<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/images/touch-dark.png">
  <img src="docs/images/touch-light.png" width="570" alt="横屏下的左侧摇杆、右侧交互与跳跃按钮和福田站路口">
</picture>
</p>

| 想做什么 | 键鼠 | 手机或平板 |
| --- | --- | --- |
| 走、跑、跳 | WASD 移动，按住 Shift 跑，空格跳 | 横屏按住左下角，竖屏按住下方空白处。摇杆推到外圈奔跑，点「跳跃」起跳 |
| 看四周和人物特写 | 左拖转头，单击街景锁定鼠标，Esc 释放。按住右键环视，松开回正。停步滚轮拉近，V 切人称 | 拖动空白处，停步双指缩放，点「视角」切人称 |
| 做动作 | 按住中键往选项方向拖，越过轮盘也能松开确认。Y 选姿势，Z / X 侧倾。跑动时 C 滑铲，再按空格跳 | 轻点「动作」选姿势，长按展开滑铲和歪头，点「返回」恢复跳跃和视角 |
| 改道再回来 | M 打开地图，中键标记，右键看选项。关图后按 N 开始或停止步行带路 | 点小地图 → 地点 → 步行去这里。逛完点「恢复任务导航」或「清除标记」 |
| 接单、进店 | J 查看委托，靠近后按 E 交互 | 游戏菜单 → 城市委托。靠近店面点「交互」 |
| 认识街坊 | 靠近按 L 对话，K 查看街坊通讯录 | 点街坊或「对话」→ 交朋友 → 模拟扫码 |
| 骑共享单车 | F 上下车，W 前进，A / D 转向，空格刹车 | 车旁点「骑车」，上推摇杆前进，左右转向，按住「刹车」减速 |
| 试驾 | 步行按 H 叫车，走近按 F 上车。W 加速，A / D 转向，S 刹车，停稳后继续按会倒车。空格手刹，H 鸣笛 | 游戏菜单 → 试驾跑车。跟标记走近点「上车」。左手转向，右手按油门或刹车 |
| 换挡 | ↑ 升挡，↓ 降挡。在 D1 按 ↓ 锁定 M1，同时按 ↑ 和 ↓ 恢复自动挡 | 双拇指模式点「−」降挡、「+」升挡。点「自动」锁挡，点当前挡位恢复自动 |
| 弹射起步 | 停稳后同时按住 **W + S 满 2 秒**。一挡锁定、提示就绪后，保持 W，只松 S。先松 W 取消 | 双拇指模式同时按住「油门」和「刹车」满 2 秒。就绪后只松刹车，先松油门取消 |
| 切视角、下车 | 驾驶时 C 循环视角，V 进出驾驶席。靠边按一次 F，等车停稳 | 点「视角」切换，靠边点一次「下车」。出现「正在刹车」时再点会取消 |
| 喝茶、拍照 | R 拿出或使用物品，T 摇饮料，B 打开手机 | 点物品旁的动作。手机 → 拍照 → 按下快门 → 保存到本机 |
| 设置、求助 | O 打开设置，Tab 查看操作指南 | 游戏菜单 → 设置 → 操作，可改摇杆和左右手布局。菜单里也有全屏和反馈 |

## 下班后还有几分钟

按 **B** 或从游戏菜单打开「手机 → 城市漫游」。一个人能玩，朋友在身边时也能用动作给你出主意。下面的时间不含赶路，作品留在各自的浏览器里。

| 从哪儿开始 | 选哪个故事 | 你来决定 |
| --- | --- | --- |
| 福田站 · 2–5 分钟 | 下一班车来之前 | 从路口走到公交亭，把轮胎声和鸟鸣剪成 12 秒声音明信片。留一拍空白，最后听见的是哪一声？ |
| 皇庭广场南门 · 3–6 分钟 | 给换乘的人留一只手 | 给赶车的人包一束花，腾出一只手看路线。亲手递给来客，还是留在取花台？ |
| 会展中心北广场 · 4–8 分钟 | 散场后还演一场 | 用两片纸板和一盏灯演一出影戏。送最后一人下楼，或亮灯迎接下一场。 |

## 约一个朋友

按 **Shift+K**，或点「手机 → 联系朋友 → 一起逛深圳」。选「生成双人邀请」，私发给朋友。朋友打开链接，点「接受并生成回执」发回给你。回到原页粘贴回执，点「确认连线」。默认适合同一网络，跨网络可双方勾选「尝试跨网络连接」，仍可能受网络环境限制。

- **见面喝茶**　点「同行」或按 Enter，翻卡约个见面地点。坐在同一张长椅上，朋友能看见你举杯。也可以同听一首歌，征得同意后拍合影。
- **同车看景**　司机在朋友身边停稳，点「邀坐副驾」或按 I。朋友点「上车」后跟随司机镜头。下车回到上车处，原来的任务可以接着做。
- **散场**　收起面板后仍在线。点「离开同行 → 确认离开」断开。[同行指南](docs/TOGETHER.md)介绍了按住说话、合影、可见范围和可选好友房。

## 在福田做什么

<table>
<tr>
<td width="50%" valign="top">
<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/images/street-dark.png">
  <img src="docs/images/street-light.png" width="405" alt="福田站人行道、路牌与车流">
</picture>
<p><b>先走到街上</b></p>
<p>跟着路牌上深南大道。沿途街区分片载入，路口的车会排队等灯、给行人让路。</p>
</td>
<td width="50%" valign="top">
<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/images/map-dark.png">
  <img src="docs/images/map-light.png" width="405" alt="城市大地图上临时选中的地点">
</picture>
<p><b>临时去别处</b></p>
<p>地图从你的位置打开。途中加一个标记，逛完清掉，原委托进度仍在。</p>
</td>
</tr>
</table>

<table>
<tr>
<td width="50%" valign="top">
<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/images/court-dark.png">
  <img src="docs/images/court-light.png" width="405" alt="皇庭广场下沉空间、台阶和连廊">
</picture>
<p><b>逛皇庭广场</b></p>
<p>从入口往下走，看看下沉庭院、连廊和沿街店铺。</p>
</td>
<td width="50%" valign="top">
<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/images/expo-dark.png">
  <img src="docs/images/expo-light.png" width="405" alt="从地面望向深圳会展中心北侧入口">
</picture>
<p><b>找到会展中心</b></p>
<p>地铁会展中心站 D 口在中心五路旁。出站找共享单车，往南去展馆北广场。站口和场馆是两个地点。</p>
</td>
</tr>
</table>

<table>
<tr>
<td width="50%" valign="top">
<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/images/tea-dark.png">
  <img src="docs/images/tea-light.png" width="405" alt="第一人称视角手拿草莓茶，后方是茶饮柜台">
</picture>
<p><b>拿到手里试一试</b></p>
<p>付款看余额变化。饮料可以喝、摇、收起，衣服和食品可以提走。游戏手机能看账单、联系街坊和自拍。</p>
</td>
<td width="50%" valign="top">
<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/images/workshop-dark.png">
  <img src="docs/images/workshop-light.png" width="405" alt="模组工坊的路线预览与权限说明">
</picture>
<p><b>给街角添点东西</b></p>
<p>在模组工坊检查权限，点「允许并试玩」。点「停用预览」恢复原场景。也能自己设计一张漫游卡。</p>
</td>
</tr>
</table>

<table>
<tr>
<td width="50%" valign="top">
<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/images/roof-dark.png">
  <img src="docs/images/roof-light.png" width="405" alt="傍晚开放的公共观景天台">
</picture>
<p><b>去天台吹风</b></p>
<p>游戏菜单 → 天台 MOD → 顶部「观景天台」。个人布置在 Lv.2 解锁，本地保存。</p>
</td>
<td width="50%" valign="top">
<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/images/showroom-dark.png">
  <img src="docs/images/showroom-light.png" width="405" alt="暮色下的纯电跨界展车和旋转展台">
</picture>
<p><b>绕车看一圈</b></p>
<p>从天台 MOD 顶部点「车型展览」，切换展车，拖动查看轮廓。展车清单和路上可开的车分别管理。</p>
</td>
</tr>
</table>

## 本地运行

使用 Node.js 24 和 npm。依赖版本保存在 `package-lock.json`，地图与基础资源随仓库提供。

```sh
git clone https://github.com/cyancity/opensz.git
cd opensz
npm ci --ignore-scripts
npm run dev
```

打开终端显示的本机地址。制作静态站点时运行 `npm run build`，再用 `npm run preview` 查看 `dist/`。

```mermaid
flowchart LR
  A[键鼠和触控] --> B[行走、驾驶与委托]
  B --> C[Three.js 街景]
  D[地图数据与附近街区分片] --> C
  E[获准的本地模组] --> C
  B --> F[浏览器存档]
```

## 一起把路修对

- [报告故障或提出玩法](https://github.com/cyancity/opensz/issues/new/choose)。写明设备、地点、朝向和复现步骤。地理纠偏请附可核对的来源。请勿公开原始反馈文件、地址栏或聊天记录，图片只附遮好个人信息的副本。
- [创作模组](docs/MODS.md)。手机和电脑都能导入 JSON。API 1 支持车辆外观、场景物件和路线，API 2 支持有动作的漫游卡。外部脚本不会随作品执行。试试[福田晨读角](src/mods/examples/garden.json)，或[做一条三站漫游路线](docs/workshop/README.md)。
- [提交代码](CONTRIBUTING.md)。先运行 `npm run test:all`、`npm run review`、`npm run build` 和 `npm run audit:release`。[玩家视角验收](.agents/verify/SKILL.md)覆盖桌面、手机横竖屏和平板。自动检查给出复现结果、审查建议和可验证的候选补丁，合并由维护者决定。

## 数据、隐私与许可

角色、余额、街坊回忆和模组保存在当前浏览器。货币只在游戏内使用。相机只拍游戏画布，模拟扫码也无需摄像头。直连时双方可能获知网络地址，邀请和回执只发给可信朋友。静态站的反馈预览只供本人检查和下载，不会自动公开。街坊默认在本地回复，启用自选 AI 服务会把对话上下文发给你配置的服务商。见[可选服务与隐私](docs/COMMUNITY.md)和[安全报告](SECURITY.md)。

源代码采用 [Apache-2.0](LICENSE)。地图数据 © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright)，适用 [ODbL 1.0](https://opendatacommons.org/licenses/odbl/1-0/)。感谢地图贡献者和开源社区。模型、纹理、音效和第三方组件见[素材来源](docs/OPEN_ASSETS.md)。

这是独立开发的城市游戏。商户、车型和地名用于场景表达，不代表官方合作。场景比例、门店位置和价格有简化，请勿用于现实导航或消费决策。
