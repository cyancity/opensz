// 城市脚本：挂机移动意图共享模块（无 React，纯可变单例）
//  Player.jsx 的 useFrame 每帧读这里：active 时玩家没按移动键就用 x/z 作为世界系移动方向。
//  脚本驱动（liveenv）通过 setAutoMove/stopAutoMove 喂方向，activate/deactivate 切换归属。
export const autopilot = {
  active: false,        // 脚本是否正在控制角色
  x: 0, z: 0,           // 世界系单位方向向量（xz 平面）
  run: true,            // 是否希望跑步（Player 还会按体力 > 5 二次把关）
  onTakeover: null,     // 玩家按键接管时回调（liveenv 注入：暂停脚本）
  teleportTo: null,     // [x,z] 待瞬移目标，Player 每帧检查并消费（睡觉回家用）
}

// 喂移动方向：自动归一化；零向量等价于站住
export function setAutoMove(x, z, run = true) {
  const len = Math.hypot(x, z)
  if (len < 1e-6) {
    autopilot.x = 0
    autopilot.z = 0
  } else {
    autopilot.x = x / len
    autopilot.z = z / len
  }
  autopilot.run = !!run
}

// 站住（不清 active，脚本仍持有控制权，玩家按键仍会触发接管）
export function stopAutoMove() {
  autopilot.x = 0
  autopilot.z = 0
}

// 脚本接管移动权；onTakeover 在玩家按移动键时触发一次
export function activateAuto(onTakeover) {
  autopilot.active = true
  autopilot.onTakeover = onTakeover || null
}

// 归还移动权（暂停/停止/结束时必须调）
export function deactivateAuto() {
  autopilot.active = false
  autopilot.x = 0
  autopilot.z = 0
  autopilot.onTakeover = null
}

// 请求瞬移：Player 每帧检查 teleportTo，写入 posRef 后清除
// （sz.pos 每帧被 posRef 覆盖，直接改 sz.pos 没用，必须走这里）
export function teleport(x, z) {
  autopilot.teleportTo = [x, z]
}
