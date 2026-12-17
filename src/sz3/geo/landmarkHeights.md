# 福田中心区楼高与会展中心屋顶

截至 2026-12-16。坐标和高程均以米表示，地面的局部标高为 0。游戏内 1 单位等于 5 米。楼高指建筑外形相对地面的高度，不含游戏里的地面偏移、装饰灯和栏杆。

## 复核入口

- `node --test src/sz3/geo/landmarkHeights.test.mjs` 验证原始数据未改写、塔裙关系、地下通道过滤、四个 GLB 的实际顶高和会展中心的接缝。
- `node src/sz3/geo/buildExpoRidge.mjs --check` 在内存中重建屋脊补件，逐字节对比 `src/sz3/geo/expo-ridge.glb`，发现差异时退出码非零。去掉 `--check` 会覆盖该补件。输入与输出均按脚本所在位置解析。
- 脚本使用 Three.js 自带的 Meshopt 解码器读取仓库内的 `public/sz/glb/expo.glb`，从 `roof` 网格提取 97 × 21 个上表面点，并按 `landmarkParts.js` 的屋脊轮廓生成补件。安装锁定版本的依赖后可离线运行，无需 Blender 工程或额外原始模型。
- 渲染与碰撞共同读取 `resolveLandmarkHeights(osm.buildings, poi.buildings)`。相同的数组返回同一份只读结果。每个实体占据 `[baseM, h]`，厚度为 `h - baseM`。塔楼的 `parentIndex` 对应原始 OSM 数组里的裙楼下标。补全的部件沿用建筑的 `sourceIndex`，独立补充的安信金融大厦为 −1。按 `wayId` 区分同栋分部。
- 含东侧扩展的底图得到 4,001 个实体，其中普通建筑 3,838 个、基座 56 个、塔楼或上层体块 107 个。分部数量不等于独立建筑数量。

## 数据匹配与限制

原轮廓来自 `src/sz/futian-osm.json`，中心点和楼高来自 `src/sz/futian-poi.json`。补齐的轮廓来自 [OpenStreetMap API](https://api.openstreetmap.org/api/0.6/capabilities) 的 way 和 node，数据 © [OpenStreetMap contributors，ODbL](https://www.openstreetmap.org/copyright)。各 way 编号和版本随 `landmarkParts.js` 保存。沿用本地导出的投影，x 为经度减 114.054747 后乘 102821.327969，z 为 22.5335218 减纬度后乘 111320。编码步长为 0.1 米，不能据此推断测绘精度。

有 way 编号时优先按编号对应。缺失编号时，按照原导出器包含闭合顶点的平均坐标匹配，偏差小于 0.4 米，面积差不超过 2.5% 或 10 平方米中的较大值，双方有名字时还需同名。只有落在基座内的轮廓才分层，边界允许 0.3 米舍入误差。去除 [连城新天地一期](https://www.openstreetmap.org/way/800275817)、[二期](https://www.openstreetmap.org/way/1195269081) 和缺少楼高的车站投影。会展中心、平安北塔、市民中心和印力中心使用各自的 GLB。

`precision` 记录高度依据。`official` 使用下表的权威资料。`tagged` 沿用底图或单栋 POI 的高度。`levels` 表示按楼层换算的既有数据，轮廓常用 3.6 米一层，POI 常用 3.3 米。`part-base` 采用上方部件下沿。`podium-estimate` 在缺少裙楼独立高度时暂按约五层取 18 米，包括星河发展中心、金中环和皇庭中心。`area` 仍使用旧版按面积推算的 15 至 60 米。POI 的 `src=part` 为子部件最高值，不可直接用于整块底座。

## 核验记录

| 建筑 | 使用的高度与资料 |
| --- | --- |
| 深圳会展中心 | [场馆官网](https://www.szcec.com/szcec/cn-brief/about/) 与 [深圳市地名志](https://pnr.sz.gov.cn/attachment/1/1285/1285348/10537364.pdf#page=174) 记载主馆约 540 × 282 米，最高 60 米。[楼层分布](https://www.szcec.com/szcec/cn-brief/plan/index.html) 和 [外观照片](https://www.szcec.com/szcec/cn-download/picture-picture/wg/index.html) 用于核对架空会议空间和玻璃外墙。 |
| 平安金融中心 | [深圳市地名志](https://pnr.sz.gov.cn/attachment/1/1285/1285348/10537364.pdf#page=179) 与 [中建一局](https://1bur.cscec.com/zjyj/xwzx29/mtjj29/201612/2813384.html) 确认南塔 286 米。OSM 分部构成 196、266、286 米三级。北塔 GLB 实测 599 米，[CTBUH](https://www.skyscrapercenter.com/building/ping-an-finance-center/54/) 记载 599.1 米。 |
| 平安财险大厦 | 按 [中建集团](https://www.cscec.com/zgjz_new/xwzx_new/zqydt_new/202303/3637748.html) 采用 208 米，替换底图的 220 米。 |
| 皇庭中心 | [深圳市住建局岗厦皇庭大厦案例](https://zjj.sz.gov.cn/xxgk/ztzl/lsjz/xmal/content/post_10072343.html) 给出 249.88 米，只应用到 [主塔轮廓](https://www.openstreetmap.org/way/612997284)，替换底图的 253.6 米。 |
| 大百汇广场 | [福田区](https://www.sz.gov.cn/cn/xxgk/zfxxgj/gqdt/content/mpost_11220117.html) 介绍约 380 米，底图 375.6 米与 [CTBUH](https://www.skyscrapercenter.com/building/shenzhen-center/14198) 相符。 |
| 深交所营运中心 | [中建三局竣工资料](https://3bur.cscec.com/xwzx11/zdgc/201307/2701045.html) 记载 245.8 米。[中建钢构](https://ccsic.cscec.com/zjgg/xwzx31/gskx31/201307/2712443.html) 记载架空 36 米，东西、南北悬挑各 36、22 米。[Arup Journal 2014 年第 2 期](https://www.arup.com/globalassets/downloads/arup-journal/the-arup-journal-2014-issue-2.pdf#page=63) 还给出两侧各 17 米的中庭。匹配原始轮廓后，以 [主塔](https://www.openstreetmap.org/way/529086136) 的轴向和中心重建约 161.3 × 100.7 米矩形平台。地面保留原核心筒，平台顶高沿用从主塔最低标高推算的 64 米。见[主塔与悬挑平台几何测试](./exchangeGeometry.test.mjs)。 |
| 南方博时基金大厦 | [CTBUH 竣工记录](https://www.skyscrapercenter.com/building/southern-bosera-building/11471) 与[本地对应轮廓](https://www.openstreetmap.org/way/529086137) 均为 208 米。按[设计方实拍](https://oha.works/Work/SBF-TOWER)在原体块外添加三组错层花园。 |

## 会展中心补件

本节描述用于楼高和接缝校验的原 GLB 和屋脊补件。街景使用单独的凹形外墙、屋面与平台模型，平面轮廓、碰撞、台阶、桥廊及来源见[会展中心福田馆街景核验](./expoStreet.md)。

原模型主体为 540 × 276 米，屋面最高 43 米，机房顶高 47.4 米。两侧入口雨棚单独伸出至南北各 156.1 米。补件沿 [OSM 分部 780197214](https://www.openstreetmap.org/way/780197214) 的边长恢复约 361 × 56.4 米的架空长厅，并与现有模型中心轴对齐。长厅底面标高 47.1 米，与机房搭接 0.3 米。六组支撑、十二跨梁、门窗及灯带根据外观照片近似构造，未取得施工图。屋顶面板逐点沿原 GLB 上表面 97 × 21 网格上移 0.14 米，装饰肋上移 0.46 米。主幕墙收口在东西各 270.51 米、南北各 139.43 米。与原模型同一原点、同一缩放，新增外壳、玻璃和灯带共三个网格。

