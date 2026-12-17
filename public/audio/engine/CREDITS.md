# OpenSZ 引擎声音来源

本说明覆盖公开版 `public/audio/engine/loops/` 下的 89 个 Ogg Vorbis 单声道文件。27 个由项目直接合成，56 个将经许可的录音与程序点火声混合，另 6 个由两段公开许可的电动车录音剪辑而成。音色用于区分车型，档案名不代表录音来源或厂商认证。

## 实录与许可

录音来自原作者发布的 Freesound 音频，输入为表中的高质量 MP3。声音制作没有从视频提取音轨。原作者没有为这些模拟车型背书。分发含 CC BY 录音的混音时，请保留作者、原作品、许可链接和下方改动说明。

| 原作及作者 | 许可 | 使用范围 | 输入 MP3 与 SHA-256 |
| --- | --- | --- | --- |
| [Sports Car Accelerating/Speeding Up Fast - Exhaust](https://freesound.org/people/EvanBoyerman/sounds/754775/) · © 2024 EvanBoyerman | [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) | 来自 3.2 L V6 排气声，改编为 Emira 的四个转速层，八个混音文件按 CC BY 4.0 提供 | [754775.mp3](https://cdn.freesound.org/previews/754/754775_6823432-hq.mp3) · `6bb2ac28ffb644be408ed5a04a889a752f01e25c7948a0e6b5698d4b03d7f48f` |
| [ferrari340america2.mp3](https://freesound.org/people/enginemusic/sounds/43483/) · © 2007 enginemusic | [CC BY 3.0](https://creativecommons.org/licenses/by/3.0/) | 340 America 的 V12 声音改编为 SVJ 和 Revuelto 两套独立循环。十六个混音文件均按 CC BY 3.0 提供 | [43483.mp3](https://cdn.freesound.org/previews/43/43483_462458-hq.mp3) · `99613b1bcd85cae1b84e661adcf7807797ef18604ad096d6a6644e008d36589a` |
| [Porsche.MP3](https://freesound.org/people/mmplisskin/sounds/90404/) · mmplisskin | [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/) | 992 GT3 和 964 水平对置六缸的机械声层，录音未注明具体车款 | [90404.mp3](https://cdn.freesound.org/previews/90/90404_1473497-hq.mp3) · `7bf857bc72131b3dfb0e8b3cd9d3793280f9fe11ed7752f0efe530f2272c2d8a` |
| [BMWM3_01.wav](https://freesound.org/people/ikbenraar/sounds/415276/) · © 2018 ikbenraar | [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) | M4 的机械声层，来自 M3，八个混音文件按 CC BY 4.0 提供 | [415276.mp3](https://cdn.freesound.org/previews/415/415276_754558-hq.mp3) · `e3c26e1448bc82b069777a6b23bc323d5a08b470cc3e3fdcd15f4a6dd0e38bbb` |
| [Car Engine Contact Recording-Mini Cooper S 2019_Gunning_it.wav](https://freesound.org/people/TheLittleCrow/sounds/669622/) · TheLittleCrow | [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/) | 城市两厢车的四缸机械声层，来自 MINI Cooper S | [669622.mp3](https://cdn.freesound.org/previews/669/669622_5672786-hq.mp3) · `fe89840499181282ecaf837201c81cf7cdcffacefa2af6f453d9c29b530f94c0` |
| [Acceleration of an electric car](https://freesound.org/people/justVova/sounds/761685/) · justVova | [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/) | Model S Plaid 加速声，用于两组电机声的低速、高速与低速提示层 | `761685.mp3` · `829df9ee2a528c982765c6955a6da60256b27c5806af28ca0359da194c94fe0b` |
| [Electric car start-up and drive away](https://freesound.org/people/evsecrets/sounds/324119/) · evsecrets | [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/) | 2011 Peugeot iOn 车内起步和行驶声，用作底噪 | `324119.mp3` · `daad27c1885234b731eaede9cfd40287247215dd17eae97fffbd6952f2fa2c33` |

制作内燃机音档时，选取不含人声的发动机声段，转为单声道，跟踪谐波，按曲轴转角重新采样。游戏的车型参数决定每个转速点的点火节奏。各档分别进行滤波、混合、循环交叉淡化、响度控制和编码。源文件的完整录音不随游戏分发。精确截取段和混合权重见[混音脚本](https://github.com/cyancity/opensz/blob/main/tools/mix_engine.py)。其余档案使用[本地合成器](https://github.com/cyancity/opensz/blob/main/tools/synth_engine.py)与[引擎参数](https://github.com/cyancity/opensz/blob/main/src/audio/engine/profiles.js)。

[电车混音脚本](https://github.com/cyancity/opensz/blob/main/tools/mix_electric.py)使用第一段的 0.14–1.23 和 2.36–4.86 秒、第二段的 20.8–24.9 和 26.2–35.8 秒。转为单声道后分频，按固定种子抽取短片段，用等功率交叉淡化制成循环。车内低速提示层随行驶渐强，再随车速上升衰减。两套电车配置采用不同滤波和混合权重，表现的是游戏内的动力差异。两套声音都含其他车型的录音。

## 音档清单

| 相对 `loops/` 的目录 | 内容 | 文件数 |
| --- | --- | --- |
| `fit-spoon`、`gt3-arrow`、`964-flat6`、`m4-f82`、`svj`、`revuelto`、`emira-v6` | 七套均结合实录与合成，每套含四个转速点的开油和收油循环 | 56 |
| `r1m-akra`、`s1000rr-akra`、`r6-akra` | 摩托车内燃机，沿用四段开油和收油结构 | 24 |
| `modely-ev`、`evija-ev` | 两段电机循环和低速行人提示音 | 6 |
| `pops` | 共用的三种回火短音效 | 3 |

程序按 `revHz` 数组下标寻找 `0_on.ogg`、`0_off.ogg` 等循环，电动档案使用 `run_0.ogg`、`run_1.ogg` 和 `avas.ogg`。数组中的数值是每分钟转速。播放时按当前转速交叉淡化，控制逻辑见 [EngineSound.js](https://github.com/cyancity/opensz/blob/main/src/audio/engine/EngineSound.js)。

Revuelto 档案只模拟混动系统中的 V12 内燃机。缸数和峰值功率转速取自[兰博基尼 Revuelto 规格表第 33 页](https://www.lamborghini.com/original/DAM/lamborghini/0_facelift_2025/model_details/revuelto/2026/brochure/03_05/Lamborghini_REVUELTO_DIGITAL_BROCHURE_EN_2026_WCAG.pdf#page=33)，未使用厂商音视频。四个转速点为 900、2,050、4,400 和 9,250 rpm。四冲程 V12 每转点火六次，对应点火基频 90、205、440 和 925 Hz。怠速、音色、换挡包络等由游戏调音决定。

## 混音发行件复核

内燃机各组按转速点从 0 到 3 排列，每个转速点按 on、off 排列。电动档案按 avas、run_0、run_1 排列。每组依次连接 Ogg 原始字节计算 SHA-256。使用 `node --test tools/review/release-audio.test.mjs` 复核。

| 目录 | 发行件 SHA-256 |
| --- | --- |
| emira-v6 | `f76f0f5f687d2bde01c41b48f471334191bfe9ec35ae13859e4ac92b4bd07e35` |
| revuelto | `ec3fe87d782ee2b5c71debdbdabd2247ba44ba4552b35d3291cd2b9e9950aaac` |
| svj | `3413246045084b5d6a8738dd3b0cc435708fa69d16e2809c633e207ae067541c` |
| m4-f82 | `b0016da901773ee8076e5cd3b80cf8f1c0eb2236af7196eb716c6f3edae1703d` |
| fit-spoon | `a12eedaf23780259b5029c910b9c1f54f610788a481bfd3353f159f97e9bee53` |
| gt3-arrow | `e4a7118767639435ca654b821e9c453724ec1a34c40eb8e976067078468c5de8` |
| 964-flat6 | `9ad79ac99554b45979a8a63deae2e3e47ee4370cbebc508813ee4cba39b7f355` |
| modely-ev | `5f4deaf5c7ddec993ac7628499ca02b41f6a71183169a6ac2a62fc6404199bb1` |
| evija-ev | `228f259d8c1f20b4c584d3080cba588d169546906d1a75ad57b97f42cd5f4106` |

## 从源码生成

需安装 Python 3、NumPy、Node.js 和支持 `libvorbis` 的 FFmpeg。Python 调用 Node.js 读取本仓库的参数，再通过本机 FFmpeg 编码和解码。采样率为 44.1 kHz，Vorbis 音质档为 4。已在 Python 3.14、NumPy 2.5、Node.js 26 和 FFmpeg 9.1 环境下验证。运行已构建的游戏无需安装合成工具。

在仓库根目录执行以下命令。第一条检查现有文件与车型的对应关系，第二条在临时目录合成并检查全部音档。两条命令都会保留现有文件。

```sh
node --test src/audio/engine/profiles.test.mjs
python tools/synth_engine.py --check
```

要复现七组内燃机混音和两组电车音档，把表中的七个 MP3 按表中数字文件名放到本机输入目录。下例将校验原始字节，输出到单独的空目录，便于试听后只替换核准的混音。不要提交原始 MP3。

```sh
python tools/mix_engine.py --inputs inbox/recordings --output inbox/mixed-loops
python tools/mix_electric.py --inputs inbox/recordings --output inbox/electric-loops
```

要生成单台车辆的纯合成版本，使用 `python tools/synth_engine.py --profile revuelto`，将 `revuelto` 替换为档案标识。此命令只替换该档循环，保留共用短音效。运行 `python tools/synth_engine.py` 会将所有档案及短音效重置成纯合成，包含上述九组实录制作的音档。请在独立副本里操作。

当前工具按档案和频段生成稳定的随机种子。历史音档的种子、数值库或编码器版本可能不同，重新生成的文件不保证逐字节一致。工具源码的许可见[仓库 LICENSE](https://github.com/cyancity/opensz/blob/main/LICENSE)。其他项目导入的录音、品牌标识及第三方素材需分别确认来源和许可。
