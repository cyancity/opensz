# OpenSZ mod workshop and community creations

[中文](MODS.md) · [Build a three-stop walk](workshop/README.en.md) · [Contributing](../CONTRIBUTING.en.md) · [Assets and licenses](OPEN_ASSETS.md)

Open 游戏菜单 (Game menu) on the streets of Futian. The workshop needs no account. Use the Chinese labels below to find the controls. Several tools accept JSON, each with its own format.

| Goal | Where to open it | When it takes effect |
| --- | --- | --- |
| Try a car, place scenery or follow a route | 模组工坊 → 导入 JSON (API 1) | 允许并试玩 starts one street preview |
| Create a walk with activities | 模组工坊 → 漫游卡 → 导入漫游卡 (API 2) | Install the card, then start or resume it under 创意路线 |
| Share a four-plot rooftop | 天台 MOD → 朋友试摆 | Select changes by hand and choose 应用布局 to change the current character’s layout |
| View local models | 天台 MOD → 车型展览 → 更多车辆操作 → 启用本地 MOD | Selecting GLB files loads them for this showroom session |
| Share a city script | 脚本 → 脚本代码 | 模拟约一天 runs a simulation. 开始挂机 gives the script control of the character |

## Test your own files offline

Use the **latest Node 24 patch** from the project root on Windows, macOS or Linux. The first command needs only Node and the source tree to check scene and walk imports. The second needs project dependencies already installed to check showroom bundles and sample routes. Both use repository examples and in-memory data by default. No `inbox/` is required.

```sh
node --v8-pool-size=1 --test --test-concurrency=1 docs/workshop/offline.test.mjs
node --v8-pool-size=1 --test --test-concurrency=1 docs/workshop/exhibit.test.mjs
```

**Try your own files.** Create `inbox/` if needed. Use regular files and directories without symlinks or junctions. Choose either test independently.

- For a scene, copy [garden.json](../src/mods/examples/garden.json) to `inbox/demo.json` and use `1:demo.json`. For a walk, use [west-beat.json](workshop/west-beat.json) and `2:demo.json`. Use UTF-8 JSON up to 128 KiB.
- Put 1–9 self-contained GLBs (≤24 MiB each) directly in `inbox/tide-demo/`. Optional files are `pack.json` (≤16 KiB, ≤48 MiB including models) and `roof.json` (separate ≤32 KiB). To generate a sample, create `inbox/` first, then run `node docs/workshop/showcar.mjs inbox/tide-demo` to write a new subfolder.

Use names without paths. Stick to ASCII letters, digits, hyphens and underscores. JSON filenames can also contain dots.

**Windows PowerShell**

```powershell
$env:OPENSZ_WORK = '1:demo.json'
node --v8-pool-size=1 --test --test-concurrency=1 docs/workshop/offline.test.mjs
Remove-Item Env:OPENSZ_WORK

$env:OPENSZ_EXHIBIT = 'tide-demo'
node --v8-pool-size=1 --test --test-concurrency=1 docs/workshop/exhibit.test.mjs
Remove-Item Env:OPENSZ_EXHIBIT
```

**macOS / Linux (Bash, Zsh)**

```sh
OPENSZ_WORK=1:demo.json node --v8-pool-size=1 --test --test-concurrency=1 docs/workshop/offline.test.mjs
OPENSZ_EXHIBIT=tide-demo node --v8-pool-size=1 --test --test-concurrency=1 docs/workshop/exhibit.test.mjs
```

Look for a passing test named after the variable, a count summary and exit code 0. With dependencies installed, run `node docs/workshop/check.mjs 2 inbox/demo.json` to check your walk’s stops. Use `1` for reserved vehicle slots in a scene. Expect an empty `issues` list. Tests run offline without writing saves or rendering models. Verify access, parking and visuals in the game. Remove local paths and private data before sharing output.

## What you can customize

| Goal | What the file controls | Limits |
| --- | --- | --- |
| Street scenery and routes · API 1 | Combine four shapes, set position, size, color and orientation, and visit points in order | No new roads, collisions, usable seats, branching or rewards. A bench is a [visual prop](../src/mods/Preview.jsx) |
| Street cars · API 1 | Choose a [public model slot](../src/mods/session.js), title and paint | No mesh import, acceleration or damage settings, or ownership grants. `custom-1` through `custom-4` are reserved |
| Characters and activities · API 2 | Require a [wheel gesture](../src/sz3/avatar/gestures.js), check-in, photo or companion at a fixed stop | No new rigs, animations, outfits, NPC dialogue or callbacks. Use 我的 → 定制外观 separately for appearance |
| Personal rooftop · `sz3-roof` v1 | Arrange built-in modules on four plots and exchange suggestions | No arbitrary buildings, asset transfers or live co-editing |
| Showroom · `roof-layout` v1 | Supply geometry, display slots and signs alongside a static GLB | No standalone deck installation, plot edits or street driving |

**Agree on the importer and coordinates first.** To demonstrate clapping beside a bench, make two exercises. Place a bench and walk up to it in API 1. Stop the preview, then try a clap stop at fixed Futian coordinates in API 2. The bench disappears when the preview ends. A shared filename or `id` cannot link the two works.

## API 1 · Import, preview and stop

| Action | Phone or tablet | Desktop |
| --- | --- | --- |
| Choose a sample | Tap 使用示例 and open 选择示例 | Click 使用示例 and select with the mouse or arrow keys |
| Save a copy | Tap 下载示例 or 下载作品 and check Downloads or the system file manager | Click the download button to save `id.json` |
| Import | Tap 导入 JSON and pick one file in the system picker | Click 导入 JSON and select one local file |
| Review and play | Check permissions, counts and plan. Choose a car (试驾) and route (路线) when available. Tap 允许并试玩, then 上车 near the car | Make the same choices, click 允许并试玩 and press F near the car |
| Stop | Tap the 试玩 status strip on the street, then 停用预览 | Click the same strip and select 停用预览 |

Portrait and landscape use the same controls. Scroll the middle pane on narrow screens. The plan shows the starting arrow facing up and a dashed line for the selected route. It only draws the work’s contents. Start in an open area. Objects and stops can overlap roads or buildings. The car needs a nearby free space. Move and retry if none is available.

1. **Try once.** Importing and downloading leave the work uninstalled and inactive. Each start requires consent. Only one API 1 preview runs at a time. Park and get out before starting, switching or stopping. Closing the workshop leaves the preview running. Stop it or reload to end it. During a driving restriction, select 仅试玩非车辆内容 for a mixed work. A vehicle-only work must wait.
2. **Keep a copy.** Choose 安装到本机, check the title, ID and permissions, then select 同意并安装. After reloading, choose the work under 已安装 and select 允许并试玩 again. Installation grants no play permission.
3. **Update or keep both.** For changed content with the same `id`, choose 替换安装, compare old and new permissions and select 同意并替换. Cancel to keep the library unchanged. Give the new file a different `id` to retain both. If another tab changes the list, reselect and review the work. Replacing or removing the active ID here also stops its preview.
4. **Uninstall.** Select the work under 已安装 and choose 移除 → 确认移除. Downloads and the main save remain intact. Stopping alone keeps the installed copy.

### Editable examples

| Work | Contents |
| --- | --- |
| [深圳湾晚风 · Shenzhen Bay Breeze](../src/mods/demo-mod.json) | Original compatibility sample with one car, a tree, a bench, a gold tower and a two-stop route |
| [福田晨读角 · Futian Reading Corner](../src/mods/examples/garden.json) | Two benches, two books and a three-stop walk using only scenery and mission permissions |
| [海湾光廊 · Bay Light Gallery](../src/mods/examples/port.json) | Three colored gates, two car choices and two routes using all three permissions |

The last two original JSON files may be adapted and redistributed under [MIT-0](../src/mods/examples/LICENSE.txt). That grant covers only those two data files. Downloads contain declarative data only. They exclude car models, photos and other local assets.

### Permissions and minimal files

Save each JSON block as a separate file. API 1 requires `api: 1`, `id`, `title` and `permissions`. Omitted content arrays default to empty. Declare exactly one permission per nonempty array. Missing, duplicate and unused grants fail validation. The workshop rejects an empty work even if the base schema accepts it. Include every item field shown in the examples.

| Permission | Array | Limit and behavior |
| --- | --- | --- |
| `vehicles` (试驾车辆) | `vehicles` | Up to 8 choices, one car at a time. Each car needs a unique `id` within the work. Use `coupe`, `sedan` or `suv` from the public catalog. Reserved slots `custom-1` through `custom-4` pass the schema but fail when selected for a trial |
| `scene` (摆放场景) | `objects` | Up to 128 objects. Use `box`, `bench`, `tree` or `tower` for `kind`. Instanced decorations leave public road collisions unchanged |
| `missions` (本地任务) | `missions` | Up to 8 routes, one selected. Each has a `title` and 1–16 `steps`. Follow the ring and status strip. Each step advances at a distance under 2.8 m, with no main-game mission reward |

**One car.** Use `#RRGGBB` for both `paint` and object `color`.

```json
{
  "api": 1, "id": "sea-car", "title": "Sea ride",
  "permissions": ["vehicles"],
  "vehicles": [{"id":"blue","title":"Blue","model":"coupe","paint":"#4285AD"}]
}
```

**One bench.** The origin is underfoot when the trial starts. X points right, Y up and −Z forward along the initial view. Distances are in meters. The local ground offset `y` ranges from −50 to 150. Width `w` and depth `d` range from 0.05 to 40, height `h` from 0.05 to 100 and `yaw` from −2π to 2π radians.

```json
{
  "api": 1, "id": "rest-stop", "title": "Rest stop",
  "permissions": ["scene"],
  "objects": [{"kind":"bench","x":2,"y":0,"z":-5,"w":2,"h":1,"d":0.6,"color":"#B78562","yaw":0}]
}
```

**One stop.** To combine this route and the bench, keep one set of top-level fields, include both arrays and set `permissions` to `["scene","missions"]`.

```json
{
  "api": 1, "id": "short-walk", "title": "Short walk",
  "permissions": ["missions"],
  "missions": [{"title":"Walk","steps":[{"x":0,"z":-6,"text":"Go forward"}]}]
}
```

**Test the combined work.** Find open space with about 9 m clear ahead. Check the plan for a bench ahead on your right and a stop straight ahead. Walk about 6 m forward and look for 体验完成. The check uses horizontal distance. Writing “sit” in the instructions adds no action check. Space consecutive stops more than 5.6 m apart to avoid overlapping their arrival zones. Try removing the `missions` grant while keeping the route. Import should fail.

### Checks shared by both workshop formats

- Pick one UTF-8 `.json` file. The file and compact normalized JSON must each fit within 128 KiB. Walk cards also check that the byte count matches the reported file size. Use plain JSON for the correct version. Unknown fields, unsupported versions, missing required fields, `null` arrays, numeric strings and out-of-range values fail. Both `x` and `z` must be finite numbers between −500 and 500 meters.
- IDs are 1–32 characters. Start with an ASCII letter, then use ASCII letters, digits, underscores or hyphens. Avoid reserved prototype names. Titles allow 48 JavaScript string units and step `text` allows 120. Include at least one Han character, ASCII letter or digit. Internal spaces and `,!?，。！？、·《》【】_-` are allowed. Avoid leading or trailing spaces and ASCII periods.
- IDs and text are screened for possible URLs, contact details, script markers and long digit sequences. Use short sentences. Cards have additional word and punctuation checks. On failure, check the importer, field path and permissions, then add fields back to a minimal example one at a time. See the [API 1 schema](../src/mods/modSchema.js), [library](../src/mods/library.js) and [API 2 schema](../src/mods/activities/schema.js).
- Neither format can execute code, make network requests, read other files or directly access the wallet, chat, main missions or saves. The game handles consent, rendering and completion checks. Ordinary gameplay can still save time and position as usual.

## API 2 · Walk cards

1. Open 漫游卡 and tap or click 查看站点 to inspect the stops. Try the built-in [Futian Station postcard walk](../src/mods/activities/futian.json) or use 导出示例 and change its `id`. The built-in `futian-postcard` is read-only. Keep your original files. Only the built-in card has an export button.
2. Choose 导入漫游卡, select a file, review the stops, coordinates and requirements, then choose 确认安装. Duplicate IDs cannot overwrite cards. Change the ID or first use 卸载 → 确认卸载. Uninstalling interrupts the corresponding walk and clears its progress. Installing leaves it inactive.
3. Stop any API 1 preview to enable 去创意路线. Use that shortcut or 手机 → 城市漫游 → 创意路线. Select a card and route. Starting (开始漫游) or resuming (继续漫游) authorizes the game for this run to check in-game position, gestures, shutter results and companion poses.
4. Follow the street arrow on foot. Get within less than 2.8 m on a clear, level path. On desktop press E to interact and Y to choose a gesture. On touch use 交互 and 动作. For photos use the shutter in 手机 → 拍照. If blocked, get out of the vehicle, finish work, stop navigation or wait for traffic and pedestrians to clear. Tasks and places take priority on the interaction key.
5. Open the street hint for details. 回到街头 returns to the current walk. 暂存退出 pauses it and keeps progress. To switch routes, finish the current one or pause and choose 放弃进度，换条路线 → 确认放弃进度.

**One check-in.** Coordinates are relative to the fixed Futian Station spawn, with X east and Z south, independent of view direction. API 1 route and step limits apply, with at least one route. The only required grants are `missions` and `activities`. Cards reject `vehicles`, `objects` and other extra fields.

```json
{
  "api": 2, "id": "east-walk", "title": "East walk",
  "permissions": ["missions","activities"],
  "missions": [{"title":"East","steps":[{"x":10,"z":0,"text":"Check in"}]}],
  "activities": [{"mission":0,"step":0,"template":"checkIn"}]
}
```

Include 1–16 entries in `activities`. Use valid zero-based integers for `mission` and `step`. Bind each stop at most once. Unbound stops advance on arrival. Each row below can replace the first element of `activities` above. Adjust `text` to match.

| Example binding | What counts at the stop |
| --- | --- |
| `{"mission":0,"step":0,"template":"checkIn"}` | Interact manually. No parameters |
| `{"mission":0,"step":0,"template":"gesture","gesture":"wave"}` | Perform the required `gesture` manually. Idle animations and camera poses do not count |
| `{"mission":0,"step":0,"template":"photo"}` | Capture a new in-game photo successfully. A selfie gesture alone cannot trigger the shutter |
| `{"mission":0,"step":0,"template":"companion","solo":"heart"}` | Face an upright street companion 0.8–2 m away with a clear path and interact, or perform the mandatory `solo` alternative |
| `{"mission":0,"step":0,"template":"wavePair","solo":"wave"}` | Paired waving is unavailable. Only the solo action works. Omitting `solo` passes the schema but prevents the route from starting |

Both `gesture` and `solo` use these IDs. Editing `text` alone changes only the prompt.

| Wheel label | ID | Wheel label | ID |
| --- | --- | --- | --- |
| 挥手 | `wave` | 跳舞 | `dance` |
| 点赞 | `like` | 打电话 | `call` |
| 比心 | `heart` | 伸懒腰 | `stretch` |
| 鼓掌 | `clap` | 蹲下 | `crouch` |
| 自拍 | `selfie` | 坐下 | `sit` |

Unknown templates, extra parameters, invalid indices and duplicate bindings fail. An installed card may still fail the [route check](../src/mods/activities/ui/route.js) for an unsafe stop or a `checkIn` overlapping a place interaction. Move the indicated stop and update the card before retrying.

**When a stop counts.** Wait for the action prompt, choose the gesture manually and stay in range until it starts playing. Holding the interaction key cannot repeat check-ins. For `photo` stay in range through shutter press and capture. Encoding must succeed. For `companion` face an [online player on the street](../src/mods/activities/ui/peers.js). Both players should be on foot and upright. NPCs do not qualify. When alone, use `solo`. The idle action `browse` fails gesture validation.

### Local storage and upgrades

| Data | Scope and recovery |
| --- | --- |
| API 1 library `opensz-mod-library-v1` | Shared across characters in the same browser and origin. Up to 24 works and 512 KiB for the serialized library. Import, installation, restoration and startup all validate the data. Only the work returns, without grants, car instances, progress or origin. A damaged or incompatible library is preserved. Invalid or duplicate entries are skipped with a warning and cleaned up on the next change. One-off trials work without storage |
| API 2 shelf `opensz-walk-shelf-v2` | Per character. Up to 24 installed cards plus the built-in one, with a 512 KiB shelf limit. On damage the original is preserved, writes pause and only the built-in and unambiguous valid cards appear. The example remains available without storage |
| Walk progress `opensz-walk-progress-v2` | One draft and the most recent completion per character. Progress excludes photos, companion data and grants. If progress storage is unavailable, new progress lasts only on the current page |
| Four plots and the latest eligible undo | [Per character](../src/cars/plot/trialSession.js). Export a suggestion before closing the draft. Showroom GLBs and sets last for the session only |
| [City scripts](../src/sz3/script/runtime.js) | Code and the automation flag are per character. Stop automation and back up the editor before trying someone else’s script |

**Check with two characters.** Use the same browser and origin. As A, install an API 1 work and a multi-stop card, complete one stop and pause. Under 游戏菜单 → 我的 → 本机角色 switch to a fresh character B. B should see the shared work, need fresh consent and have only the built-in card with no progress from A. Switch back to A and choose 继续漫游. **Removing the shared work as B also removes it for A.** Use test copies. [Local slots](../src/sz3/life/profiles.js) with the same name share progress. Slots provide no authentication.

Keep separate copies. Switching devices, browsers or sites, or clearing site data, can make local content unavailable. Avoid simultaneous edits in multiple tabs.

API 2 is for walks only. Changing `api` alone cannot upgrade an API 1 work. Extract its routes, recalculate stops relative to Futian Station, add bindings and grants, then import as a card. Existing API 1 works keep their original importer. The separate [progress converter](../src/mods/activities/schema.js) `upgradeActivitySave(input, work, mission = 0)` requires the same full normalized card and route index. It converts a leading run of completed v1 boolean `steps` into consecutive v2 `completed` indices starting at zero. Gaps, unsupported versions and changed content cannot inherit completion.

## Rooftop plots · Try a layout and merge by hand

At level 2, open 天台 MOD and expand the rooftop editor. Use 导出 MOD to back up the current layout. This standalone `.roof.json` proposal has an 8,192-byte limit.

```json
{
  "format": "sz3-roof", "version": 1,
  "layout": {"A":{"type":"garden","style":"jade","rotation":0}}
}
```

**A proposal describes the entire layout.** A, B, C and D are northwest, northeast, southwest and southeast. The example puts a garden in A. Omitted plots and `null` plots count as empty in the comparison. If you want only A, review 选中效果 before selecting any other changes.

- Choose `home`, `villa`, `studio`, `garden` or `parking` for `type`. Use each at most once and only one residence across both housing types. Choose `cedar`, `jade` or `sand` for `style`. Integer `rotation` values 0, 1, 2 and 3 face south, east, north and west respectively. Unknown plots, extra or repeated fields, wrong formats and unsupported versions fail.
- On touch, tap 朋友试摆 → 选择布局文件, or long-press to paste the full text and tap 查看差异. On desktop click to pick a file or paste with Ctrl / ⌘ + V. 导入布局 in the editor also opens comparison. Choose 仅试摆 or 用我的布局试摆 to select plots and modules, swap, recolor and rotate. Drafts can try unowned modules without unlocking them or changing the saved layout.
- Choose 复制建议 and long-press to copy or press Ctrl / ⌘ + C. Alternatively use 导出建议. The file contains only layout data. Choose 对比我的天台 and switch between 完整建议 (full proposal) and 选中效果 (selected result). Select groups by hand. Moves, swaps, chains of moves and linked housing replacements stay together. Groups requiring locked or unowned modules cannot be applied. Unselected plots stay as they were.
- 应用布局 writes the selected result to the current character. Recompare or reload if the state has changed. When available, 撤回试摆 undoes only the latest applied layout, leaving assets, balance and tasks intact. Further edits invalidate the old undo record. With limited storage, changes or undo may last only on this page. See [proposal checks](../src/cars/plot/proposal.js) and [undo rules](../src/cars/plot/proposalHistory.js).

**Try a partial merge.** Suppose you have a garden in B and parking in D, with A and C empty. Import the example above. Select only A、B 一起调整. Leave the group that clears D unchecked. In 选中效果 verify that A has the garden, B is empty and D still has parking. To suggest a different finish, choose 仅试摆, set the garden to warm sand facing east (`sand`, `1`), export and cancel. Use the draft window for suggestions. Recoloring, rotating and purchasing in the regular editor affect your own rooftop directly.

## Showroom · Local GLB models and scenery

Open 天台 MOD → 车型展览 → 更多车辆操作 → 启用本地 MOD. Alternatively, open 出行 → 天台咖啡 and choose 启用本地 MOD on the public terrace. Use desktop multi-select or the system picker’s multiple selection on touch. Select all required files together. One valid `car.glb` is enough. Drag to rotate. On desktop, zoom with the wheel and switch cars with the arrow keys. Choose 关闭本地 MOD or leave the exhibition to end the preview. Files stay in memory for this session. They are never uploaded or installed, cannot replace street cars and cannot populate `custom-*` slots.

**Optional `pack.json`.** Select it with `car.glb`. The manifest may be up to 16 KiB. Map `cars` one-to-one to files. Each `id` must match `[a-z][a-z0-9_-]{0,47}` and its filename must be exactly `id.glb`. Optional fields are `title`, `brand`, `variant`, `parts` (restricted text up to 72 characters each), `color` and `dims` (length, width, height, wheelbase and rear axle position in millimeters).

```json
{"version":1,"cars":[{"id":"car"}]}
```

**Optional `roof.json`.** Select one with the GLB files, up to 32 KiB. It cannot be used alone or as a four-plot proposal. Keep every field. The selected car occupies the center. Each `slots` row places [another car](../src/cars/vehicleStream.js) using X and Z in meters and yaw in radians. This example leaves one space to the side. Use `[]` for a single car. The limits for slots, boxes, discs, rings, pools and signs are 12, 256, 8, 12, 16 and 4 respectively. Use only the materials, coordinates and dimensions accepted by the [scene parser](../src/cars/roofLayout.js).

```json
{
  "kind":"roof-layout", "version":1, "slots":[[7,0,0]],
  "lift":null, "panel":null, "boxes":[], "pools":[], "signs":[],
  "discs":[["stone",0,0.042,0,3,0.084,3]],
  "rings":[["gold",2.9,0.03,0.085]]
}
```

**Try the stone plinth with a gold rim.** A disc takes material, center X/Y/Z, top radius, height and bottom radius. A ring is centered at the origin and takes material, outer radius, width and elevation. Width must be smaller than radius. Model with +Z forward and +Y up. Generate a [sample car](workshop/showcar.mjs). Keep its `tide.glb` and `pack.json`, replace a copy of its `roof.json` with the example above and reselect all three. Expect a single gold rim in place of the double ring.

The [vehicle pack validator](../src/cars/privateVehicles.js) applies these limits.

- Select 1–9 uniquely named, self-contained static GLB 2.0 models. Each may be up to 24 MiB. Models and `pack.json` together may be up to 48 MiB. The separate `roof.json` limit applies independently. External resources, data URIs, scripts, unlisted extensions, skins, animations and cameras are rejected.
- Use one scene and one buffer per GLB, with a JSON chunk up to 2 MiB. Limits are 1,024 nodes, 512 draw primitives and 500,000 triangles. Use triangle meshes without morph targets or sparse accessors.
- Embed up to 32 PNG/JPEG images, at most 4,096 pixels per side and 16,777,216 pixels in total. Models need a positive extent on every axis. After scaling to vehicle length, width must be below 2.8 m and height below 2.7 m.
- If you supply `dims`, use length 3000–6000, width 1200–2600 and height 900–2500. The rear axle position must lie strictly between negative half-length and zero. That position plus wheelbase must lie strictly between zero and half-length. If import fails, try one model first, then add the manifest and scene back separately.

## Community scripts

Share [city scripts](../src/sz3/script/README.md) as plain text using the game’s Chinese commands. Open 游戏菜单 → 脚本 and paste into 脚本代码 using the keyboard or a long press on touch. The editor saves text locally per character. Back up your draft first. Choosing an entry under 示例脚本 replaces the current code. Workshop JSON cannot carry or run these instructions.

```text
说 "早上好"
停止
```

This example says good morning and stops. Read the complete script before use. Choose 模拟约一天 to simulate about one day from the current state (target 1,440 game minutes). The simulated outcome leaves the character unchanged. Fix syntax errors at the indicated lines. Parse errors prevent startup. By default the interpreter waits until the next game day after 500 steps and exits an individual loop if it exceeds 1,000 iterations.

开始挂机 takes control of the character and can change position, time, status and balance. Use 暂停 (pause), 继续 (resume) or 停止 (stop). Closing the panel leaves automation running. A paused script may retain the offline flag. Choose 停止 to end it. To propose a built-in example, follow [examples.js](../src/sz3/script/examples.js) with `id`, `name`, `desc` and `code` for maintainer review and manual merging.

## Validation and contributions

Run the relevant lines one at a time from the project root with dependencies installed. They cover the guides and examples, API 1, walk cards, rooftop proposals, showroom assets and city scripts respectively. Check playability and visuals separately on real devices.

```sh
node --v8-pool-size=1 --test --test-concurrency=1 docs/workshop/manual.test.mjs docs/workshop/local.test.mjs src/mods/workshopExamples.test.mjs
node --v8-pool-size=1 --test --test-concurrency=1 src/mods/modSchema.test.mjs src/mods/library.test.mjs
node --v8-pool-size=1 --test --test-concurrency=1 src/mods/activities/schema.test.mjs src/mods/activities/progress.test.mjs src/mods/activities/shelf/shelf.test.mjs src/mods/activities/walk.test.mjs src/mods/activities/ui/walk.test.mjs
node --v8-pool-size=1 --test --test-concurrency=1 src/cars/plot/proposal.test.mjs src/cars/plot/proposalHistory.test.mjs
node --v8-pool-size=1 --test --test-concurrency=1 src/cars/privateVehicles.test.mjs src/cars/terrace.test.mjs
node --v8-pool-size=1 --test --test-concurrency=1 src/sz3/script/test.mjs
```

These commands run the repository’s test cases. To check new files in your own Node tests, observe the size limits above and call the matching entry point.

| Input | Check |
| --- | --- |
| API 1 file | [`readWorkFile(file)`](../src/mods/library.js) validates the import. [`prepareTrial(input, {consent, anchor, car, mission, findSpace})`](../src/mods/trial.js) also checks consent, origin, selections and parking |
| API 2 file | [`readWalkFile(file)`](../src/mods/activities/shelf/shelf.js) validates the import. Call [`routeIssue(work, mission)`](../src/mods/activities/ui/route.js) for each route. An empty string means static checks passed |
| Plot proposal | [`readProposal(text)`](../src/cars/plot/proposal.js) checks the proposal. Applying it also requires the character’s level and module checks |
| Showroom files | [`openRoofBundle(files, openPrivatePack)`](../src/cars/roofLayout.js) checks the bundle. Loading the model also checks actual dimensions |
| City script | [`parse(text)`](../src/sz3/script/parser.js) checks syntax. [`simulate(ast, startSnap, {gameMinutes: 1440})`](../src/sz3/script/simenv.js) runs with a test state |

### Submission checklist

- Include a minimal file, provenance, license, requested permissions, rejection examples, desktop and touch steps, how to stop or undo and any effects on older saves. Review text, models and screenshots by hand. Remove personal details, real plates, private conversations, secrets, local paths and unauthorized material. Automated filtering cannot replace review.
- Submit new roads and buildings as map data PRs. Follow the [map import conventions](../tools/cityTiles/README.md), using the existing WGS84 origin and 5 meters per world unit. Map maintainers regenerate terrain and tiles with `npm run assets:city` (overwrites generated files), then run `node --test --test-concurrency=1 "tools/cityTiles/*.test.mjs"`. Include sources and licenses for the area, walking and driving checks along block edges, and near and distant screenshots.
- Propose new permissions, scripting syntax and economy rules in separate code PRs for maintainer review and manual merging. Breaking changes to fields or coordinate semantics need a new version, an explicit converter and regression tests with old samples. Keep the old parser and reject unknown versions.
