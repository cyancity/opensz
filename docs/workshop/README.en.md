# Make a three-stop walk in Futian

[中文](README.md) · [Full capability and field reference](../MODS.en.md)

Save the **raw** [Street Beat card](west-beat.json) as `west-beat.json`. Keep the JSON extension. You can play this 46 m sidewalk route solo without photos or purchases. The Chinese labels below match the game controls.

## Play it, then change one stop

1. In Futian, open 游戏菜单 → 模组工坊 → 漫游卡 → 导入漫游卡. Choose the file, expand 查看站点, review the three stops and tap 确认安装. Installation saves the card for this local character.
2. Use 去创意路线 or 手机 → 城市漫游 → 创意路线. Choose 福田站的街边节拍 → 向西走三拍. 开始漫游 starts the walk and 继续漫游 resumes it. Either authorizes the game to check in-game position, gestures, shutter results and companion poses for this run.
3. Follow the arrow west from the station spawn. Stop less than 2.8 m from each target on clear pavement. Press E to interact and Y for the gesture wheel, or tap 交互 and 动作 on touch.

| Stop | Metres from spawn `[x,z]` | Expected result |
| --- | --- | --- |
| 1 | `[-33,-1.3]` | Check in manually. The indicator advances from 1/3 to 2/3 |
| 2 | `[-39.5,-0.4]` | Choose 鼓掌 (clap) to reach 3/3. Early, idle and photo poses do not count |
| 3 | `[-46,1]` | Choose 跳舞 (dance). Look for 上次走完 under 创意路线 |

**Remix the second stop.** Copy the file, change `id` to `west-heart` and give the copy a distinct title. Set `missions[0].steps[1].text` to `停下来，向深南大道比心` (make a heart). Change `activities[1].gesture` from `clap` to `heart`. Save as UTF-8 JSON and import again. At stop two, clapping should leave you at 2/3. Choose 比心 to advance. Both `mission` and `step` start at zero. Each stop takes at most one binding.

**Pause or switch.** Open the street progress indicator and choose 暂存退出. Each character keeps one draft and the latest completion. Resume manually after reload. Finish the current route or explicitly discard its draft before switching. Keep your source file. 卸载 → 确认卸载 clears the card and associated records.

## Ask a friend to test

Share the original file, API version, starting point, expected gestures, source and license. Leave out saves and links containing character parameters. Use a test character and repeat in portrait and landscape.

| Try this on touch | Check the result |
| --- | --- |
| Pick the card in Files, expand the stops, scroll down and choose 取消 | Installed count stays unchanged. If the picker hides the file, check for a saved web page or a `.json.txt` suffix |
| Pick again, confirm installation, return to the street and reopen 漫游卡 | The card is listed and inactive. If 去创意路线 is disabled, stop the API 1 preview on the works tab |
| Start and tap 交互 at stop one. At 2/3 pause, reload and resume | Stop two is current. At the stop choose 挥手 (wave) first. It should stay at 2/3. Clap on the original or make a heart on the remix to reach 3/3 |
| Dance at stop three and check 创意路线. Remove the test card when done | The completion appears, then clears on uninstall. The downloaded file remains |

Report orientation, stop number, exact prompt and steps to reproduce. For a missed gesture, close open panels, stand still and let traffic pass. **Tap** 动作 in range. A long press switches to slide and lean controls. Tap 返回 to go back. See the [two-character check](../MODS.en.md) for storage tests.

## Choose the right importer

| Work | What to declare | How to try it |
| --- | --- | --- |
| API 2 walk | Only `missions` and `activities`. Fixed Futian Station origin, +X east, +Z south | Use the card above. Give a copy of the [built-in postcard](../../src/mods/activities/futian.json) a new ID. Paired waving is unavailable. A `wavePair` stop needs `solo` to start |
| API 1 street preview | Match `objects` to `scene`, `missions` to `missions` and `vehicles` to `vehicles`. Grant only populated sections. +X right and −Z forward from the viewpoint at startup | Use 模组工坊 → 导入 JSON with [Reading Corner](../../src/mods/examples/garden.json) or [Light Port](../../src/mods/examples/port.json). In an open area choose 允许并试玩. Get out before 停用预览 |
| Showroom and rooftop | Optional `pack.json` and `roof.json` v1 with static GLB files. Four-plot proposals use `sz3-roof` v1 | Try the sample below. Showroom imports stay in memory. Use 朋友试摆 for plot suggestions and inspect selected changes before applying |
| City script | Separate [plain-text language](../../src/sz3/script/README.md). Both workshop APIs reject scripts and rewards | Back up the editor. 游戏菜单 → 脚本 → 示例脚本 → 打工人日常 → 模拟约一天 simulates a day. 开始挂机 controls the character and can affect funds. Choose 停止 to end automation, even if you closed the panel |

## Check locally

Players can skip this section. For contributors, follow the [setup instructions](../../README.en.md) with a patched Node.js 24 and locked dependencies. Run from the project root.

```sh
node docs/workshop/check.mjs 2 docs/workshop/west-beat.json
node docs/workshop/check.mjs 1 src/mods/examples/port.json
node --v8-pool-size=1 --test --test-concurrency=1 src/mods/workshopExamples.test.mjs docs/workshop/local.test.mjs docs/workshop/manual.test.mjs
npm run dev -- --host 127.0.0.1
```

Replace the file argument with your own path. The [checker](check.mjs) uses the game importers. `routes` lists stop counts. Empty `issues` means the static checks passed. It flags reserved car slots, the built-in card ID, unsafe stops and check-ins overlapping place interactions. It cannot inspect installed IDs or guarantee a clear path between stops. The last command starts a local preview for a full walk.

### Repaint a street car

Copy Light Port. Set `id` to `mint-port` and edit `vehicles[0]` to use title `薄荷绿` and paint `#29B893`. Import the copy, review the three permissions, choose the first car and start. Check the color and route, park, exit and stop the preview. Now set that car’s `model` to `custom-1`. The checker should flag a reserved slot. Selecting it prevents startup. Restore `sedan` before sharing. For scenery and routes alone remove both the `vehicles` array and its grant.

### Try the showroom without a model

Run `node docs/workshop/showcar.mjs tide-demo`. The [generator](showcar.mjs) creates a new directory and refuses to overwrite an existing one. Under 天台 MOD → 车型展览 → 更多车辆操作 → 启用本地 MOD select `tide.glb`, `pack.json` and `roof.json` together. Drag to inspect the wheels and double rim. Choose 关闭本地 MOD to finish. If a mobile picker lacks multi-select, choose only the GLB for a default stand. A deck alone requires a model. Author with +Z forward and +Y up, manifest dimensions in millimetres and deck geometry in metres.

## Compatibility and submission

Walk cards require `api: 2`. To adapt an API 1 route, recalculate coordinates relative to Futian Station, add activity bindings and permissions, then use the walk card importer.

The progress file supports only `v: 1`. The draft and latest completion each have a separate `version`. Version 1 uses one boolean per stop in `steps`, with all completed stops at the start. Version 2 uses consecutive indices from zero in `completed`. The entire normalized card and route index must match. Reordering object keys is safe. For example, `[true,false,false]` becomes `[0]` and you resume manually at stop two.

Loading grants no permission and leaves the file untouched. An unknown version or damaged record triggers a warning and protects the entire file. New progress stays on this page only. The same protection applies if another page changes the file.

Both workshop APIs cap files at 128 KiB. New stops, coordinates or actions should get a new work ID. Progress stays with the original card. API 1 requires confirmation to replace an ID. API 2 rejects duplicates. Changing the API number alone cannot convert coordinates or grants.

Local tests use simulated input and storage, static approaches, [built-in scripts](../../src/sz3/script/examples.js) and an in-memory GLB. Check live traffic, visuals and file selection on devices separately. Submit a minimal example, expected acceptance and rejection, license, desktop and touch steps and a way to stop or undo. Remove identifying details, plates, messages, secrets and unlicensed assets. Original material here uses the [project license](../../LICENSE). The two linked street examples use [MIT-0](../../src/mods/examples/LICENSE.txt).
