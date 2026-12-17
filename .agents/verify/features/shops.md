# 门店购物、手持动作与手机

## Sub-features

麦当劳到店购买、奈雪手机下单、余额不足、扣费和账本、两种视角的手持动作、街景拍照与下载、离线联系人。入口见[商店](../../../src/sz3/hand/Shop.jsx)、[手持栏](../../../src/sz3/hand/PocketHud.jsx)和[游戏手机](../../../src/sz3/hand/Phone.jsx)。

## How to get to it (user POV)

1. 步行到麦当劳门前，等交互提示显示店名。按 E 或点触屏交互按钮，买第一项，查看收据并提袋。按 V 或点「视角」切到第一人称，再提一次。
2. 步行到奈雪门前，按 B 或在「游戏菜单」打开手机，点附近门店并买第一项。摇晃、喝一口，切换视角后再试，收起后重新拿出。回到手机查收支，先预览自拍再拍街景，重拍并下载，最后打开「联系朋友」查看离线对话。
3. 余额低于商品标价时再打开奈雪。确认购买按钮禁用，关闭商店后余额不变，手上没有新物品。

## Driving it with Playwright

构建后运行 `npm run verify -- shops desktop`。触屏分别把末项换成 `portrait`、`landscape`、`tablet`。Issue 表单选 `shops` 和对应视口，按实际情况填写步骤。运行器执行仓库内置的[三段操作](../shopJourney.mjs)，不会执行报告里的指令。

核对 `.hand-shop[open]` 的 `#shop-name`，操作 `.hand-row button` 首项，等 `.hand-receipt` 和 `.hand-actions[data-using=""]`。两次 200 元起步的测试分别扣 22 元、18 元。核对 `.phone-money` 的余额、物品动作与触屏按钮是否重叠，检查 `.phone-shot` 可解码且下载成功。最后一段用 12 元测试拒付。

查看 `inbox/verification/shops-desktop-*/state.json` 的 `timeline` 和 `evidence`，按编号打开同目录 JPG。交互失败可定位到 `shops-burger-order`、`shops-ledger`、`shops-download` 等步骤。成功应为 `outcome=passed`、`step=complete` 且 `faults=[]`。

## Gotchas

三段操作在隔离的 `opensz-save-v1:qa-cloud` 中分别重置位置与余额，保持独立于 `verify -- all` 的六项串联。桌面键鼠和模拟触屏都有覆盖，仍需人工复查画面遮挡和真机手感。脚本只看离线联系人，不启用外部对话服务。

仅排查一段时可用 `npm run test:shops -- portrait tea`，末项可用 `burger`、`tea` 或 `poor`，省略时运行三段。该命令沿用 `SHOP_PROOF` 指定的截图目录。需要标准步骤记录和独立证据目录时用 `verify -- shops`。
