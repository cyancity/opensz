import { signalTime } from '../../avenue/trafficView.js'
import { CircleGeometry, Color, InstancedMesh, Matrix4, MeshBasicMaterial } from 'three'
import { signalPoles, fuhuaSignal } from './layout.js'

// 米制。灯面朝来车，按驾驶员视角将红、黄、绿沿灯箱局部 +X 从左向右排开。
export function signalLights() {
  const lenses = new InstancedMesh(new CircleGeometry(.204, 16),
    new MeshBasicMaterial({ toneMapped: false }), signalPoles.length * 3)
  const matrix = new Matrix4()
  signalPoles.forEach(({ x, z, dir }, i) => {
    for (let k = 0; k < 3; k++) {
      const lateral = (k - 1) * .66
      matrix.makeRotationY(-dir * Math.PI / 2)
      matrix.setPosition(x - dir * .153, 6.22, z - dir * 7.56 + dir * lateral)
      lenses.setMatrixAt(i * 3 + k, matrix)
    }
  })
  const colors = [new Color('#ff3824'), new Color('#ffc14e'), new Color('#29ffd3')]
  const unlit = new Color('#16232e'), states = []
  function update(time) {
    time=signalTime(time)
    for (let i = 0; i < signalPoles.length; i++) {
      const cue = fuhuaSignal(signalPoles[i].stop, time)
      if (cue === states[i]) continue
      states[i] = cue
      const lit = cue === 'red' ? 0 : cue === 'yellow' ? 1 : 2
      for (let k = 0; k < 3; k++) lenses.setColorAt(i * 3 + k, lit === k ? colors[k] : unlit)
      lenses.instanceColor.needsUpdate = true
    }
  }
  return { lenses, update }
}
