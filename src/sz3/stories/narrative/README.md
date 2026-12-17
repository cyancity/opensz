# 会展散场最后一班车

一对姐妹散场后走散了。玩家在游戏街景里核对三个路标，把碰面的地点圈在展会手册背面。没有限时、班次、进站承诺、寻路或奖励。

## 故事目录

[故事目录](../catalog.js) 已注册此章节。下方列出组件与目录字段，便于核对接口。

```js
import {Narrative,NarrativeHint,narrative} from './narrative/Narrative.jsx'

{
  id:'narrative',store:narrative,Page:Narrative,Hint:NarrativeHint,
  name:'会展散场最后一班车',place:'会展北广场',minutes:'5–9',
  detail:'散场的人都举着海报。拍下三处路标，帮一对姐妹找到彼此。'
}
```

- `Narrative({onBack,onClose,getPeers})` 使用 Hub 的回调。返回列表、合上手机都不丢草稿。「暂存退出」隐藏街头提示。切换故事由 shelf 暂停上一项。
- `NarrativeHint({onOpen})` 沿用 FieldHint，取景散步优先。无需 Canvas 挂件。仅取当前游戏步行镜头和街道碰撞，三条视线不检测没有碰撞体的行人或特效。
- `narrative` 提供 `getState / subscribe / start / pause`。操作接口为 `shoot(draft)`、`answer(draft,index)`、`finish(draft,'exitD')`、`erase(kind,memo)`。本机分角色键为 `scopedKey('opensz-expo-last-train-v1')`。只保留草稿和最近一张小票的取景或文字标记。好友旁观依靠已有街景同行，仅本地显示附近提示。
- 封面沿用目录默认图。时长为估计值，不含前往起点的时间。

## 验证

```sh
node --v8-pool-size=1 --test --test-concurrency=1 src/sz3/stories/narrative/narrative.test.mjs
```

1. 在 375×812、844×390 和桌面分别打开漫游。站到下表游戏坐标，朝反方向按快门应留在原处，转回并对准后再拍。触屏点提示条打开路书，键盘用 `[` 打开、`]` 拍照，页面内用 Tab 和 Enter。
2. 也可在每个站位打开路书，选下面的文字答案。试一次错答，再混用拍照和文字。切换漫游、重载、手动继续，验证之前记下的路标仍在。
3. 选展馆应提示重选，选会展中心站 D 口应出现 SVG 章。核对原有地图图钉、委托、金钱和经验不变。关闭后重开可回看或删除。站口来自游戏合成场景，不能据此判断现实通行条件。

| 站位 | 游戏 x, z | 取景目标 | 文字答案 |
| --- | --- | --- | --- |
| 会展北广场 | -0.38, -27 | 朝南，台阶至门厅 | 向南看台阶 |
| 皇庭南门 | -1.10, -45.44 | 朝北，弧形门楣两端 | 朝南的门楣 |
| D 口北侧 | 27.52, -72.72 | 朝南，双面立牌 | 向南 · D |
