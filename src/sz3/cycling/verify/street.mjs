import assert from 'node:assert/strict'
import { drive } from '../../../drive/store.js'
import { streetCars } from '../../avenue/streetFleet.js'
import { eyeHeight } from '../../avatar/appearance.js'
import { gesturePose } from '../../avatar/gestures.js'
import { motion } from '../../contact.js'
import { doors } from '../../motoring/access.js'
import { takeDoorInput } from '../../motoring/useDriver.js'
import { createWalker } from '../../movement/walker.js'
import { sz, getState } from '../../store.js'
import { rider } from '../session.js'
import { withInput } from './inputHost.mjs'

export { sz, motion, rider, getState }
const owned = getState().carId
const fleet = streetCars(owned).map(({ model, kind, x, z, yaw }) => ({
  model, state: { id: model.id, kind, x: x * 5, z: z * 5, yaw, condition: 100 },
}))

// 每条路线只设置初始步行位置。与场景相同，先消费车辆输入，再由
// createWalker 调用骑行控制器，包含真实街道碰撞、停放选点和交互扫描。
export function street(start, yaw, run, hz = 30) {
  const current = () => [sz, motion, rider, drive, getState(), gesturePose]
  const saved = current().map(o => ({ ...o }))
  const cam = { current: yaw }, pitch = { current: 0 }
  const walker = createWalker(), eye = eyeHeight(getState().appearance)
  const dt = 1 / hz
  let elapsed = 0
  function tick(count = 1) {
    for (let i = 0; i < count; i++) {
      elapsed += 1000 * dt
      const bicycle = drive.bicycle || sz.nearVehicleState?.kind === 'bicycle'
      const hit = takeDoorInput(getState(), drive.mode === 'drive' && !!drive.vehicle, motion, bicycle)
      doors(fleet, owned, hit, elapsed)
      const frame = walker.step(dt, cam, pitch, eye)
      assert.ok(frame && !!frame.cycling === rider.active && !!drive.bicycle === rider.active,
        '车门与步行控制器状态不同步')
      sz.moving = !frame.still
      sz.stepFloor = frame.surface
      sz.stepPitch = pitch.current
      walker.scanNearby(dt)
      assert.ok([...sz.pos, frame.surface, rider.speed, rider.distance].every(Number.isFinite),
        '骑行位置、速度或里程无效')
    }
  }
  try {
    sz.pos = [...start]
    assert.ok(fleet.length, '未加载街道车辆')
    drive.vehicles = fleet.map(v => v.state)
    return withInput(walker.moves, cam, pitch, io => {
      try {
        return run({ ...io, tick, hz })
      } finally {
        walker.dispose()
      }
    })
  } finally {
    current().forEach((obj, i) => {
      for (const k of Object.keys(obj)) if (!Object.hasOwn(saved[i], k)) delete obj[k]
      Object.assign(obj, saved[i])
    })
  }
}
