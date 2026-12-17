# 福田街景离线分块

在仓库根目录使用已安装的依赖，按顺序运行。生成器和检查器都不启动浏览器、开发服务器或 WebGL。

```powershell
$env:UV_THREADPOOL_SIZE = '1'
node --single-threaded --v8-pool-size=1 tools/build-city-tiles.mjs
node --single-threaded --v8-pool-size=1 --test --test-concurrency=1 tools/cityTiles/verify.test.mjs
```

完整生成会覆盖 `public/chunks/` 下对应文件，最后替换 `manifest.json`。首次联调可在清单尚不存在时加 `--preview`，只生成 `-1_-3`、`-1_-2`、`-1_-1` 三格。发布前运行完整生成和检查。若道路数据删除了旧格，运行时及发布清单只应取当前清单引用的文件。文件名固定，更新时需同步刷新文件与清单的缓存。

## 接入约定

- 清单版本为 1。网格边长 500 米，即 100 个世界单位。坐标沿用现有投影，x 向东、z 向南、y 向上。格号是 `floor(x / 100)` 和 `floor(z / 100)`，负坐标也向下取整。`bounds` 顺序为最小 x、最小 z、最大 x、最大 z。
- `tiles[].lod0`、`lod1`、`lod2` 互斥，每格同一时间只显示一层。`null` 表示该层没有几何。`url` 相对清单，`bytes` 为 gzip 后文件长度，`triangles` 包括实例展开后的三角形。服务器可能自动解压 gzip，客户端可用 [readBinaryResponse](../../src/perf/binary.js) 识别魔数后交给配置了 MeshoptDecoder 的 GLTFLoader。
- 节点保持恒等变换，已是游戏世界坐标，不再按格平移或缩放。每个非空桶一个 mesh，读 `mesh.userData.bucket` 或 `mesh.name`。GLB 只承载几何，需挂载与旧街景一致的材质、楼体投影和道路深度偏移。楼体 `_FACADE` 在 Three.js 中为 `geometry.getAttribute('_facade')`，将其作为四分量 `color` 输入旧着色器。依次存储类型、稳定种子、0、楼顶世界高度的倒数，不进行 sRGB 转换。
- `dash` 与 `crown` 使用 EXT_mesh_gpu_instancing，按实例中心归属唯一网格，外缘可略越界。卸载时连同实例缓冲一并释放，外部共用材质由运行时统一管理。切换至分块时关闭原来的楼体、楼冠、道路与虚线，保留手工深南大道、皇庭、会展及其他独立精模。

## 分层和精度

| 层级 | 保留内容 | 首次完整生成的文件数 / gzip 字节 / 展开三角形 |
|---|---|---|
| L0 | glass、stone、sig 三种楼体，major、minor、walk、yellow 四种路面，虚线和顶冠 | 116 / 2,583,930 / 243,950 |
| L1 | 全部楼体侧墙与屋顶、悬挑底面、主次路面。省去地面以下不可见的底板及未采样的楼体 UV | 116 / 1,556,616 / 113,422 |
| L2 | 高于 60 米的楼体及其支撑裙楼，保留立面参数，不含路面 | 65 / 345,081 / 22,315 |

生成器复用楼高修正及全局共面裁剪，先生成楼体和整条道路的弧长 UV，再按三角形与格界求交。相邻格共用同一组交点，不补切口墙，不做位置量化。道路保留原始折线和三角绕序，极急弯处原有的折返未作道路改线。数据源含 [OpenStreetMap 贡献者数据](https://www.openstreetmap.org/copyright)。

首次完整生成含 2,041 个楼体轮廓、2,655 条道路、5,672 段虚线和 250 个楼冠。检查器验证跨四格的面积和 UV、压边墙体归属、清单覆盖、逐 GLB 解压、meshopt 解码、桶名、顶点与绕序、实例位置和方向。它不测浏览器帧率、材质显示、远近层切换时机或碰撞。原始数据、楼高规则、道路截面或街景过滤规则变更后，需同步更新离线生成和对应样本。

## 已接入的福田东侧街区

2026-12-16 14:22:59 UTC 版 [© OpenStreetMap contributors](https://www.openstreetmap.org/copyright) 数据由 [Overpass](https://overpass-api.de/api/interpreter) 单次查询取得，地图数据及整理后的[东侧数据包](../../public/chunks/osm/futian-east.json.gz)采用 [ODbL 1.0](https://opendatacommons.org/licenses/odbl/1-0/)。包内保留原始 way 标识 oid、可用的 relation 标识 rel、投影原点、数据日期和许可。地块清单记录归属并指向对应的可读 JSON gzip 包。

原 futian-osm-ext.json 已合并进基础地图，不重复导入。本次追加 1,961 个建筑、1,837 段道路、49 片绿地和 9 片水域。世界东界沿旧地形采样步长向右增加 144 列至 x = 808 u，西侧 360 × 360 格和原始编号保留。开放边界依据[深圳河水域](https://www.openstreetmap.org/relation/9791660)的北岸。地形每格约 19.7 × 10.6 米，玩家与楼体另做轮廓碰撞。

当前为道路平面投影。未复原机动车立交纵坡，过滤了地下、室内、私人道路、高架人行桥及不支持的带孔多边形。OSM 没有标注路宽时，按车道数或道路等级估计。楼高优先采用 height 标签，其次按楼层数 × 3.3 米估计，缺少两者时沿用面积估值。例子包括 [赛格广场](https://www.openstreetmap.org/way/64896107)的标签高度 291.6 米与 [华强电子世界](https://www.openstreetmap.org/way/99498037)的 8 层换算高度。没有推断商户信息或新增任务。

离线复建使用仓库内数据包。导入器先恢复基础数组长度，再追加一次当前东区，连同原地形旁的新增列一起重建。

```powershell
$env:UV_THREADPOOL_SIZE = '1'
node --single-threaded --v8-pool-size=1 tools/cityTiles/expand.mjs
node --single-threaded --v8-pool-size=1 tools/build-city-tiles.mjs
node --single-threaded --v8-pool-size=1 --test --test-concurrency=1 tools/cityTiles/expansion.test.mjs tools/cityTiles/verify.test.mjs src/maps/streetGrid.test.mjs src/perf/tileStream.test.mjs
```

完整生成得到 160 格，L0 / L1 / L2 分别为 160、160、94 个文件，共 7,172,469 字节。路面验证覆盖 [深南大道](https://www.openstreetmap.org/way/1050532711)到深南中路双向中心线、[华强北路步行段](https://www.openstreetmap.org/way/627529512)、建筑 ID 与地理坐标、南侧河岸、街区离线碰撞和分片覆盖。

首次整理使用下列 Overpass QL，已获取的完整 JSON 可通过 `node tools/cityTiles/expand.mjs --osm=overpass.json --columns=144` 整理。实时地图数据可能变化，复测上述版本应直接使用仓库内的包。游戏运行不访问地图服务。

```text
[out:json][timeout:55][bbox:22.52139,114.06428,22.55823,114.09638];(
  way["building"]["building"!="no"];
  way["highway"~"^(motorway|trunk|primary|secondary|tertiary|unclassified|residential|pedestrian|living_street|primary_link|secondary_link|trunk_link|tertiary_link|service|footway|cycleway)$"];
  way["leisure"~"^(park|garden|playground)$"];
  way["landuse"~"^(grass|recreation_ground|village_green|reservoir)$"];
  way["natural"="water"];
  relation["type"="multipolygon"]["building"];
  relation["type"="multipolygon"]["natural"="water"];
  relation["type"="multipolygon"]["leisure"="park"];
);out geom qt;
```
