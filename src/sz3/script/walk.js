import { routeAround, routeClear } from '../collision/world.js'
import { setAutoMove, stopAutoMove } from './autopilot.js'

// 与在线驱动的可暂停计时器同频。只提交下一拍的意图，实际位置始终由玩家控制器更新。
export const WALK_MS = 100
const ARRIVAL = 0.18
const STALL_TICKS = 15
const MAX_RETRIES = 3

export function createWalk(target, routing = { routeAround, routeClear }) {
  let path, index, best, stalled
  let retries = 0, cooldown = 0, remaining = 0

  function replan() {
    path = null
    cooldown = 0
    // 恢复时可能离目的地更远，按新路线重新估算时间。
    remaining = 0
    retries = 0
  }

  function blocked() {
    stopAutoMove()
    path = null
    if (++retries > MAX_RETRIES) return { ok: false, reason: '走不到，被挡住了' }
    // 暂时受阻时先站定，避免每一拍都做一次全程寻路。
    cooldown = 4
  }

  function step(pos, run) {
    const [x, z] = pos
    if (Math.hypot(target[0] - x, target[1] - z) < ARRIVAL) {
      stopAutoMove()
      return { ok: true }
    }
    if (cooldown > 0) { cooldown--; return }
    if (!path) {
      path = routing.routeAround(x, z, ...target)
      if (!path?.length) return blocked()
      index = 0
      best = Infinity
      stalled = 0
      // 沿用原有的三倍跑步时间预算，按整条折线计程。暂停不耗时。
      if (!remaining) {
        let length = 0, from = pos
        for (const to of path) {
          length += Math.hypot(to[0] - from[0], to[1] - from[1])
          from = to
        }
        remaining = Math.ceil(Math.max(20, length / 2.2 * 3) * 1000 / WALK_MS)
      }
    }
    if (--remaining <= 0) {
      stopAutoMove()
      return { ok: false, reason: '走不到，导航超时' }
    }

    // 接近拐点时，只有从真实当前位置可以走通下一段才换向，防止斜切墙角。
    while (index + 1 < path.length &&
      Math.hypot(path[index][0] - x, path[index][1] - z) < ARRIVAL &&
      routing.routeClear(x, z, ...path[index + 1])) {
      index++
      best = Infinity
      stalled = 0
    }
    const [u, v] = path[index]
    const distance = Math.hypot(u - x, v - z)
    if (!routing.routeClear(x, z, u, v)) return blocked()
    if (distance < best - 0.03) {
      best = distance
      stalled = 0
    } else if (++stalled >= STALL_TICKS) return blocked()
    // 最后几步走路，减少低帧率下跑过拐点后反复折返。
    setAutoMove(u - x, v - z, run && distance > 0.45)
  }

  return { step, replan }
}
