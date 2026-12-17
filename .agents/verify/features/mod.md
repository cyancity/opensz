# OpenSZ 模组工坊

## Sub-features

- 在街景中选取内置示例「深圳湾晚风」「福田晨读角」「海湾光廊」，查看平面图、车型、路线和实际请求的权限。
- 通过浏览器下载 JSON，用系统文件选择器导入本地作品。选取文件只校验和展示内容。
- 允许单次试玩、查看任务状态和停用。安装、替换、移除各有独立确认。刷新可找回已安装作品，每次试玩都要重新授权。
- 入口在 `src/sz3/CityDock.jsx` 和 `src/sz3/StreetGame.jsx`。界面见 `src/mods/Workshop.jsx`、`WorkPlan.jsx`、`workshop.css`。数据检查与保存见 `src/mods/modSchema.js`、`library.js`。试驾和场景预览见 `src/mods/trial.js`、`session.js`、`Preview.jsx`。格式说明见 `docs/MODS.md`。

## How to get to it (user POV)

1. 进入福田街景，等待加载界面消失。下车后打开「游戏菜单 → 模组工坊」。
2. 点「使用示例 → 允许并试玩」。街景出现「试玩」状态条。点状态条，再点「停用预览」，回到街面。此步骤不应安装作品。
3. 再开工坊，选择「福田晨读角」，点「下载示例」。点「导入 JSON」，从系统文件选择器选取刚才下载的文件。确认只列出「摆放场景」「本地任务」。
4. 点「安装到本机」，核对编号和权限后点「同意并安装」。关闭并刷新。确认街景没有试玩状态条，再开「已安装」，应找到该作品。
5. 点「允许并试玩」，状态条应出现「福田晨读角」。停用后作品仍在。点「移除 → 确认移除」，干净测试环境应显示「还没有安装作品」。任务进度和正式资产保持原值。

## Driving it with Playwright

在 OpenSZ 仓库根目录运行以下命令。先构建再验证，确保检查的是本次改动。

```sh
npm run build
npm run verify -- mod portrait
```

- 竖屏为 390 × 844。横屏、平板、电脑可将 `portrait` 换成 `landscape`、`tablet`、`desktop`。确认页面无横向溢出，文件选择、确认、停用和关闭按钮都可见、可点。
- [验证流程](../journey.mjs) 中的 `mod()` 负责完整操作。等 `.sz-entry` 隐藏后点名称为「游戏菜单」的按钮，再点 `[data-tool="mod"]`。对话框用 `dialog.mod-lab[open]` 定位，按钮优先用 `getByRole('button', {name, exact:true})`，避免把「移除」和「确认移除」混在一起。
- 作品选择器是 `lab.getByLabel('作品',{exact:true})`。切到 `sz-garden-reading`，先注册 `page.waitForEvent('download')`，再点「下载示例」。应得到 `sz-garden-reading.json`。用下载流构造内存文件，通过 `lab.locator('input[type=file]').setInputFiles(...)` 导回。核对标题「福田晨读角」和「下载作品」按钮。只测试本次下载内容，避免读取个人文件。
- 试玩后看 `.mod-status`。安装确认后、刷新后、停用后、移除后都应看不到它。刷新后再次选中作品时，选择器的值应为 `sz-garden-reading`，不能只检查列表非空。
- [验证器](../run.mjs) 将证据写入 `inbox/verification/mod-portrait-*/state.json`，同目录含带序号的街景及操作前后 JPG。检查 `outcome` 为 `passed`、`step` 为 `complete`、`faults` 为空。以 `timeline` 复核刷新和二次授权，按 `evidence` 查看 `mod-play`、`mod-stop`、`mod-install`、`mod-library`、`mod-confirm-remove` 的前后画面。失败时先看 `step`、`category` 和失败截图。
- 纯数据回归可运行 `node --test --test-concurrency=1 src/mods/modSchema.test.mjs src/mods/library.test.mjs`。检查恶意字段、版本、权限、容量、替换和正式存档隔离。

## Gotchas

- 公开版作品库键为 `opensz-mod-library-v1`。只保存经校验的声明式数据，不存启动许可、试驾状态或任务进度。使用全新隔离浏览器上下文，避免清理玩家存档。浏览器禁止本机存储时仍能单次试玩。
- 文件上限为 128 KiB，使用 UTF-8 和 API 1。权限只允许 `scene`、`vehicles`、`missions`，且必须与内容一致。不执行脚本，不联网，不读取私人车模。非法文件应显示错误且不应出现可用的安装或试玩按钮。
- 同一编号但不同内容会要求「替换安装 → 同意并替换」。选择取消应保留原作。安装时只授权本机保存。正在驾驶时先停车下车，试驾还需要周围有空车位。
- 正式任务比对须检查任务编号与进度、钱包、已购资产。游戏时钟和位置可以自然变化。单独运行 `mod` 时未必有已展开的在途任务，串联场景可用 `npm run verify -- all portrait` 补查。
- 若 `outcome` 为 `infrastructure`，先看浏览器启动、WebGL、资源加载和截图证据。不可把环境故障记为工坊验证通过。
