import { bikeRevision, bikeStations } from '../cycling/pins.js'
import { formatDistance } from '../geo/scale.js'
import { MAP_FONT } from './palette.js'

export { bikeRevision }

const radius = 20
const offsets = [[0,0],[0,-32],[0,32],[-34,0],[34,0],[0,-44],[0,44],[-46,0],[46,0]]
const tau = 2 * Math.PI

// CSS 像素。只在牌面内画指向实车的尖角，避免引线穿过地标和玩家。
function drawBadge(ctx, pin, C) {
  const {x,y,dx,dy,count,parked} = pin
  ctx.save()
  ctx.translate(x,y)
  const disk = (cx,cy,r,color) => {
    ctx.beginPath()
    ctx.arc(cx,cy,r,0,tau)
    ctx.fillStyle = color
    ctx.fill()
    ctx.strokeStyle = C.ink
    ctx.lineWidth = 1.5
    ctx.stroke()
  }
  const color = parked ? C.light : C.leaf
  disk(0,0,13,color)
  if (dx || dy) {
    ctx.save()
    ctx.rotate(Math.atan2(-dy,-dx))
    ctx.beginPath()
    ctx.moveTo(12,-5)
    ctx.lineTo(18,0)
    ctx.lineTo(12,5)
    ctx.fill()
    ctx.stroke()
    ctx.restore()
  }
  // 两轮、车架和车把。用矢量线条保持各平台字形一致。
  ctx.beginPath()
  for (const u of [-6,6]) {
    ctx.moveTo(u+3.1,3)
    ctx.arc(u,3,3.1,0,tau)
  }
  ctx.moveTo(-6,3)
  ctx.lineTo(-3,-2)
  ctx.lineTo(4,-2)
  ctx.lineTo(0,3)
  ctx.closePath()
  ctx.moveTo(0,3)
  ctx.lineTo(-4,-4)
  ctx.moveTo(-6,-4)
  ctx.lineTo(-3,-4)
  ctx.moveTo(6,3)
  ctx.lineTo(3,-5)
  ctx.lineTo(6,-5)
  ctx.stroke()
  if (count > 1) {
    disk(9,-9,6.5,C.badge)
    ctx.font = 'bold 10px ' + MAP_FONT
    ctx.fillStyle = C.text
    ctx.fillText(String(count),9,-8.5)
  }
  ctx.restore()
}

function drawDistance(ctx, labels, pin, C) {
  const text = (pin.parked ? '临停 ' : '') + formatDistance(pin.metres)
  const w = Math.ceil(ctx.measureText(text).width) + 8
  for (const [dx,dy] of [[0,31],[0,-31],[21+w/2,0],[-21-w/2,0]]) {
    // 留出尖角所指的方向。
    if (dx*pin.dx + dy*pin.dy < 0) continue
    const x = pin.x + dx, y = pin.y + dy
    if (!labels.place(x,y,w,19)) continue
    ctx.strokeStyle = C.halo
    ctx.lineWidth = 3.5
    ctx.strokeText(text,x,y)
    ctx.fillStyle = C.green
    ctx.fillText(text,x,y)
    pin.caption = {x,y,w}
    break
  }
}

// 在 CityMap 的 paint 之后调用，沿用同一帧已登记的店门、POI、署名和玩家框。
// HudMap 的目标、外卖名分别画在坐标下方和上方，未经过 labels.place。
export function drawBikePins(ctx, view, {labels, player, palette, area, targets = []}) {
  const {cx,cz,pxPerU,w,h} = view
  if (pxPerU <= 3.2 || !labels) return null
  const project = ([x,z]) => [(x-cx)*pxPerU+w/2, (z-cz)*pxPerU+h/2]
  const pins = []
  ctx.save()
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.lineCap = ctx.lineJoin = 'round'
  ctx.font = 'bold 14px ' + MAP_FONT
  for (const target of new Set(targets)) {
    if (!target?.pos) continue
    labels.reserve(...project(target.pos),ctx.measureText(target.name || '').width+48,64)
  }

  // 最近的车优先占位，先试实车坐标，再试邻近空位。文字最后放，拥挤时可点图看距离。
  for (const station of bikeStations(player,area)) {
    if (pins.length >= 6) break
    const [u,v] = project(station.pos)
    if (u < 0 || v < 0 || u > w || v > h) continue
    for (const [dx,dy] of offsets) {
      const x = u+dx, y = v+dy
      if (!labels.place(x,y,radius*2,radius*2)) continue
      pins.push({...station,x,y,dx,dy})
      break
    }
  }
  ctx.font = 'bold 12px ' + MAP_FONT
  for (const pin of pins) {
    drawBadge(ctx,pin,palette)
    drawDistance(ctx,labels,pin,palette)
  }
  ctx.restore()
  return {pins, revision:bikeRevision()}
}

// Draw the selection on the displaced badge. Distances, pinning and
// navigation must keep using the station's real world coordinates.
export function bikeAnchor(frame, [x,z]) {
  if (!frame || frame.revision !== bikeRevision()) return null
  const pin = frame.pins.find(p => p.pos[0] === x && p.pos[1] === z)
  return pin ? [pin.x,pin.y] : null
}

// 只认本帧实际绘出的牌和距离。与 pickedShop 一样返回地点，交给原菜单确认标记。
export function pickedBike(frame, x, y) {
  if (!frame || frame.revision !== bikeRevision()) return null
  for (const pin of frame.pins) {
    const c = pin.caption
    if (Math.hypot(x-pin.x,y-pin.y) <= radius ||
        (c && Math.abs(x-c.x) <= c.w/2 && Math.abs(y-c.y) <= 9)) {
      return {name:pin.name, pos:[...pin.pos]}
    }
  }
  return null
}
