// 游戏画布和 HUD 上的原生右键菜单一律拦截；但输入框、可编辑区，
// 以及设置面板、地图、街坊聊天等弹层（dialog / [role="dialog"]）里放行，
// 玩家可以正常右键粘贴和打开菜单。地图画布自己绑定了 contextmenu，
// 放行后仍会由它处理右键标点，不受这里影响。
const exempt = 'input,textarea,select,[contenteditable]:not([contenteditable=false]),dialog,[role="dialog"]'
export function allowNativeMenu(target) {
  return !!target?.closest?.(exempt)
}
