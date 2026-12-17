# OpenSZ 车辆参数与声音来源

本页对应 [12 款动力参数](../src/drive/powertrain.js)、[引擎音色](../src/audio/engine/profiles.js) 和 [驾驶物理](../src/drive/physics.js)。车型按车辆目录中的 ID 区分。街头可驾驶清单仍由 [streetFleet.js](../src/sz3/avenue/streetFleet.js) 决定。摩托车也参加离线仿真，未因此新增街头试驾或购买入口。

## 数值怎么读

表中列出游戏输入值。**厂** 表示同一版本的厂商资料，**参** 表示标明的其他资料或相近版本，**估** 表示仿真参数，**调** 表示为游戏体验单独调校。厂商给出上下界时，落在范围内的具体值仍记为估算。重量保留原资料的口径，干重、DIN 空载和含油重量不能直接横向比较。转速采用每分钟转数。电动车一栏为音高映射上限。制动距离为平路从 100 km/h 制动至停稳的距离，不含驾驶员反应距离。没有用刹车盘直径代替停车距离。

| 车辆 ID | 0–100 秒 | 极速 km/h | 转速上限 | 质量 kg | 100–0 米 | 前进挡传动比与总减速比 |
| --- | ---: | ---: | ---: | ---: | ---: | --- |
| city-hatch | 9.2 估 | 185 估 | 7,200 估 | 1,110 估 | 39 估 | 六挡与主减均估 |
| city-crossover | 6.9 估 | 217 估 | 15,000 估 | 1,925 估 | 38 估 | 单速减速比参 |
| gpt-964-rs | 5.3 参 | 260 参 | 6,600 估 | 1,220 厂 | 36 估 | 五挡与主减参 |
| gpt-992-gt3 | 3.1 调 | 318 厂 | 9,000 厂 | 1,435 厂 | 31.5 估 | 七挡厂，主减估 |
| gpt-aventador-svj | 2.8 厂 | 351 估 | 8,700 参 | 1,525 厂 | 30 厂 | 七挡与主减估 |
| gpt-revuelto | 2.5 厂 | 351 估 | 9,500 厂 | 1,772 厂 | 30 估 | 八挡各级与主减估 |
| gpt-emira | 4.3 厂 | 290 厂 | 6,800 厂 | 1,458 厂 | 34 估 | 六挡与主减估 |
| gpt-evija | 2.9 估 | 350 厂 | 17,000 估 | 1,894 厂 | 31 估 | 单速减速比估 |
| gpt-m4-f82 | 4.1 厂 | 250 厂 | 7,600 厂 | 1,537 厂 | 33.5 估 | 七挡与主减厂 |
| gpt-r1m | 3.0 估 | 299 估 | 14,500 估 | 202 厂 | 39 估 | 六挡、初级和二级减速比厂 |
| gpt-r6 | 3.4 估 | 260 估 | 16,500 参 | 190 厂 | 40 估 | 六挡、初级和二级减速比参 |
| gpt-s1000rr | 3.1 估 | 303 参 | 14,600 厂 | 197 厂 | 38 估 | 六挡、初级和二级减速比厂 |

## 各车型的依据

- **城市两厢、纯电跨界 SUV** 是两款[原创通用展车](../src/cars/publicModels.js)。两厢沿用四缸音色，跨界车沿用电机音色，音色编号不代表车型认证。跨界车单速减速比 9 借鉴 [Model Y 用户手册的传动系统](https://www.tesla.com/ownersmanual/modely/en_us/Owners_Manual.pdf#page=231)。其余动力和重量均按游戏设定。
- **964 Carrera RS 3.6** 采用 [Porsche 历史回顾](https://newsroom.porsche.com/en/2019/history/porsche-klassik-911-eight-generations-dna-18914.html)的 260 PS 和 [Porsche Club 欧洲分组表](https://files.porsche.com/filestore/download/germany/none/clubs-clubsport-downloadrules-gewicht-92-05/default/306f584b-e68a-4ee1-8185-44d991b88ad4/Klasse-2-Porsche-911-bis-911-GT-2-Modelljahre-1992-2005.pdf#page=1)的 DIN 质量。加速和极速参考 [World of Cars 的 964 RS 页面](https://www.worldofcars.net/brands/porsche/911-964-carrera-rs)，传动比参考 [Cog's Cogs 的 G50/10 记录](https://www.cogscogs.com/964-1989-1994_c_708.html)。避免混用 3.8 RS 和美规 RS America。
- **992.1 GT3 PDK** 的游戏 0–100 km/h 目标为 **3.1 秒**。原厂 PDK 数据为 **3.4 秒**，最高转速 9,000 转，极速 318 km/h，高速段按原厂 0–200 km/h 10.8 秒校准。见 [Porsche 992 GT3 发布资料第 9 页](https://newsroom.porsche.com/dam/jcr%3Afb50dab0-0b3d-4b2d-b4d7-70e42fc381cf/PAG_992_GT3_EN.pdf#page=9)。七挡齿比和 DIN 质量见 [PDK 技术表第 2–3 页](https://newsroom.porsche.com/dam/jcr%3A15fa49de-7fc3-4770-a09d-1b8bf451ddbd/PAG-992-911GT3-PDK-EN.pdf#page=2)。另款 [911 GT3 RS 的原厂 3.2 秒](https://newsroom.porsche.com/en/2022/products/porsche-911-gt3-rs-world-premiere-29177.html)仅供区分车型。
- **Aventador SVJ Coupé** 的[兰博基尼车型页](https://www.lamborghini.com/en-en/history/aventador-svj)给出 2.8 秒和大于 350 km/h。[2018 年厂方发布稿第 2 页](https://preview.thenewsmarket.com/Previews/lamb/DocumentAssets/518301.pdf#page=2)还给出干重、0–200 km/h 8.6 秒和 30 米制动距离。8,500 转为最大功率点。限转另参考 [WhichCar 的 SVJ 试驾](https://www.whichcar.com.au/reviews/2018-lamborghini-aventador-svj-performance-review)。
- **Revuelto** 的[厂方车型页](https://www.lamborghini.com/en-en/models/revuelto-models/revuelto)给出 2.5 秒和大于 350 km/h。干重见[官方手册第 32 页](https://www.lamborghini.com/sites/it-en/files/DAM/lamborghini/facelift_2019/model_detail/revuelto/2024/brochure/REVUELTO_DIGITAL_BROCHURE_EN_2024.pdf#page=32)。V12 的 9,500 转和八速双离合见 [2023 年发布稿第 7–9 页，Motor1 存档](https://cdn.motor1.com/pdf-files/archivo-para-descargar-ficha-tecnica-lamborghini-revuelto-2023.pdf#page=7)。动力采用混动总输出近似，声浪主要反映内燃机。未找到同版本厂方制动距离，30 米仅为游戏设定。
- **Emira V6 First Edition 手动** 采用路特斯日本的 [2023 年车型手册第 10 页](https://www.lotus-cars.jp/our-cars/current-range/emira/pdf/Emira_v6_first_edition_price_2023.3.10.pdf#page=10)中的手动挡加速及满油 DIN 目标质量。连续允许最高转速见 [2022 年同车型手册第 10 页](https://www.lotus-cars.jp/our-cars/current-range/emira/pdf/Emira_v6_first_edition_price.pdf#page=10)。[路特斯车型页](https://www.lotuscars.com/en-GT/emira/models)列出 290 km/h，机械增压 V6 的六个齿比为估算。
- **Evija** 使用[路特斯新闻中心规格](https://www.lotuscars.com/en/press/models/evija?channel=app)的整备质量、功率和电子限速。官方给出 0–100 小于 3 秒和 0–300 小于 10 秒，游戏采用 2.9 和 9.9 秒。四个电机合成一条等效传动路径。
- **F82 M4 Coupé M DCT** 使用 [BMW 2014 年技术表](https://www.press.bmwgroup.com/bulgaria/article/attachment/T0179565BG/265218)中轿跑列括号内的 DCT 数据，取 DIN 质量和未选装提速套件的车速。另核对 [BMW 南非车型表](https://www.press.bmwgroup.com/south-africa/article/attachment/T0187882EN/275204#page=2)的 0–100 和 [BMW 发布稿](https://www.press.bmwgroup.com/global/article/attachment/T0159344EN/260667#page=5)的限转。北美版 0–60 mph 与 0–100 km/h 分开处理。
- **YZF-R1M** 采用[雅马哈 2020 年日本发布资料](https://global.yamaha-motor.com/jp/news/2020/0528/yzf-r1.html)中 R1M 的车重、六个齿比与两级减速比。13,500 转是最大功率转速，另外估算限转。
- **YZF-R6** 的车重含油液和燃油，见[雅马哈 2017 年参数表](https://cdn2.yamaha-motor.eu/prod/product-assets/2017/YZF600R6/Factsheets/2017-YZF600R6_en.pdf#page=4)。变速比和仪表红区分别参考 [2017 车主手册传动章节](https://www.carmanualsonline.info/amp/yamaha-yzf-r6-2017-owners-manual/11)与[仪表章节](https://www.carmanualsonline.info/amp/yamaha-yzf-r6-2017-owners-manual/?srch=clock+setting)的第三方存档。红区起点用作游戏限转。
- **S 1000 RR** 的标准车含油 DIN 质量、14,600 转及传动比取自 [BMW 加拿大 2023 版发布资料](https://www.press.bmwgroup.com/canada/article/detail/T0404176EN/the-new-2023-bmw-s-1000-rr?language=en)。154 kW 和 303 km/h 参考 [BMW 印度 210 HP 版技术表](https://www.press.bmwgroup.com/india/article/attachment/T0447561EN/626917#page=2)。两地版本功率不同，这套游戏参数不代表单一市场配置。

## 仿真与验收

[动力模块](../src/drive/powertrain.js)直接列出各挡传动比、主减速比、功率、制动距离和限速输入。摩托车总减速比为初级和二级减速比的乘积。轮胎名义半径与轴距来自[游戏模型尺寸](../src/cars/studio/dimensions.json)。轮速乘上当前挡位与主减速比后驱动转速表和引擎声。起步阶段另有简化的离合器滑动。电车不模拟换挡爆裂和内燃机断油。

起步按 0–100 目标扣除换挡时间，反求低速最大牵引加速度。高速段按单位质量轮上功率与随速度增大的阻力衰减，另有数据的三款车加入第二个加速节点。传动效率假设为燃油车 86%、电动车 92%，摩托车另计 75 kg 骑手。制动以目标距离求恒减速度，位置按步长中点积分。坡度、温度、湿滑、胎压与制动热衰减未单独建模。

- **弹射起步**。GT3 停稳后同时按住 `W + S`，触屏同时按住油门和脚刹。按满 **2 秒**后，[变速箱](../src/drive/transmission.js)锁在一挡，转速在 4,000 转附近随切火相位小幅起伏。[点火声包络](../src/audio/engine/launchPulse.js)在同一周期内调节现有引擎声，每秒 8 次，每次约 45 毫秒减弱、80 毫秒恢复。保持油门只松 `S` 或脚刹便起步，先松 `W` 或油门会取消蓄力。两种操作都会停止切火。0–100 计时从起步开始，另计蓄力时间。上述节奏和转速是游戏设定。
- **动力漂移**。[后轮空转模型](../src/drive/handTurn.js)按给油和收油分别平滑额外轮速，驱动转速表、引擎声和后轮动画。[滑胎声](../src/audio/skid/voice.js)随车速、侧滑和轮胎锁止变化。游戏中只有 992 GT3、964 Carrera RS、Emira 和 F82 M4 四款后驱街车可以持续动力漂移。
- **检修**。[车况模块](../src/sz3/carCondition.js)在车况为 1% 至 30% 时将车速限制为 40 km/h，降到 0% 时停车。首次实际受损 30 秒后免费修好，留在车内也能完成。再次受损、车况归零或上下车都不延后期限。

在项目根目录运行以下命令，车速测试使用无障碍、无坡度的直道。每款车分别以 20、60、120 Hz 运行相同的驾驶物理，检查加速、升降挡、极速、100–0 的实际位移及停车后倒挡。频率表示物理模拟步长，不能用来推断浏览器帧率。另有静音、合成波形、低画质故障烟和修复前后顶点一致性检查。

```sh
node --test --test-concurrency=1 src/drive/powertrain.test.mjs src/sz3/carCondition.test.mjs src/sz3/vehicleSmokeData.test.mjs src/audio/mixer.test.mjs src/audio/engine/profiles.test.mjs src/audio/engine/sharedCtx.test.mjs
node --test --test-concurrency=1 src/drive/transmission.test.mjs src/drive/paddles.test.mjs src/audio/engine/EngineSound.test.mjs tools/mobile-check/mobile-p0.test.mjs tools/mobile-check/launch.test.mjs
```

## 声音来源与复用

- 89 份 Ogg 中，27 份由项目合成，56 份融合了授权录音，另 6 份用两段 CC0 电动车录音重制。跨界车和 Evija 采用不同的车内滤波与分层，录音来源是 Peugeot iOn 和 Tesla Model S Plaid。M4 的八段循环使用 ikbenraar 的 BMWM3_01.wav，按 [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) 提供。Emira 的 V6 排气层改编自 [EvanBoyerman 的录音](https://freesound.org/people/EvanBoyerman/sounds/754775/)（CC BY 4.0），SVJ、Revuelto 的 V12 发动机层改编自 [enginemusic 的 340 America 录音](https://freesound.org/people/enginemusic/sounds/43483/)（CC BY 3.0）。这些音色用来模拟对应结构的发动机，不能当作具体车型的原车录音。分车型的文件清单、生成工具和复核命令见[引擎声音来源](../public/audio/engine/CREDITS.md)。缺少完整解码能力时由 [EngineSound.js](../src/audio/engine/EngineSound.js) 使用振荡器兜底。
- [滑胎与手刹模块](../src/audio/skid/) 合成轮胎摩擦与手刹拉起、松开的短声，走引擎声道。
- GT3 与 964 的水平对置六缸声部混入 mmplisskin 的 [Porsche.MP3](https://freesound.org/people/mmplisskin/sounds/90404/)（[CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/)）。作者未标明具体车款。蓄力和切火复用这套循环，节奏由游戏实时控制。
- [vehicleTones.js](../src/audio/vehicleTones.js) 用正弦、确定性噪声、衰减包络和软限幅实时生成三档撞击、汽车喇叭的离线备用声和摩托喇叭、换挡断火、降挡补油与泄压声。合成的短音以 24 kHz 单声道缓存在音频上下文内。
- [driveLayers.js](../src/audio/engine/driveLayers.js) 合成风噪、胎噪、增压器啸叫与油门释放时的颤音。回火和高转声层分别由 [coastFx.js](../src/audio/engine/coastFx.js) 与 [highRpmHarmonics.js](../src/audio/engine/highRpmHarmonics.js) 生成。音色用于区别动力形式，没有使用厂商实录、视频或社交平台素材。
- [混音器](../src/audio/mixer.js) 把引擎和动力声送入引擎通道，把路噪、撞击、喇叭和[手持物品音效](../src/sz3/hand/sound.js)送入环境通道。城市收音机使用音乐通道，人声有独立通道。总音量与静音作用于所有通道，设置保存在当前浏览器。
- 以上原创合成代码和音频按 [Apache-2.0](../LICENSE) 提供。链接的外部资料只用于查阅参数，其文字、照片、音视频和商标未随此许可授予。新增录音前需单独确认来源和再发布许可。

## 城市收音机

[电台播放器](../src/audio/radio/player.js)按需从本站加载[曲目清单](../src/audio/radio/songs.js)中的 4 首歌。发布者在 OpenGameArt 将四曲标为 [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/)。[电台署名与校验值](../public/audio/radio/CREDITS.md)列出每首歌的作者、发布者、作品页、原件和发行 MP3 的 SHA-256。

## 环境与交互实录

[环境声音模块](../src/audio/field/index.js) 使用以下六段来自外部的录音剪辑。来源记录将六段原始录音均列为 [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/)，与上文项目原创合成音的许可分开。感谢以下作者公开录音。表中作品名链接到发布页。[BigSoundBank 的许可页](https://bigsoundbank.com/licenses.html)另列明改编、再分发和商业用途。OpenGameArt 作品的许可见各自页面的 License(s) 栏。

| 发布文件 | 原作者与原始作品 | 采用的原件 | 来源片段（秒） | 游戏用途 |
| --- | --- | --- | --- | --- |
| [road.mp3](../public/audio/field/road.mp3) | Joseph SARDIN · [Under a highway bridge](https://bigsoundbank.com/under-a-highway-bridge-s0123.html) | [0123.ogg](https://bigsoundbank.com/UPLOAD/ogg/0123.ogg?v=d) | 4.38–18.98 | 桥下车流，首尾交叠 0.95 秒作远处道路底声 |
| [birds.mp3](../public/audio/field/birds.mp3) | isaiah658 · [Ambient Bird Sounds](https://opengameart.org/content/ambient-bird-sounds) | [birds-isaiah658.ogg](https://opengameart.org/sites/default/files/birds-isaiah658.ogg) | 0.98–11.48 | 日间偶发鸟鸣，作者未注明地点和鸟种 |
| [metro.mp3](../public/audio/field/metro.mp3) | Joseph SARDIN 与 Axeline T. · [Subway underpass #1](https://bigsoundbank.com/passage-metro-1-s3595.html) | [3595.ogg](https://bigsoundbank.com/UPLOAD/ogg/3595.ogg?v=d) | 0.58–7.38 | 巴黎 Bercy 附近地上线路的列车驶过声，用于乘车过场 |
| [purchase.mp3](../public/audio/field/purchase.mp3) | Spring Spring · [Purchasing Sound Effect](https://opengameart.org/content/purchasing-sound-effect) | [snd_purchase_0.wav](https://opengameart.org/sites/default/files/snd_purchase_0.wav) | 0.48–1.21 | 晃动硬币录成的购买确认音 |
| [car-door.mp3](../public/audio/field/car-door.mp3) | 原件署名 GGBot，发布账号 GGBotNet · [Car Sound Effects Pack (Low Quality)](https://opengameart.org/content/car-sound-effects-pack-low-quality) | [原包](https://opengameart.org/sites/default/files/car_sound_effects_pack.zip)内的 Car_Door_Close.ogg | 0–0.639 | 手机录制的汽车关门声，未标注具体车型 |
| [car-pass.mp3](../public/audio/field/car-pass.mp3) | Joseph SARDIN · [Acceleration Aston Martin](https://bigsoundbank.com/acceleration-aston-martin-s0600.html) | [0600.ogg](https://bigsoundbank.com/UPLOAD/ogg/0600.ogg?v=d) | 0–5.69 | 阿斯顿·马丁户外加速录音，仅用于路边偶尔有汽车经过的声响 |

以上录音用于通用氛围与交互。未将录制地点标成深圳，也未将过车声当作玩家所驾车型的引擎采样。道路、鸟鸣、地铁、购买和车门进入环境通道，经过的汽车引擎进入引擎通道。玩家驾驶的电机与发动机音档按实际转速和油门混合，来源见上文。

剪辑包括立体声左右平均到单声道、滤去低频干扰、裁切、调整增益、施加短淡入淡出或等功率环接，最后转成 32 kHz 单声道 MP3。文件共 344,574 字节。运行时从本站按需加载，不访问原作者网站。浏览器未收到玩家手势时不会因环境音效启动声音设备或请求录音。

### 公开剪辑的 SHA-256

| 文件 | SHA-256 |
| --- | --- |
| road.mp3 | `9e4742ed20b689cc4edc6621e399c11f5177a7761450fc23a5c55614497ed552` |
| birds.mp3 | `c0e6fc82545721f2d8f620c9c5c25210b3f434c03d688c1bc02d9d78507c5038` |
| metro.mp3 | `d80dd3db905e8251514f7e32963d846b8bfbffb527df548f14b0b655043b7bcb` |
| purchase.mp3 | `b79e8ddd10919533bb86e4ead1dcef7b83df613229dee5137424ec5a75289db9` |
| car-door.mp3 | `c407a03c5c703760b87e953ab3cdfb39f61f49c45c4160710416e19b08f173a6` |
| car-pass.mp3 | `83ebc89f1aa02ac670464c924c3ce879b9640eecc4ae3fb15a932771c8d59198` |

在项目根目录执行 `node --test --test-concurrency=1 src/audio/field/field.test.mjs` 可离线核对文件名、内容、总大小、首次手势、切换场景、静音与缓存行为。

### 另两段汽车交互实录

以下两件作品的 Freesound 发布页均标明 [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/)。两段剪辑均取自 Freesound 提供的高质量 MP3 预览，表中分别记录了预览和发行文件的校验值。作者在 BMW 120d 车内录制了启动声，游戏中仅用于通用点火反馈。

| 发布文件 | 原作者与原始作品 | 采用的预览 | 来源片段（秒） | 游戏用途 |
| --- | --- | --- | --- | --- |
| [car-horn.mp3](../public/audio/field/car-horn.mp3) | DeVern · [Car Horn Honk.wav](https://freesound.org/people/DeVern/sounds/349922/) | [349922_2866779-hq.mp3](https://cdn.freesound.org/previews/349/349922_2866779-hq.mp3) | 0–0.360 | 静止车辆第一声短鸣，供电动与燃油四轮汽车共用 |
| [car-start.mp3](../public/audio/field/car-start.mp3) | GiocoSound · [SFX_Car_Engine_Inside_Start.wav](https://freesound.org/people/GiocoSound/sounds/401554/) | [401554_5820033-hq.mp3](https://cdn.freesound.org/previews/401/401554_5820033-hq.mp3) | 0.050–1.060 | 车内录制的一次机械启动，供燃油四轮汽车点火使用 |

两段声音都按左右等权混为单声道，经 FFmpeg 编码为 32 kHz、64 kbps MP3。鸣笛仅取第一声，95 Hz 高通、10 kHz 低通，衰减 2.5 dB，首尾淡化 6 和 95 毫秒。点火使用 38 Hz 高通，1.8 kHz 处提升 2.5 dB，整体提升 13 dB，首尾淡化 12 和 175 毫秒。两段合计 12,384 字节，八段实录共 356,958 字节。

[车内音效](../src/audio/field/carCues.js) 在实际驾车时按需使用上述片段，沿用环境声播放器的可信手势、音量控制与缓存上限。鸣笛使用环境通道，尚未解码时立即使用合成短鸣。点火进入引擎通道，超过 300 毫秒未就绪便略过本次动作。关闭菜单或切回前台不会重新点火。

| 文件 | 发行 MP3 SHA-256 | Freesound 预览 SHA-256 |
| --- | --- | --- |
| car-horn.mp3 | `d5d74ad6ac30cabeff9b3a4a4992fd879fbdb03058d4fb6e88218eef8f93ac74` | `9c273b1dbabd7286e84ee3814c4219b3a36ad714714a1307371307a8eb56f5ba` |
| car-start.mp3 | `976da8b7417c941e988eb66bdc73c8cc7a683f028d626adcc21ad8406f833ba8` | `58a71177c330815c0a4b0a1aa1709b7c6f1b01ef9bd92022bdd2fcbb4a48c747` |

离线复核可运行 `node --test --test-concurrency=1 "src/audio/field/*.test.mjs" tools/review/release-audio.test.mjs`。

## 街坊普通话录音

陈启航的四句短回复使用 The Shtooka Project 的普通话词语录音。© 2006 Wei Gao, Vion Nicolas，按 [CC BY 2.0 FR](https://creativecommons.org/licenses/by/2.0/fr/) 提供。各原作页见下表。原录音作者未参与本游戏的角色设定。角色、台词选择与录音权利分开。

| 发行文件 | 原始作品 | 原件截取区间（秒） | 语速倍数 | 原件 SHA-256 |
| --- | --- | --- | --- | --- |
| yes.mp3 | [Zh-hǎo.ogg · 好](https://commons.wikimedia.org/wiki/File:Zh-h%C7%8Eo.ogg) | 0.09–0.94 | 1.03 | `d490fdc48559f2f374622cf1caecfccae38d5968ace53391db5866d589a4fcc3` |
| okay.mp3 | [Zh-méiguānxi.ogg · 没关系](https://commons.wikimedia.org/wiki/File:Zh-m%C3%A9igu%C4%81nxi.ogg) | 0.27–1.755 | 1.12 | `b611951f1a200e1ff6ec7371452af60ce6cd07ad3603db27b7470a3166bc4a43` |
| thanks.mp3 | [Zh-xièxie.ogg · 谢谢](https://commons.wikimedia.org/wiki/File:Zh-xi%C3%A8xie.ogg) | 0.34–1.255 | 1.055 | `92f681d7946c5082765ff93329125cad18fd8c42a910761907006895af99eca8` |
| bye.mp3 | [Zh-zàijiàn.ogg · 再见](https://commons.wikimedia.org/wiki/File:Zh-z%C3%A0iji%C3%A0n.ogg) | 0.11–0.915 | 1.035 | `566efa3c0eed67d24d77d4bb2060fc8b2358e280973a0173d073a8ea442b91a7` |

剪辑时去除起止处的静音和杂响，使用 85 Hz 高通、短淡入淡出、保留音调的变速和 −2 dB 增益，再编码为单声道 32 kHz、64 kbps MP3。四段共 33,792 字节，随街坊对话模块打包，播放器只在点朗读时创建。其他回复可以用本机的中文语音朗读。没有可用语音时保留文字。朗读不会上传内容。

| [游戏录音](../src/npc-lab/voices/) | 发行件 SHA-256 |
| --- | --- |
| yes.mp3 | `f84885344e268e02ce41c0e2639b7ebe27d88505f4937f2d90234b05b14e0893` |
| okay.mp3 | `c1658e6485add9a106fabbaad362650b56cb25676f561d54738976c3e894afef` |
| thanks.mp3 | `e70bdba7103e6572fc53bbdeac9b00b2473f2418cdc961f8376eb55d64594416` |
| bye.mp3 | `ef946bbdf9aaffc61c0d5aaab2dd4cac571043a8cee7becdac8a753e9c4c7e24` |
