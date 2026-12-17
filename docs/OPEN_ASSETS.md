# OpenSZ 的代码、地图与素材

项目的原创源代码按 [Apache License 2.0](../LICENSE) 发布。下表说明公开包中的数据、素材和第三方软件各自的来源。复用单项素材时，请按该项的许可和原始资料核对范围。代码许可证第 6 条对[商标使用](https://www.apache.org/licenses/LICENSE-2.0#trademarks)另有规定。

## 地图与城市数据

地图数据 © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright)，按 [Open Database License 1.0（ODbL）](https://opendatacommons.org/licenses/odbl/1-0/) 提供。

| 位置 | 来源和处理 |
| --- | --- |
| [福田路网与建筑](../src/sz/futian-osm.json)、[兴趣点与地标](../src/sz/futian-poi.json) | 来自 OpenStreetMap，按深圳会展中心附近的同一原点投影为米，合并重叠区并保留道路、建筑、绿地及水面等要素。部分楼高按楼层或外观估算。 |
| [东侧增量](../public/chunks/osm/futian-east.json.gz)、[分块清单](../public/chunks/manifest.json) | 东侧数据来自 Overpass 查询。原始快照时间、范围和查询条件见[离线分块说明](../tools/cityTiles/README.md)。街区模型按 500 米分块，分辨率随观看距离变化。 |
| [道路与过街点](../src/sz3/geo/CoreStreets/osmWays.js)、[建筑分部](../src/sz3/geo/landmarkParts.js) | 相关 OSM 要素编号保存在源文件中。建筑几何与部分标高的核验方法见[福田中心区楼高](../src/sz3/geo/landmarkHeights.md)、[会展中心](../src/sz3/geo/expoStreet.md)和[街区连廊](../src/sz3/geo/centralPlaza.md)。 |

[地形生成器](../tools/build-terrain.mjs)和[分块生成器](../tools/build-city-tiles.mjs)使用仓库中的数据。公开展示地图时保留可见的来源说明和许可入口。发布修改后的衍生数据库时，请按 ODbL 第 4 节提供相应数据或变更方法。显示位置可参照 [OpenStreetMap 基金会的署名指引](https://osmfoundation.org/wiki/Licence/Attribution_Guidelines)。游戏中的道路尺度、商户位置和通行条件有简化，不能用作现场导航。

## 模型、纹理、声音及运行组件

| 位置 | 来源和适用范围 |
| --- | --- |
| [安装图标](../public/opensz.svg) | 原创深圳天际线矢量图标按 Apache-2.0 发布。`public/opensz-180.png`、`opensz-192.png` 和 `opensz-512.png` 由同一张 SVG 按对应尺寸导出。 |
| [服装预览图集](../src/sz3/avatar/looks.webp) | 项目原创角色渲染，按 Apache-2.0 发布。[生成脚本](../tools/wardrobe-atlas.mjs)使用 Three.js 渲染[角色](../src/sz3/avatar/character.js)与[30 套穿搭](../src/sz3/avatar/lookbook.js)，导出 6 列 5 行的透明 WebP，不含真人照片。 |
| [通用车辆](../src/cars/publicModels.js)、[跑车](../src/cars/models/gpt.js)、[摩托车](../src/cars/models/moto.js) | 项目按参数生成车身、车轮等几何。两款通用车辆由代码构建，另有七款跑车、三款摩托车的多级细节模型，见[展车清单](../src/cars/garage.js)、[每款车的贴花与文件摘要](VEHICLES.md)和 `public/cars/glb/`。展车由项目的 Blender 截面建模、胎纹法线、手绘矢量贴花和环境遮蔽烘焙流程制作。导出时只保留网格与材质，不包含建模对照图。玩家自行导入的车包不随项目分发。 |
| `public/sz/glb/` 与 `public/sz/preview/` | 地标模型包含会展中心、市民中心、平安金融中心和印力中心。启动预览为游戏画面。四座地标由项目的 Blender Python 几何脚本生成，再转换、压缩。街区版展馆 `src/sz3/geo/expo-street.glb` 按展馆的屋顶和建筑分部单独生成。原始建模环境和导出流水线未随网页项目发布。 |
| `public/sz/materials/concrete_pavement_*` | [Charlotte Baglioni 的 Concrete Pavement](https://polyhaven.com/a/concrete_pavement) 来自 Poly Haven，适用其 [CC0 素材许可](https://polyhaven.com/license)。[皇庭广场材质](../src/sz3/geo/WongteePlaza.jsx)使用 1K 漫反射与 OpenGL 法线贴图。 |
| `src/npc-lab/voices/*.mp3` | 普通话词语录音 © 2006 Wei Gao, Vion Nicolas，按 [CC BY 2.0 FR](https://creativecommons.org/licenses/by/2.0/fr/) 提供。已作剪辑和变速，详见[原作与改动](audio-credits.md#街坊普通话录音)。 |
| `public/audio/field/` | 过车、鸟鸣、地铁、购物、车门、鸣笛与点火等 8 段 CC0 1.0 录音，详见[作者及作品页](../public/audio/field/CREDITS.md)和[剪辑说明](audio-credits.md)。 |
| `public/audio/engine/loops/` | 27 段合成，56 段实录与合成混音，6 段电车录音重制。M4 混音来自 ikbenraar 的 BMWM3_01.wav，按 [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) 提供。Emira 混音含 EvanBoyerman 的 V6 录音（CC BY 4.0），SVJ 与 Revuelto 混音含 enginemusic 的 V12 录音（[CC BY 3.0](https://creativecommons.org/licenses/by/3.0/)）。其余录音来源为 CC0。见[署名、来源及改动](../public/audio/engine/CREDITS.md)。 |
| `public/audio/radio/` | 城市收音机收录 4 首曲目，发布者在 OpenGameArt 标为 [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/)。[电台曲目表](../public/audio/radio/CREDITS.md)列出曲作者、发布者、来源及原件与发行件的 SHA-256。 |
| `public/sz/basis/` | [Basis Universal](https://github.com/BinomialLLC/basis_universal/blob/master/LICENSE) 转码器的 JavaScript 和 WebAssembly 文件取自 Three.js 的 `examples/jsm/libs/basis/`，附[许可全文](../public/sz/basis/LICENSE.txt)。其他软件依赖的版本见[锁定文件](../package-lock.json)，各依赖适用各自的许可。 |

部分发行包未随附许可正文。构建时从[本地许可副本](licenses/react-three-fiber-9.8.2.txt)补齐 [React Three Fiber 9.8.2 的上游声明](https://github.com/pmndrs/react-three-fiber/blob/v9.8.2/LICENSE)，无需在线下载。

原创的几何生成、程序纹理和音频合成代码采用 Apache-2.0。上表另有许可的资料仍按各自条款使用。构建时会生成 `LICENSE.txt` 和 `THIRD_PARTY_NOTICES.txt`，可在操作指南中查看，请在分发构建产物时一并保留。

地名、店招和车型名用于场景识别。项目未声明获得品牌方认可，也未另行授予车标、品牌图形、第三方模型或其他受保护设计的使用权。

地图中的商铺只是模拟。购物公园附近的麦当劳门面依据玩家提供的场景反馈，茶饮店依据 [OpenStreetMap 节点 11919639794](https://www.openstreetmap.org/node/11919639794) 移到卓悦中心西区，在游戏中向外墙投影以便交互，招牌距离该节点约 19 米。餐厅、店内陈设、商品和价格属于玩法设计，未核实营业状态或现实售价。

## 实拍对照

以下链接指向 Wikimedia Commons 的原始文件说明页，供核对建筑和道路外观。四张照片均标注 [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/)。公开包不附原图或缩略图，游戏也不从这些链接加载贴图。

| 参照位置 | 照片及作者 | 核对范围 |
| --- | --- | --- |
| 福田站 | [深南大道，2019-10-10](https://commons.wikimedia.org/wiki/File:SZ_深圳市_Shenzhen_福田區_Futian_Railway_Station_福田站_深南大道_Shennan_Blvd_October_2019_SS2_06.jpg) · RBWS 20 EGUOF | 车行道分隔带与站口附近的相对尺度 |
| 益田路 | [平安金融中心立面，2017-10-12](https://commons.wikimedia.org/wiki/File:SZ_深圳_Shenzhen_福田_Futian_益田路_Yitian_Road_平安國際金融中心_PingAn_IFC_facade_October_2017_IX1_PAPC.jpg) · Posasihumwioa | 塔身收分、转角与竖向构件 |
| 市民中心 | [南广场，2018-12-22](https://commons.wikimedia.org/wiki/File:深圳市民中心.jpg) · 維基小霸王 | 广场铺装、屋面与通透开口 |
| 侨香路一带 | [印力中心，2026-08-02](https://commons.wikimedia.org/wiki/File:印力中心202608.jpg) · Lhzss8 | 商场外墙及玻璃上层。此视角无法核验天台车道和停车布局。 |
