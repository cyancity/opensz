import {CanvasTexture, LinearFilter, SRGBColorSpace} from 'three'
import {createFacePainter} from './cockpitFaces.js'

// 单张小纹理只服务车内固定仪表。速度取绝对值，方向由真实变速箱决定。
// 转速表按 50 rpm 分档，读数不变不重绘，不用定时器或 DOM 覆盖层。
export function readDials(v, out) {
  out.id = v.spec?.id
  out.kph = Math.round(Math.abs(v.speed || 0) * 3.6)
  out.gear = v.gear < 0 ? 'R' : !v.gear ? 'N' : v.spec?.electric ? 'D' : v.gear
  out.mode = typeof out.gear === 'number' ? (v.manual ? 'M' : 'D') + out.gear : out.gear
  out.rpm = Math.max(0, Math.round((v.engineRpm || 0) / 50) * 50)
  out.limit = v.spec?.redline || 8000
  out.electric = !!v.spec?.electric
  // 只采集表盘能显示的踏板精度，避免细微输入触发相同画面上传。
  const steps = out.id === 'gpt-964-rs' ? 50 : out.id === 'gpt-992-gt3' ? 12 : 0
  out.throttle = pedal(v.throttle,steps)
  out.brake = pedal(v.brake,steps)
  return out
}

function pedal(value, steps) {
  return steps && Math.round(Math.max(0, Math.min(value || 0, 1)) * steps) / steps
}

function unchanged(a, b) {
  return a.id === b.id && a.compact === b.compact && a.mode === b.mode &&
    a.kph === b.kph && a.rpm === b.rpm && a.limit === b.limit && a.electric === b.electric &&
    (a.compact || a.throttle === b.throttle && a.brake === b.brake)
}

export function createDials(canvas) {
  if (!canvas) return null
  canvas.width = 480
  canvas.height = 184
  const ctx = canvas.getContext('2d', {alpha:false})
  if (!ctx) return null
  const map = new CanvasTexture(canvas)
  map.generateMipmaps = false
  map.minFilter = map.magFilter = LinearFilter
  map.colorSpace = SRGBColorSpace
  const paint = createFacePainter(canvas, ctx)
  const period = 1 / 20
  let last = {}, next = {}, elapsed = 0
  function update(v, dt, compact = false) {
    compact = compact || !paint.vector
    // 切换表盘立即换底，其余帧保留采样余量，避免 30 fps 时退化到 15 Hz。
    if (last.id !== v.spec?.id || last.compact !== compact) {
      elapsed = 0
    } else {
      elapsed += dt || 0
      if (elapsed < period - 1e-8) return
      elapsed = Math.max(0,elapsed - Math.floor((elapsed + 1e-8)/period)*period)
    }
    readDials(v, next)
    next.compact = compact
    if (unchanged(next, last)) return
    paint.draw(next)
    map.needsUpdate = true
    const old = last
    last = next
    next = old
  }
  return {map, update}
}
