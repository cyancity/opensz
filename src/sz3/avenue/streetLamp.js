import { BoxGeometry, CylinderGeometry, PlaneGeometry } from 'three'
import { Y } from '../geo/surfaceLevels.js'

// 通用路灯与信号灯实例的局部原点均在 Y.paving。少量铺砖在路口被切断，
// 向下埋入最低地面 5 mm，保留原点以上的锥度、灯高、碰撞和镜臂净空。
export function streetPole(top, base, height, sides, open = false) {
  const buried = Y.paving - Y.ground + .001
  const foot = base + (base - top) * buried / height
  const pole = new CylinderGeometry(top, foot, height + buried, sides, 1, open)
  return pole.translate(0, (height - buried) / 2, 0)
}

export function streetLamp() {
  const pole = streetPole(.035, .055, 1.5, 4, true)
  const arm = new BoxGeometry(.06, .07, .62)
  const pitch = .16, center = .28, reach = .56
  arm.rotateX(-pitch)
  arm.translate(0, 1.5, center)

  // +Z 指向车行道。灯头顶面嵌入斜臂下沿，灯片紧贴灯罩底面外侧。
  const underside = 1.5 + (reach - center) * Math.tan(pitch) - .035 / Math.cos(pitch)
  const y = underside + .015 - .03
  const head = new BoxGeometry(.13, .06, .3)
  head.translate(0, y, reach)
  const glow = new PlaneGeometry(.115, .26)
  glow.rotateX(Math.PI / 2)
  glow.translate(0, y - .031, reach)
  return { pole, arm, head, glow }
}
