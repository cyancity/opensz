// 驾驶模式共享状态（契约见 CONTRACT.md）。
// 注意：vehicle 对象每帧就地 mutate，不要放进 React state；渲染层用 useFrame 直读。
export const drive = {
  active: false,            // 当前是否驾驶模式（boot.js 设置）
  bicycle: false,           // 单车沿用步行区坐标，切换时 emitDrive
  mode: 'walk',             // 'walk' | 'drive'
  player: { pos: { x: 0, y: 0, z: 8 }, yaw: Math.PI, speed: 0, pose: 'stand', sittingOn: null, visible: true },
  vehicle: null,            // 当前驾驶的 vehicle state 或 null
  vehicles: [],             // 场景中所有 vehicle state
  photoActive: false,
  carView: 'near',          // 当前汽车取景 'near' | 'far' | 'seat'，下车复位
  motoFirstPerson: true,    // 摩托镜头第一/第三人称（DriveCamera 的 V 键切换写入；Player 据此隐藏骑车小人）
}

const listeners = new Set()
export function onDrive(fn) { listeners.add(fn); return () => listeners.delete(fn) }
export function emitDrive() { for (const fn of listeners) fn(drive) }

// 调试钩子：浏览器控制台直接查 window.__drive（多模块实例环境下的唯一事实源）
if (import.meta.env?.DEV && typeof window !== 'undefined') window.__drive = drive
