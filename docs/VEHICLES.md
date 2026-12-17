# 展车模型与贴花清单

[资源来源](OPEN_ASSETS.md) · [车型定义](../src/cars/garage.js) · [车包开发](workshop/)

街头的两款通用车直接由[前端几何代码](../src/cars/publicModels.js)构建。下面另列七款汽车和三款摩托展车。每款有三份文件，位于 `public/cars/glb/`，依次为 `<id>.glb.gz`、`<id>.lod1.glb.gz`、`<id>.lod2.glb.gz`。仅 LOD 0 含贴图。这里记录的是公共展厅资产，不代表每一款都会在街道上出现。

## 制作与使用范围

- 项目美术团队通过车身截面、轮组和车灯等参数建模，使用项目的矢量绘制函数和浏览器画布生成表中的 decal。normal 是自建胎纹网格在 Blender 中烘焙的切线空间法线。成品使用 glTF Transform 4.5.1 导出，纹理以 KTX2 嵌入 GLB。
- 此仓库提供可运行的成品与[尺寸表](../src/cars/studio/dimensions.json)。完整建模工程、源矢量稿和对照照片不在发行包内。下表可以核验成品及其挂接材质，无法从摘要复原建模工程。
- 本项目对自己享有权利的代码和创作适用 [Apache-2.0](../LICENSE)。车型、外形、字标和徽记涉及各自权利人。本项目没有获得或转授品牌背书及商标许可。对外推广或改装前请核对使用范围。新车包优先使用自创的标识和图形。
- 提交模型替换时，请在 PR 写明来源、作者或署名、许可与修改范围，附前后截图，单独列出贴图和音效来源。发布检查会核对每一档的压缩文件摘要和高模实际引用的贴图。只有在完成来源核对后才更新本表。

## 复核方法

运行 `node tools/review/vehicle-records.mjs` 查看候选清单，先人工检查来源和差异，再更新下方各节。运行 `npm run build` 和 `npm run audit:release` 复核发行包。

<!-- Vehicle inventory -->

### gpt-964-rs

decal14 → Bonnet emblem · decal16 → Carrera RS · decal15 → P O R S C H E · normal → 胎纹法线 · decal12 → 粤B·RS964

| 层级 | SHA-256 |
| --- | --- |
| LOD 0 | `50ab83baf521d4ca30421264264181d0bda58dc5cf176d2bee4e4f9e33e5d3b0` |
| LOD 1 | `6b1abc707b0013be1dcfbecabcba8862a176b7f285a16161702af9e2bdae4373` |
| LOD 2 | `ec3dc6f412fd5cd196acb26656a44cf4e099036485beb87602c3183bb9f8a8b8` |

### gpt-992-gt3

decal17 → Arrow AR · decal15 → Bonnet emblem · decal19 → GT3 · decal16 → P O R S C H E · normal → 胎纹法线 · decal13 → 粤B·GT392

| 层级 | SHA-256 |
| --- | --- |
| LOD 0 | `541194b146f249663455e9be46a29e6be0e4a2a519fef3d53c610220a452f25a` |
| LOD 1 | `e649cbb20b0d238f7bb486dae9ae6c79f2f6b1ef8c0f7e6570e5e4c01b79b093` |
| LOD 2 | `7b12b2bdef2dc3cd0d82c715e08317f7debe56c5eb529124fb75e9d7fa586755` |

### gpt-aventador-svj

decal14 → Bonnet emblem · decal15 → Lamborghini · decal16 → SVJ · normal → 胎纹法线 · decal12 → 粤B·SVJ63

| 层级 | SHA-256 |
| --- | --- |
| LOD 0 | `4ae7a5eb421884419f8bf1d820883461e927563a2297a30159279f2ddc108f52` |
| LOD 1 | `cbf1441c0c37b06c70c35e9ca1c17f2448a643f4c374646dfcd4b5f693808523` |
| LOD 2 | `4e58b4790392b114c7aa95a32b91266eab8ed6d8a7cbe3884f62d511c99e58b1` |

### gpt-emira

decal14 → Bonnet emblem · decal15 → L O T U S · normal → 胎纹法线 · decal12 → 粤B·EM306

| 层级 | SHA-256 |
| --- | --- |
| LOD 0 | `e660c762315551aab97e88470f1f5f6885a5188d8fbe7780530ba6608217230f` |
| LOD 1 | `12e28269dd1f32eec27ccbb522537161151bd528e2fbde255f014276913349d7` |
| LOD 2 | `61db45d7e191a8ddf8d177feadf080da4b26b288041c3041cef31a910e391cf9` |

### gpt-evija

decal14 → Bonnet emblem · decal15 → L O T U S · normal → 胎纹法线 · decal12 → 粤B·EV2001

| 层级 | SHA-256 |
| --- | --- |
| LOD 0 | `2ce1d54a6d6dda57980093bd44cd655a08a9f2a957880bbee2c8980928d6ec94` |
| LOD 1 | `f434016c8dac099855685c6b1051954c951bf397f51aa40872da235dd0eb48bc` |
| LOD 2 | `1ddfbc3f2d4f8a3e2ece5946e7d234f58532c53e50cabe2edaaeb7ed4750fa25` |

### gpt-m4-f82

decal13 → Bonnet emblem · decal18 → M4 · decal14 → M gill · normal → 胎纹法线 · decal11 → 粤B·M4F82

| 层级 | SHA-256 |
| --- | --- |
| LOD 0 | `b4fc87e5c524290e1a1a6f27fb8f8ef83d01936fe2ee8ff93208ec36eaf5149f` |
| LOD 1 | `21f4eb3fa57bd6db1c9f9fd1d0a29e89152098b7d454d7dc15b16efee4d2febb` |
| LOD 2 | `9ef61eac4578c6a06fe48bab41031a83655f471aa02921c7949e437109a63db1` |

### gpt-r1m

decal38 → Akrapovic · decal10 → Factory · decal9 → R1M · normal → 胎纹法线 · decal16 → 粤B

| 层级 | SHA-256 |
| --- | --- |
| LOD 0 | `020d9b65170f496574ad9199c3460fa7aa0904a3d75002faa11957601a6218d8` |
| LOD 1 | `e6bf4b114e45cf9c76bf1d2f91f1c1d53f99b7b1e26d14bbae540b8ac192c467` |
| LOD 2 | `a4d9f3389e50ec4e40fd538b8aa6f46c027b874b29cc8b42d6ae2607f691e914` |

### gpt-r6

decal38 → Akrapovic · decal10 → Factory · decal9 → R6 · normal → 胎纹法线 · decal16 → 粤B

| 层级 | SHA-256 |
| --- | --- |
| LOD 0 | `82c54675986f691d0aefdfcb8778a7224308bcfac129a25bf6536c95d0ff4e89` |
| LOD 1 | `73d0512184ed416a9757f93e375227fe7bfbd7e1290aacc009181baebcaa2be3` |
| LOD 2 | `04b0967cb2ac5ce1ad2c70b1ba5b1895dd9604cb6fc311791779012fac7f2480` |

### gpt-revuelto

decal14 → Bonnet emblem · decal15 → Lamborghini · normal → 胎纹法线 · decal12 → 粤B·RV012

| 层级 | SHA-256 |
| --- | --- |
| LOD 0 | `da69a014539e7ec195f5cec0b38251a78d39cad87af02a85e1e5863169fb318a` |
| LOD 1 | `a4913948b697fba086cbe3dc455d8f3dc6d06c3c291163d15f9d9996d11def2d` |
| LOD 2 | `7cb3eba6b2671b8a44e4e82f03cd7feecf9b5a5c96079c3ec290d85adefdfa13` |

### gpt-s1000rr

decal40 → Akrapovic · decal13 → Factory · decal12 → S1000RR · normal → 胎纹法线 · decal19 → 粤B

| 层级 | SHA-256 |
| --- | --- |
| LOD 0 | `56ebe726c6f485ca698cecb545e805b32defb63f874d2ae8f474af0153df7244` |
| LOD 1 | `bf45330d5170687e0643fcee56dfb7e32a06ca60bdf9a1ad94ed8ca206de207a` |
| LOD 2 | `040225c10a500188b01da74d20ffc36f2a20cf6fc9558577f90c2427d525d219` |
