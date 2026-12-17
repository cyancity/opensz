import { getPedestrians, personRadius, placeQAPedestrian } from '../avatar/crowdMotion.js'
import { impactVehicle, wearFor } from '../carCondition.js'
import { isRestricted } from '../order/law.js'
import { placeRedLight } from './redLight.js'

// Choose a dose using the production loss curve. Use real time and respect
// nextDamage, including any cooldown left by an actual collision.
function dose(points) {
  let speed = 0
  for (let i = 1; i <= 400; i++) {
    const loss = wearFor(i / 10)
    if (loss > points) break
    if (loss) speed = i / 10
    if (loss === points) break
  }
  if (!speed) throw new Error('没有匹配的车损剂量')
  return speed
}

export async function lowerCondition(remaining, current, pause, now = () => performance.now()) {
  if (![50, 30, 0].includes(remaining)) throw new RangeError('仅支持车况 50、30、0')
  const v = current()
  const deadline = now() + 10000
  for (;;) {
    if (current() !== v) throw new Error('驾驶车辆已变更')
    if (!Number.isInteger(v.condition) || v.condition > 100 || v.condition < remaining)
      throw new RangeError('车况无效或已越过目标值')
    if (v.condition === remaining) return remaining
    const time = now()
    const delay = (v.nextDamage ?? 0) - time
    if (time >= deadline || time + delay > deadline) throw new Error('等待车损冷却超时')
    if (delay > 0) {
      await pause(Math.ceil(delay))
      continue
    }
    if (!impactVehicle(v, dose(v.condition - remaining), time)) throw new Error('车损未生效')
  }
}

// Vehicle state is in metres. Crowd centres and road elevation are in u.
export function pedestrianTarget(v, gapM = .6) {
  const length = v.spec?.length
  if (!(length > 0) || ![length, v.x, v.z, v.yaw, v.groundY].every(Number.isFinite))
    throw new Error('车辆尺寸或位置不可用')
  // Match the selected model's bumper, including compact hatchbacks.
  const offset = length / 10 + personRadius + gapM / 5
  return {
    x: v.x / 5 + Math.sin(v.yaw) * offset,
    z: v.z / 5 + Math.cos(v.yaw) * offset,
    y: v.groundY, yaw: v.yaw + Math.PI, holdMs: 4000,
  }
}

export function fixtures({ qa, drive, getState, set, check, pause }) {
  let busy = false, seed = 0
  function ready() {
    check()
    if (!qa.read().ready || isRestricted(getState())) throw new Error('街景未就绪或操作已锁定')
  }
  function current() {
    ready()
    const v = drive.vehicle
    if (drive.mode !== 'drive' || !v?.driving || v.paused || !drive.vehicles.includes(v))
      throw new Error('当前没有可操作的驾驶车辆')
    return v
  }
  async function run(task) {
    if (busy) throw new Error('正在布景')
    ready()
    busy = true
    try { return await task() } finally { busy = false }
  }
  async function board() {
    ready()
    await qa.place({ kind: 'car', spot: 'eastbound', seed: seed++ })
    return current()
  }
  async function stage() {
    // Reuse cityQa's traffic/solid preflight and normal boarding path.
    const v = await board()
    const before = getState().minute
    const deadline = performance.now() + 3000
    // Let the crowd catch up after a teleport. Set 10:00 just after a clock
    // tick so the next store update cannot race the first snapshot.
    while (getState().minute === before || !getPedestrians().length) {
      if (performance.now() >= deadline) throw new Error('等待游戏时钟或行人超时')
      await pause(32)
      check()
    }
    if (current() !== v || v.kind !== 'car' || Math.hypot(v.speed, v.vx, v.vz) > .02)
      throw new Error('试驾车未停稳')
    // The hatch travels about 0.41 m during a full game minute from rest.
    // Keep a real 10 cm gap so the first keypress can cross it within 10:00.
    const target = pedestrianTarget(v, .10)
    const person = placeQAPedestrian(target)
    if (!person || !getPedestrians().some(p => p.id === person.id && p.generation === person.generation &&
      Math.hypot(p.x - target.x, p.z - target.z) < .001)) throw new Error('无法放置真实行人')
    set({ day: 1, minute: 600 })
    return true
  }
  return {
    damage: remaining => run(() => lowerCondition(remaining, current, pause)),
    placePedestrian: () => run(stage),
    placeRedLight: () => run(() => placeRedLight({ drive, getState, set, pause, check, qa, current, board })),
  }
}
