<h1 align="center">OpenSZ · Welcome to Shenzhen</h1>

<p align="center"><b>After work, take a lap around Futian. Chat with the locals, ride a shared bike down Shennan Boulevard, and find an empty lot to draw a figure eight.</b><br>
An open-source 3D city game for mobile and desktop browsers, drawn in an outlined cartoon style.<br><b>Early playtest, in active development.</b> The first neighborhood is central Futian. The interface is in Chinese.</p>

<p align="center">
  <a href="https://github.com/cyancity/opensz/actions/workflows/ci.yml"><img alt="Verify city" src="https://github.com/cyancity/opensz/actions/workflows/ci.yml/badge.svg?branch=main"></a>
  <a href="LICENSE"><img alt="Apache 2.0" src="https://img.shields.io/badge/code-Apache--2.0-15665d"></a>
  <a href="docs/OPEN_ASSETS.md"><img alt="OpenStreetMap · ODbL" src="https://img.shields.io/badge/map-OSM%20%2F%20ODbL-456397"></a>
</p>

<p align="center">
  <a href="https://cyancity.github.io/opensz/"><b>Play online</b></a>　·　<a href="#run-locally">Run locally</a>　·　<a href="README.md">简体中文</a>　·　<a href="https://github.com/cyancity/opensz/issues/new/choose">Report an issue</a>　·　<a href="docs/MODS.en.md">Modding</a>　·　<a href="CONTRIBUTING.en.md">Contribute</a>
</p>

<p align="center">
<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/images/hero-dark.png">
  <img src="docs/images/hero-light.png" width="860" alt="A white sports car slides sideways through a Futian intersection, front wheels counter-steered and tyre smoke trailing behind">
</picture>
</p>

## Play online

Open **[cyancity.github.io/opensz](https://cyancity.github.io/opensz/)** in a WebGL 2 browser on your phone or computer. No installation or account is needed. You step out of Futian Station onto Shennan Boulevard, and your save stays in that browser.

## Run locally

To change the code or run the game on your own machine, you need Node.js 24 and npm. The lockfile pins dependencies, and the repository includes map data and the base assets.

```sh
git clone https://github.com/cyancity/opensz.git
cd opensz
npm ci --ignore-scripts
npm run dev
```

Open the local URL printed in the terminal. To build a static site, run `npm run build`, then `npm run preview` to serve `dist/`.

## Things to do in Futian

<table>
<tr>
<td width="50%" valign="top">
<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/images/street-dark.png">
  <img src="docs/images/street-light.png" width="420" alt="Sidewalk outside Futian Station, with signs to Shennan Boulevard and Yitian Road, a taxi and a bus on the road">
</picture>
<p><b>Walk the street and talk to locals</b></p>
<p>WASD to walk, Shift to run. Walk up to a local and press <b>E</b> to talk, or press <b>L</b> to see who is nearby. Once you get along, choose 交朋友 (make friends) to play a short simulated QR-swap cutscene. Later, press E next to a friend and choose 在这里合影 to take a photo together.</p>
</td>
<td width="50%" valign="top">
<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/images/drift-dark.png">
  <img src="docs/images/drift-light.png" width="420" alt="Chase view of a sports car drifting through an intersection, with the four-step figure-eight key prompt and the speedometer below">
</picture>
<p><b>Drift in an empty lot</b></p>
<p>In a rear-wheel-drive car, lock M1 for a tight circle or M2 for a wide one, steer to full lock and tap W to hold a donut. Counter-steer to draw a figure eight. No handbrake needed. While you circle, a rhythm-game style prompt lines up the four inputs for the figure eight, so you can follow along. Handbrake turns, launch control and Shift throttle blips are there too.</p>
</td>
</tr>
</table>

<table>
<tr>
<td width="50%" valign="top">
<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/images/work-dark.png">
  <img src="docs/images/work-light.png" width="420" alt="The overtime coding job: a late-night desk illustration on the left and a log table of timed-out callbacks to flag on the right">
</picture>
<p><b>Work shifts, deliveries and errands</b></p>
<p>Press <b>J</b> for city errands. There are 8: greeting visitors at Futian Station, a convenience store morning shift, expo check-in, a street survey on Shennan Boulevard, testing a shop's mini app, product photos, an expo catalog and a season of visuals for a store chain. There are also shifts at Ping An Finance Center and the convention center, plus food delivery. Each job opens with a short cutscene, then a hands-on mini scene, and ends with a wrap-up card and your pay.</p>
</td>
<td width="50%" valign="top">
<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/images/map-dark.png">
  <img src="docs/images/map-light.png" width="420" alt="The Futian city map with banks, the stock exchange, bus stops and shared bike docks">
</picture>
<p><b>Check the map and take a detour</b></p>
<p>Press <b>M</b> for the map and middle-click to mark a place. Close it and press N to start or stop walking directions. Shared bikes wait by the road: F to get on, W to pedal, hold <b>W+C</b> for a wheelie. Or press H to call a car and drive yourself.</p>
</td>
</tr>
</table>

<table>
<tr>
<td width="50%" valign="top">
<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/images/roof-dark.png">
  <img src="docs/images/roof-light.png" width="420" alt="Top-down view of the Futian rooftop split into plots A to D, with a level-up hint on the right">
</picture>
<p><b>Catch the breeze on the roof</b></p>
<p>Click 天台 MOD in the top bar to go up. The roof is split into plots A to D. At Lv.2 you can build a home, open a studio or park your own car there, and the layout is saved locally. The top bar also switches to the viewing deck, a city tour and the car showroom.</p>
</td>
<td width="50%" valign="top">
<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/images/workshop-dark.png">
  <img src="docs/images/workshop-light.png" width="420" alt="The sample mod 深圳湾晚风 in the mod workshop, with a test car and route to pick and the allow-and-try button at the bottom right">
</picture>
<p><b>Install mods from the workshop</b></p>
<p>Open the mod workshop, check the permissions, then choose 允许并试玩 (allow and try). Choose 停用预览 to restore the original scene. You can import JSON on phone or desktop, or design your own walk card.</p>
</td>
</tr>
</table>

## Play on a phone

<p align="center">
<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/images/touch-dark.png">
  <img src="docs/images/touch-light.png" width="480" alt="Landscape touch controls with a thumbstick at the bottom left and jump and action buttons at the bottom right">
</picture>
</p>

Phones and tablets work in both orientations. Use the bottom-left stick to walk and push it to the edge to run. Tap 交互 to talk to a local, and hold 抬轮 on a bike for a wheelie. Driving has a one-hand assist layout and a two-thumb layout. The two-thumb layout can lock gears for drifting.

| Action | Keyboard and mouse | Phone or tablet |
| --- | --- | --- |
| Walk, run, jump | WASD to move, hold Shift to run, Space to jump | Drag the stick, push to the edge to run, tap 跳跃 |
| Talk, make friends | E talks to the nearest local, L shows who is nearby, K opens saved contacts | Tap a local or 交互, then 交朋友 → 模拟扫码 |
| Photos | Press E next to a friend and choose 在这里合影. B opens the phone camera, P enters photo mode | After making friends, tap 在这里合影. Menu → 手机 → 拍照 |
| Ride a shared bike | F to get on or off, W to pedal, A / D to steer, Space to brake, hold W+C for a wheelie | Tap 骑车, push up to pedal, hold 抬轮 for a wheelie |
| Drive | H to call a car, F to get in. W to accelerate, A / D to steer, S to brake and reverse, Space for the handbrake | Menu → 试驾跑车, walk up and tap 上车. Steer on the left, pedals on the right |
| Drift | In a RWD car on open ground, lock M1 or M2, steer to full lock and tap W to circle, counter-steer for a figure eight. Follow the four-step prompt on screen | In two-thumb mode, lock first or second gear, steer to full lock and tap the throttle |
| Gears, launch | ↑ / ↓ to shift, ↓ in first locks M1. Stopped, hold W+S for 2 seconds, release S to launch | Tap 自动 to lock a gear, − / + to shift. Hold throttle and brake for 2 seconds, release the brake to launch |
| Take a job | J opens city errands, E at the marker | Menu → 城市委托, tap 交互 at the marker |
| Map, directions | M for the map, middle-click to mark, N to start or stop directions | Tap the minimap, pick a place → 步行去这里 |
| Settings, help | O for settings, Tab for every control | Menu → 设置 → 操作 to change the stick and handedness |

## A few minutes after work

Press **B** or choose 手机 → 城市漫游 in the menu. Play on your own or let a friend nearby suggest a choice with a gesture. Times exclude travel.

| Start here | Choose this story | Your part |
| --- | --- | --- |
| Futian Station · 2–5 min | 下一班车来之前 | Walk to a bus shelter and cut a 12-second sound postcard. |
| Wongtee Plaza, south entrance · 3–6 min | 给换乘的人留一只手 | Wrap a bouquet so a commuter has one hand free to check the route. |
| Convention and Exhibition Center, north plaza · 4–8 min | 散场后还演一场 | Put on a shadow play with two pieces of cardboard and a lamp. |

## Bring a friend

Press **Shift+K** or choose 手机 → 联系朋友 → 一起逛深圳. Choose 生成双人邀请 and send the link privately. Your friend opens it, chooses 接受并生成回执 and sends back the reply code. Paste it into your page and choose 确认连线. Try the same network first. On separate networks, both players can opt into 尝试跨网络连接. Some networks still block direct connections.

Once connected, meet on a bench for tea, or stop the car and press I to invite your friend into the passenger seat to watch the drive through your camera. See the [two-player guide](docs/TOGETHER.en.md).

## Help improve a street

- [Report a bug or suggest a feature](https://github.com/cyancity/opensz/issues/new/choose). Include your device, location, direction and steps. Provide a source for map corrections. Keep raw feedback files, address bars and conversations private, and share only redacted copies of images.
- [Build a mod](docs/MODS.en.md). API 1 supports vehicle styling, props and routes. API 2 adds walks with actions. Imported mods cannot execute external scripts. Try the [Futian reading corner](src/mods/examples/garden.json) or [make a three-stop walk](docs/workshop/README.en.md).
- [Contribute code](CONTRIBUTING.en.md). Run `npm run test:all`, `npm run review`, `npm run build` and `npm run audit:release`. [Player checks](.agents/verify/SKILL.md) cover desktop, both phone orientations and tablets.

```mermaid
flowchart LR
  A[Keyboard, mouse and touch] --> B[Walking, cycling, driving and errands]
  B --> C[Three.js outlined cartoon streets]
  D[Map and nearby district tiles] --> C
  E[Approved local mods] --> C
  B --> F[Browser save]
```

## Data, privacy and licensing

Your current browser stores characters, balances, local memories and mods. Currency has no real-world value. Photos capture only the game canvas, and the simulated QR swap does not use your camera. Direct peers may learn each other’s network address, so send invitations and reply codes to trusted friends only. Locals reply on your device by default. Enabling an AI provider sends conversation context to that provider. See [optional services and privacy](docs/COMMUNITY.md) and [security reporting](SECURITY.md).

Source code is licensed under [Apache-2.0](LICENSE). Map data © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright), available under [ODbL 1.0](https://opendatacommons.org/licenses/odbl/1-0/). See the [asset notes](docs/OPEN_ASSETS.md) for models, textures, audio and third-party components. Thanks to the map contributors and the open-source community.

This is an independent game. Businesses, car models and place names describe the setting and do not imply any official partnership. Scale, store locations and prices are simplified. Do not use the game for real navigation or purchases.
