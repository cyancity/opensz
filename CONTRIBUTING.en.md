# Contributing to 来了就是深圳人

[中文](CONTRIBUTING.md) · [Choose a report type](https://github.com/cyancity/opensz/issues/new/choose) · [Report a security concern privately](SECURITY.md#english)

This browser game is in early development, with the current focus on central Futian, Shenzhen. Local knowledge, a phone playtest or a clear description of an intermittent bug can all help. You can give feedback without installing development tools.

## Start with one moment in play

Search [existing issues](https://github.com/cyancity/opensz/issues) first. If someone has already reported the same problem, add your device details, reproduction frequency or another observation. Chinese and English are both welcome.

| What you noticed | Where to start | What helps |
| --- | --- | --- |
| A control fails or the game freezes | [Bug report](https://github.com/cyancity/opensz/issues/new?template=bug.yml) | Starting point, keys or taps, actual and expected results, version or date, device and browser |
| A junction, entrance or level is wrong | [Geography correction](https://github.com/cyancity/opensz/issues/new?template=geography.yml) | Public landmark, direction, what is on site, observation date and optional links to public sources |
| You want a different experience or feature | [Idea](https://github.com/cyancity/opensz/issues/new?template=idea.yml) | Who needs it, the smallest useful change and one way to try it |
| Possible exposure of credentials, conversations or saves, or a permission bypass | [Security report](SECURITY.md#english) | Explain the impact in private and keep details off public pages |

For example, a pin disappearing when you reopen the map is a bug. Placing the exhibition center's north entrance on the wrong side of Fuhua 3rd Road is a geography issue. Saving favorite destinations is an idea.

**The game does not upload or publish feedback by default.** You can remove the screenshot preview. Keep downloaded feedback JSON on your device. If the site offers feedback submission, you must give consent and click 发送给维护者 (Send to maintainers). If you also choose a public ticket category, only the category and reference number are published.

**GitHub issues, comments and PRs show your account and content publicly.** 公开报错 (Report a bug) opens GitHub without your draft or screenshot. A fresh, redacted text description is enough. Use an in-game landmark and a fictional character.

- Never upload raw feedback files, uncropped screenshots or recordings, complete saves, personal vehicle packs or full network logs. Omit full game URLs, direct connection invites, reply codes, network addresses, private chats, credentials and personal information.
- Attachments are optional. Share only redacted copies you have reviewed. Crop images and videos to the relevant area. Remove address bars, notifications, account names, faces, plates and location metadata.

## What happens next

- Bugs start with reproduction. Keep the title prefix and form headings. The available scripted checks cover `tasks`, `map`, `drive`, `mod`, `privacy`, `roof` and `shops`. Choose `other` for anything else and give enough detail for a person to check.
- A passing check can miss a device-specific issue. A browser that failed to start is different from a completed playtest. After adding details, ask an authorized maintainer to comment `/verify` on its own in the original bug discussion to request a rerun.
- People review map sources, directions and changes on the ground. Ideas stay open for discussion with players and maintainers. Automated checks do not close proposals or merge code. The project maintainers set the scope and priorities and decide when to close issues or merge changes.

## Work locally

Fork the [GitHub repository](https://github.com/cyancity/opensz) and branch from the latest `main`. Use Node.js 24, preferably version 24.2 or later in that series. From the project root, run the following commands.

```sh
npm ci --ignore-scripts
npm run dev
```

Use the address printed by the development server. The default street view is [127.0.0.1:5173/?map=sz](http://127.0.0.1:5173/?map=sz). Use a temporary profile and fictional data. Keep the development server local.

Before opening a PR, run the relevant checks from the project root. Rebuild after code changes so the browser tests exercise your latest version.

```sh
npm test
npm run review
npm run build
npx playwright install chromium
npm run verify -- all
npm run verify -- shops
```

If Chrome is installed, skip the Chromium download and set `CITY_CHANNEL=chrome` in the same terminal. Use `$env:CITY_CHANNEL = "chrome"` in PowerShell or `export CITY_CHANNEL=chrome` in Bash.

- `npm test` runs project tests. `npm run review` blocks new cycles, new modules over the size or import limits, and regressions in existing findings.
- `npm run verify -- all` starts an isolated preview of the built `dist/` directory and runs the scripted flows in a desktop viewport by default. For a focused portrait check, run `npm run verify -- map portrait`. Viewport choices are `desktop`, `portrait`, `landscape` and `tablet`. These emulate browser viewports. Device heat and touch feel still need real hardware.
- Local results and screenshots go to `inbox/verification/`. Leave the directory out of commits. Share only relevant, redacted excerpts. If you cannot run a check, explain what is missing and what you did verify.

## Make changes easy to review

Keep each PR focused. Describe the player-facing problem, how to verify the change and what should stay the same. Link related discussions using `Refs #123` to keep them open for human review. Discuss large changes early, especially permissions, save formats, economic rules or new dependencies.

| Change | Useful evidence |
| --- | --- |
| UI or controls | Show the same action before and after. Include device and input method. For touch changes, check portrait and landscape. See the [playtest checklist in Chinese](docs/TEST_PLAY.md). |
| Playing together | Follow the [two-player guide](docs/TOGETHER.en.md). Specify direct play or a hosted room and describe what each player saw. Omit invites, reply codes, private messages and any photos without permission to share. |
| Map or building | Provide source, coordinate system, direction, floor and uncertainty. The map uses WGS84 and one game unit represents about five meters. Use the [tile guide in Chinese](tools/cityTiles/README.md) to check seams, walking, driving and near and distant views. After changing tile inputs, run `npm run assets:city` and `npm run test:tiles`. |
| Mods or saves | Follow the [mod guide](docs/MODS.en.md). Explain permissions, disabling the preview, compatibility with older saves and any effect on normal progress. Include a minimal example. |
| Visuals or performance | Hold the view, time, device, resolution and preset constant. Give before and after frame times, sample scope and resource changes. Label estimates separately. |

## Sources and licenses

Original code uses [Apache-2.0](LICENSE). Check that you have the right to contribute your code and assets under the applicable terms. Map data comes from [© OpenStreetMap contributors](https://www.openstreetmap.org/copyright) under the ODbL. Photos, models, audio, fonts and textures have their own licenses. See the [asset notes](docs/OPEN_ASSETS.md) and [engine audio credits](public/audio/engine/CREDITS.md), both in Chinese.

For third-party material, list the author, original link, license, modifications and required credits. For reference-only maps or photos, link to the original. Leave files with unclear redistribution rights out of the package.
