# 皇庭广场相邻建筑与跨街连廊

2026-12-16。星河发展中心、领展中心城、皇庭广场和会展中心的六座跨街连廊使用同一米制坐标系。原点为深圳会展中心，向东为 x 正方向，向南为 z 正方向。游戏内 1 单位为 5 米。经纬度换算和楼高来源见 [福田建筑高度核验](./landmarkHeights.md)。

## 建筑依据

- [星河控股项目介绍](https://www.chngalaxy.com/business.aspx) 确认商务、酒店和商业用途。[开发方现场照片](https://www.chngalaxy.com/news.aspx?id=1884&type=0) 可见北楼玻璃横格、南楼浅色外框、双塔之间的花园和西侧步行连廊。[市规自局房源信息](https://pnr.sz.gov.cn/d-cyyf/marketHouseDetailSeoServlet?id=eb8cc48eebca4453894007283733b790) 记载星河中心在中心五路 18 号。西立面在中心五路一侧。
- 底图 [星河裙楼](https://www.openstreetmap.org/way/193923327) 的上层划分为 [北侧办公塔](https://www.openstreetmap.org/way/776141684) 与 [南侧酒店塔](https://www.openstreetmap.org/way/776141683)，两塔均标注 28 层、100 米。酒店 POI 为 [3923052713](https://www.openstreetmap.org/node/3923052713)。裙楼暂按 18 米建模。门厅、窗格和植物依据公开照片近似，未取得施工图。双塔之间按照片保留绿化，未发现足以支持屋面水池的证据。
- [领展官方物业资料](https://www.linkreit.com/sc/business/properties/link-centralwalk/) 展示浅色铺面、竖向标牌和花槽。[运营方改造说明](https://www.linkreit.com/sc/media/news-releases/link-centralwalk-debuts-as-first-asset-enhancement-project-in-mainland-china/) 与 [设计方 Aedas](https://www.aedas.com/sc/project/link-centralwalk/) 的外观照片显示天台绿化及环形采光廊。底图 [193921212](https://www.openstreetmap.org/way/193921212) 标注三层，原模型折算 10.8 米。[环形廊道 775171595](https://www.openstreetmap.org/way/775171595) 采用 29 点闭合步道，周边路径见 `linkGarden.js` 的 18 条地图记录。其中 [775171587](https://www.openstreetmap.org/way/775171587) 通过与上层步道共用的端点推断其高度。树形和南端采光顶根据[设计方照片](https://aedas-wps-hk-prd.oss-cn-hongkong.aliyuncs.com/media/2025/01/Hero-sq-ikc.jpg)近似。店招仅保留位于外墙附近的[历史 POI](https://www.openstreetmap.org/node/6175960185)，未核对当前租户。
- 所有标牌和结构均为本地生成，未将参考照片或品牌图形导入游戏。文字在运行时通过一个画布生成。

## 跨街连廊

[OpenStreetMap](https://www.openstreetmap.org/copyright) 数据 © OpenStreetMap contributors，ODbL。通过 [OSM API](https://api.openstreetmap.org/api/0.6/capabilities) 复核带有 `bridge=yes`、`highway=footway` 的线段。北桥分别取两条平行线的中轴，东西向和南向使用地图原折线。[项目披露文件第 76 页](https://pdf.dfcfw.com/pdf/H2_AN201409090006939765_1.pdf#page=76) 将南、北两侧各两座桥及东、西各一座桥归于皇庭 V 层。南北桥标称宽 3 米，东西桥标称宽 2 米。

| 走向 | 数据编号和版本 | 起点和终点，单位米 | 模型外宽 |
|---|---|---|---|
| 福华路西廊 | [775171585](https://www.openstreetmap.org/way/775171585) v1、[775171579](https://www.openstreetmap.org/way/775171579) v1 | (−74.9, −469.95) 到 (−73.75, −403.7) | 11.6 米 |
| 福华路东廊 | [781186717](https://www.openstreetmap.org/way/781186717) v1、[781186718](https://www.openstreetmap.org/way/781186718) v1 | (48.5, −471.5) 到 (49.55, −405.5) | 11.8 米 |
| 皇庭至星河 | [241487260](https://www.openstreetmap.org/way/241487260) v2 | (72.4, −325.6) 到 (144.6, −326.6) | 2.22 米 |
| 皇庭至中心四路西侧 | [241487259](https://www.openstreetmap.org/way/241487259) v3 | (−86.3, −323.5) 到 (−157.5, −322.5) | 2.22 米 |
| 皇庭至会展西桥 | [241493911](https://www.openstreetmap.org/way/241493911) v4 | (−55.6, −241.1) 经 (−55.2, −178.4) 至 (−52.2, −57.4) | 3.22 米 |
| 皇庭至会展东桥 | [241493912](https://www.openstreetmap.org/way/241493912) v4 | (45.7, −241.8) 经 (46.9, −179.9) 至 (47.1, −58.9) | 3.22 米 |

北侧两桥外宽来自相邻轮廓和双线间距，外宽包括玻璃采光带、种植带及栏杆。东西和南侧按标称宽度外加边栏。东侧[星河入口](https://www.openstreetmap.org/node/2491071666)和西侧[入口](https://www.openstreetmap.org/node/2491126366)标注二层。现有场景的 V 层 10.8 米为暂估值。北、东、西桥沿用该高度，两条南桥坡向会展二楼 7.5 米平台。会展门厅、南桥接口与桥侧阶梯的坐标及依据见[会展街景核验](./expoStreet.md)。

盖顶、梁高、支墩位置和栏杆按照片近似建模。六桥的八段轴线、桥面、栏杆和桥墩由 `centralPlazaLayout.js` 共用。桥下保持地面通行。桥面支撑只在脚底高度到达桥面时启用。[深圳市交通部门的历史调查](https://jtys.sz.gov.cn/attachment/0/295/295769/5564061.pdf#page=27) 记载该区二层步行系统曾有通行中断，未据此推断现时开放状态。南桥侧梯仅保留模型和碰撞。

## 会展中心站 D 口

[OpenStreetMap 节点 2700730347](https://www.openstreetmap.org/node/2700730347) 给出 WGS84 北纬 22.5365178°、东经 114.0560654°。[展会交通图](https://intertextile-shenzhen.hk.messefrankfurt.com/content/dam/messefrankfurt-redaktion/intertextile_pavilion_shenzhen/download/itsz24/ITSZ24-venue_location_map.pdf) 可交叉核对出入口在中心五路东侧、福华路以南的街区关系。经 [scale.js](./scale.js) 换算得到场景坐标约 `(27.112, -66.703)`。旧点 `(30, -92)` 相距约 127 米，不能再用作 D 口的抵达点。

- [expoMetro.js](./expoMetro.js) 把出入口作为基准。站亭中心沿门面法线向内退 1.1 个场景单位，避免挡住人行道。下车落点相对入口向东 1.25 米、向南 0.6 米。地图、出行和到站任务使用同一个落点。
- 地铁站、展馆北广场和场馆入口各有用途。出站后仍要走一段或骑车过去。游戏只表现出站和换乘，站亭进深、立牌、共享单车点和行走净宽是游玩近似，未逐项实测。地下站厅、真实班次和实时单车余量未建模。

## 接入与验证

- 街景中挂载 `<CentralPlazaFrontages night={facadeUniforms.uNight} />`。保留原楼体、楼顶和地面碰撞，这一层负责覆盖外墙、搭建屋顶花园和连廊。通用招牌应跳过这些专门制作的轮廓。
- `addCentralPlazaColliders(grid)` 注入静态碰撞。`plazaBridgeSupport(x,z,radius,maxFoot)` 只在桥面上返回支撑高度，地面返回 0。
- `node --test --test-concurrency=1 src/sz3/geo/centralPlaza.test.mjs src/sz3/geo/landmarkHeights.test.mjs` 检查桥墩、桥面、桥口、标牌、门厅净空、立面朝向、重复面和高度。主体、细节按区域分别裁剪，牌匾共用一张图集，合计七个静态网格。

