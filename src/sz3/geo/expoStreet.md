# 深圳会展中心福田馆街景核验

核验日期为 2026-12-16。范围为福田区福华三路的深圳会展中心，不涉及宝安区深圳国际会展中心。所有平面数据沿用项目的 WGS84 原点和比例，向东为 x 正方向，向南为 z 正方向。下文坐标为米，游戏内 1 u 为 5 米。

## 可以核实的建筑关系

| 项目 | 依据 | 在街景中的处理 |
|---|---|---|
| 主馆和上部会议空间 | [场馆概况](https://www.szcec.com/szcec/cn-brief/about/) 与[深圳市地名志第 174 页](https://pnr.sz.gov.cn/attachment/1/1285/1285348/10537364.pdf#page=174)提供约 540 × 282 米、最高 60 米的量级。[楼层分布](https://www.szcec.com/szcec/cn-brief/plan/index.html)区分展厅与上部空间。 | 外墙平面按 [OSM 146862823 v17](https://www.openstreetmap.org/way/146862823/history/17) 对应的本地 36 点闭合轮廓，主馆上缘采用其 35 米属性。上部使用[分部 780197214 v2](https://www.openstreetmap.org/way/780197214/history/2) 的边长和方位，屋脊最高 60 米。外墙局部投影约 546 × 292 米，与概况尺寸有差异。按地图轮廓保留出入口配准。 |
| 北广场、台阶与双屏 | [官方仪式场地](https://www.szcec.com/szcec/cn-brief/rite/index.html)列明北广场约 3,000 平方米、主入口两块各 12 × 8.4 米的显示屏，行人由台阶或扶梯抵达二层。[官方基本设施](https://www.szcec.com/szcec/cn-brief/facilities/index.html)明确二楼平台为 7.5 米。 | 门厅沿凹口内缘布置，两个独立屏面按实物宽高建模。广场面积用作量级参考，地图没有给出 3,000 平方米的精确界线。北侧入场台阶的地面偏移从 0 平滑上升至 7.5 米。 |
| 广场开口、绿化和遮檐 | [场馆外观相册](https://www.szcec.com/szcec/cn-download/picture-picture/wg/index.html)、[携程场馆图集](https://gs.ctrip.com/html5/you/sight/shenzhen26/50540.html)的[俯视照片](https://dimg04.c-ctrip.com/images/0103p12000g4vg8d73C50_W_750_0.jpg?proc=autoorient)与[斜向航拍](https://dimg04.c-ctrip.com/images/0101012000g4vftlo724B_W_750_0.jpg?proc=autoorient)能辨认两条高架连廊、三级台地和两侧种植带。[展会主办方现场图](https://www.palsasia.com/en_m/news/press-room-news/454.html)可见不锈钢扶手及石质踏步。 | 保留中央北广场和四处较小的南北凹口。门厅遮檐局限于上层入口，广场中段上空敞开。图片仅供核验，游戏中没有引入这些图片。 |
| 会展至皇庭 | [上市公司披露文件第 37–38 页及第 76 页](https://pdf.dfcfw.com/pdf/H2_AN201409090006939765_1.pdf#page=76)列明皇庭 V 层有两座各 3 米宽的天桥通会展中心。场馆的[设施说明](https://www.szcec.com/szcec/cn-brief/facilities/index.html)也提及两侧天桥下方的地面。 | 使用两条桥中心线及各自的转折点。历史披露与地图均不能证明今天对公众开放。保留建筑、桥下通行和碰撞，不开放侧梯上桥。地下通道另由皇庭模块处理。 |

## 地图定位与推算范围

地图数据 © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright)，ODbL。地图坐标换算后按 0.1 米存储。这是存储粒度，现场误差可能更大。地图属性 `layer` 仅用于确定上下关系，`level` 用来标识楼层。两者都不能直接当作米制标高。

- [入口节点 6496420840](https://www.openstreetmap.org/node/6496420840) 位于约 (−1.3, −56.5)。本地建筑边界对应点为 (−1.3, −56.4)。[地面引导线 692087624](https://www.openstreetmap.org/way/692087624) 由北侧 (−2.6, −180.0) 指向台阶底部。
- 中线为 [692087637](https://www.openstreetmap.org/way/692087637)、[638](https://www.openstreetmap.org/way/692087638)、[639](https://www.openstreetmap.org/way/692087639)、[640](https://www.openstreetmap.org/way/692087640)、[641](https://www.openstreetmap.org/way/692087641)、[642](https://www.openstreetmap.org/way/692087642)。台阶与平台交替。西侧[第一段](https://www.openstreetmap.org/way/692087625)、[第二段](https://www.openstreetmap.org/way/692087628)、[第三段](https://www.openstreetmap.org/way/692087630)及东侧[第一段](https://www.openstreetmap.org/way/692087626)、[第二段](https://www.openstreetmap.org/way/692087635)、[第三段](https://www.openstreetmap.org/way/692087633)用于核验横向分布。模型把三段总高等分为每段 2.5 米，每段 16 级，通行带宽约 41 米。分段高度、级数、宽度和扶手位置均为估计值。
- [西桥 241493911 v4](https://www.openstreetmap.org/way/241493911/history/4) 经 (−55.6, −241.1)、(−55.2, −178.4)、(−52.2, −57.4)。[西侧阶梯 269978212 v3](https://www.openstreetmap.org/way/269978212/history/3) 从桥的折点向西下行到 (−86.4, −178.0)。
- [东桥 241493912 v4](https://www.openstreetmap.org/way/241493912/history/4) 经 (45.7, −241.8)、(46.9, −179.9)、(47.1, −58.9)。[东侧阶梯 269978204 v3](https://www.openstreetmap.org/way/269978204/history/3) 从桥的折点向东下行到 (79.5, −180.5)。
- 皇庭 V 层暂取 10.8 米，属于现有场景估计。两条南桥连至会展 7.5 米平台，按路径长度线性插值，坡度约 1.8%。折点标高、桥端约 2 米的收口、桥墩、梁高、栏杆、侧梯四跑分段均为模型近似。门厅窗格、屏幕内容、屋脊曲率、金属接缝和采光带间距也没有施工图精度。北广场可步行至入口，场馆室内与自动扶梯没有开放。

## 文件与验收

- `expoLayout.js` 提供外墙、门厅、台阶、碰撞及高度函数。主体 GLB 顶点使用米制。步道的 0.34 米基础面对应场景原地表 0.068 u，`expoGround(x,z)` 接收游戏坐标并返回额外偏移 0 至 1.5 u。最高踏面相对游戏原点为 7.84 米，相对地面为 7.5 米。
- `expoStreetGeometry.mjs` 生成街景独立外壳。运行 `node src/sz3/geo/buildExpoRidge.mjs --street --check` 可在内存中重建并逐字节核对 `src/sz3/geo/expo-street.glb`。去掉 `--check` 会覆盖街景模型。此分支无需读取基础馆模型。
- `ExpoRidge.jsx` 只加载 `expo-street.glb`。省略 `--street` 会改为生成[楼高和接缝校验用的屋脊补件](./landmarkHeights.md)，由 `landmarkHeights.test.mjs` 对照 `public/sz/glb/expo.glb` 检查。入口文字、南桥和侧梯由 `centralPlazaModel.js` 生成，对应桥梁碰撞使用 `centralPlazaLayout.js`。地面及楼体位置应以地图与模型共同校验。
- 运行 `node --test --test-concurrency=1 src/sz3/geo/expoStreet.test.mjs src/sz3/geo/centralPlaza.test.mjs src/sz3/geo/landmarkHeights.test.mjs`。专项测试直接解码 GLB，核验五处凹口、入口、双屏、三处平台、575 个连续步行采样、桥梁折点及其碰撞，并检查材质和三角形法线。街景世界的独立回归可运行 `node --test --test-concurrency=1 --test-name-pattern GLB src/sz3/collision/world.test.mjs`。

## 首轮环境光检查基线

街景模型含 3 个不透明标准材质网格、20,030 个三角形。网格 `RidgeShell` 负责结构、石材和金属框架，`RidgeGlass` 负责玻璃，`RidgeLamps` 负责灯带。三者均保留深度写入、顶点颜色和色调映射，且没有覆盖场景的局部环境贴图。可使用场景共用的 HDRI 反射与基于屏幕深度和法线的环境遮蔽。现有网格没有贴图坐标。如果添加烘焙遮蔽纹理，需要匹配的 UV 通道。

当前检查只验证模型输入条件。天空、环境光与环境遮蔽的实际合成仍需在相同时间、相同相机和相同画质下截图核验。建议从北广场地面 (−2.3, −153.1)、台阶下方 (−1.9, −120) 及上部平台 (−1.4, −62) 朝入口观看。重点看石材与金属的高光区别、台阶前沿、门框接地、屏幕可读性，以及夜间反射有无压过内透亮度。

## 北广场实拍复核

北广场照片来源和估算范围见上方的[建筑关系表](#可以核实的建筑关系)。复核版仍使用 3 个不透明网格，24,478 个三角形，顶点颜色为归一化 RGBA8，街景资源为 1,521,392 字节。[街景专项测试](./expoStreet.test.mjs)检查了人眼高度到两块屏面的视线、左右花带随坡升高、福华三路南侧铺装边界、两处底图水面上的实体覆盖和跨展厅采光带对齐。
