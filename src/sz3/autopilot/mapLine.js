import { MAP_FONT } from '../mapBoundary/palette.js'

// 路口可能多次经过。按跟车器的剩余米数定位，不能按离车最近的点截断。
function nextPoint(points, progress) {
  let lo = 1, hi = points.length - 1
  while (lo < hi) {
    const mid = (lo + hi) >>> 1
    if (points[mid].s <= progress) lo = mid + 1
    else hi = mid
  }
  return lo
}

// 只跳过两端都在视口同一侧的线段，保留穿过屏幕的长段和重入处的断笔。
function outside(x, y, w, h) {
  return (x < -5 ? 1 : x > w+5 ? 2 : 0) | (y < -5 ? 4 : y > h+5 ? 8 : 0)
}

function trace(ctx, view, points, progress) {
  const {cx, cz, pxPerU, w, h} = view
  const first = nextPoint(points, progress)
  const a = points[first-1], b = points[first]
  const t = (progress-a.s) / (b.s-a.s)
  // s 是米，x/z 已是 u。仅在当前段插值，后面直接读取原始车道采样点。
  let x = (a.x+(b.x-a.x)*t-cx)*pxPerU + w/2
  let y = (a.z+(b.z-a.z)*t-cz)*pxPerU + h/2
  let mask = outside(x,y,w,h), pen = false, visible = false
  ctx.beginPath()
  for (let i = first; i < points.length; i++) {
    const p = points[i]
    const nx = (p.x-cx)*pxPerU + w/2
    const ny = (p.z-cz)*pxPerU + h/2
    const next = outside(nx,ny,w,h)
    if (mask & next) pen = false
    else {
      if (!pen) ctx.moveTo(x,y)
      ctx.lineTo(nx,ny)
      pen = visible = true
    }
    x = nx
    y = ny
    mask = next
  }
  return visible
}

function outline(ctx, color, width, ink) {
  ctx.strokeStyle = ink
  ctx.lineWidth = width + 3
  ctx.stroke()
  ctx.strokeStyle = color
  ctx.lineWidth = width
  ctx.stroke()
}

// 路线末点可能还在行车道。大图只标“终”，避开玩家、店铺和目标预留框。
const offsets = [[0,-42],[-36,-42],[36,-42],[-56,0],[56,0],[0,48]]
function stopMark(ctx, x, y, C, labels) {
  const radius = labels ? 13 : 9.5
  ctx.beginPath()
  ctx.arc(x,y,radius,0,Math.PI*2)
  outline(ctx,C.light,4,C.ink)
  if (!labels) return
  for (const [dx,dy] of offsets) {
    const px = x+dx, py = y+dy
    if (!labels.place(px,py,26,26)) continue
    const ratio = radius / Math.hypot(dx,dy)
    ctx.beginPath()
    ctx.moveTo(x+dx*ratio,y+dy*ratio)
    ctx.lineTo(px,py)
    outline(ctx,C.light,2,C.ink)
    ctx.beginPath()
    ctx.arc(px,py,10,0,Math.PI*2)
    ctx.fillStyle = C.ink
    ctx.fill()
    ctx.stroke()
    ctx.font = `bold 14px ${MAP_FONT}`
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.fillStyle = C.light
    ctx.fillText('终',px,py+.5)
    break
  }
}

// 方位虚线和行车实线共用同一判定，接管后立即恢复原目标。
export function pilotPath(pilot, status = pilot.snapshot()) {
  if (!Number.isFinite(status?.remaining)) return null
  const points = pilot.path()
  return points?.length >= 2 ? points : null
}

// 只在目标画布上绘制，不缓存行程，也不改变委托、手动落点或步行导航。
export function drawPilotLine(ctx, view, pilot, C, labels) {
  const status = pilot.snapshot()
  const points = pilotPath(pilot, status)
  if (!points) return
  const stop = points[points.length-1]
  const progress = Math.max(points[0].s, stop.s-status.remaining)
  ctx.save()
  ctx.lineCap = ctx.lineJoin = 'round'
  ctx.setLineDash([])
  if (progress < stop.s && trace(ctx,view,points,progress)) {
    outline(ctx,C.roof,labels ? 5.5 : 5,C.ink)
  }
  const x = (stop.x-view.cx)*view.pxPerU + view.w/2
  const y = (stop.z-view.cz)*view.pxPerU + view.h/2
  if (x >= 0 && x <= view.w && y >= 0 && y <= view.h) stopMark(ctx,x,y,C,labels)
  ctx.restore()
}
