import {expoArrival,expoGate} from '../geo/expoMetro.js'
import {MAP_FONT} from './palette.js'

// Route the tap to the clear pavement, not the enclosed centre of a gate.
// Return hit information for this draw only. Occluded labels are never active.
const stop={name:expoGate.name+'站 '+expoGate.exit+' 口',pos:expoArrival.pos}
export function drawExit(ctx,view,C,onScreen,place) {
  if(view.pxPerU<4.25)return null
  const p=onScreen({x:stop.pos[0],z:stop.pos[1]})
  if(!p)return null
  const [x,y]=p
  if(!place(x,y,32,32))return null
  ctx.save()
  ctx.fillStyle=C.rail
  ctx.strokeStyle=C.halo
  ctx.lineWidth=2
  ctx.beginPath()
  ctx.arc(x,y,11,0,2*Math.PI)
  ctx.fill()
  ctx.stroke()
  ctx.fillStyle=C.halo
  ctx.font='bold 14px '+MAP_FONT
  ctx.fillText(expoGate.exit,x,y+1)
  let caption=0
  if(view.pxPerU>6.5) {
    ctx.font='bold 12px '+MAP_FONT
    const w=ctx.measureText(stop.name).width+8
    if(place(x,y-27,w,18)) {
      caption=w
      ctx.strokeStyle=C.halo
      ctx.lineWidth=3
      ctx.fillStyle=C.rail
      ctx.strokeText(stop.name,x,y-27)
      ctx.fillText(stop.name,x,y-27)
    }
  }
  ctx.restore()
  return {x,y,caption}
}

export function pickedExit(pin,x,y) {
  if(!pin)return null
  const dx=x-pin.x,dy=y-pin.y
  if(dx*dx+dy*dy<16*16 || (pin.caption>0&&Math.abs(dx)<pin.caption/2&&Math.abs(dy+27)<9))return stop
  return null
}

// 地铁和站房由同一组站点画，地标原坐标仍留给地图选点。
export function landmarkArt({kind, name}) {
  if (kind === 'metro' || name.endsWith('站')) return 'station'
  if (name === '平安金融中心') return 'spire'
  if (name === '深圳证券交易所') return 'exchange'
  if (name === '市民中心') return 'wings'
  if (name === '深圳会展中心') return 'wave'
  if (kind === 'park') return 'garden'
  if (kind === 'mall') return 'arcade'
  if (kind === 'theatre' || kind === 'arts_centre' || kind === 'attraction') return 'stage'
  if (kind === 'library' || name.includes('书城')) return 'book'
  return 'tower'
}

// 30 × 30 的局部画板，中心对准命中点。轮廓、分色面和窗灯均直接画到当前 DPR。
export function drawLandmark(ctx, art, x, y, size, C) {
  ctx.save()
  ctx.translate(x, y)
  ctx.scale(size / 30, size / 30)
  ctx.lineJoin = 'round'
  ctx.lineCap = 'round'
  const {ink, glass, shade, roof, light, leaf, forest} = C
  function shape(color, points, edge = false) {
    ctx.beginPath()
    ctx.moveTo(points[0], points[1])
    for (let i = 2; i < points.length; i += 2) ctx.lineTo(points[i], points[i+1])
    ctx.closePath()
    if (edge) {
      ctx.strokeStyle = '#ffffff'
      ctx.lineWidth = 3.6
      ctx.stroke()
    }
    ctx.fillStyle = color
    ctx.fill()
    if (edge) {
      ctx.strokeStyle = ink
      ctx.lineWidth = 1.4
      ctx.stroke()
    }
  }
  function rect(color, a, b, w, h) {
    ctx.fillStyle = color
    ctx.fillRect(a, b, w, h)
  }
  function dot(color, a, b, r) {
    ctx.beginPath()
    ctx.arc(a, b, r, 0, 2 * Math.PI)
    ctx.fillStyle = color
    ctx.fill()
  }
  switch (art) {
    case 'spire':
      shape(glass, [-8,12,-5,-5,0,-13,5,-5,8,12], true)
      shape(shade, [0,-10,4,-4,7,11,1,11])
      shape('#fff', [-5,11,-3,-4,0,-9,-3,11])
      rect(ink,-1,-4,1.5,16)
      dot(roof,0,-12,1.8)
      break
    case 'exchange':
      shape(shade, [-7,12,-7,-12,7,-12,7,12], true)
      rect(glass,-6,-11,7,22)
      shape(roof, [-13,0,13,0,13,6,-13,6], true)
      rect(light,-11,2,15,2)
      break
    case 'wings':
      // 市民中心的双塔与舒展的屋檐。
      shape(light, [-10,10,-10,-2,-8,-2,-8,-10,-2,-10,-2,-2,2,-2,2,-10,8,-10,8,-2,10,-2,10,10], true)
      rect(roof,3,-9,4,18)
      rect(shade,-9,3,18,6)
      rect(glass,-3,4,6,5)
      shape(glass, [-13,-6,-6,-3,0,-2,6,-3,13,-6,10,1,0,2,-10,1], true)
      break
    case 'wave':
      shape(glass, [-12,9,-12,-2,-7,-8,-2,-3,4,-9,12,-2,12,9], true)
      shape(shade, [-11,1,-7,-5,-3,1,4,-6,11,1,11,8,-11,8])
      rect(light,-10,3,20,2)
      rect(glass,-3,3,6,5)
      break
    case 'garden':
      shape(leaf, [-12,10,-8,2,-11,1,-6,-5,-8,-5,-3,-12,3,-4,1,-4,6,2,3,4,12,10], true)
      dot(light,7,-6,4)
      shape(forest, [-10,9,-3,4,1,6,6,3,10,9])
      shape('#fff', [-6,10,-1,7,-3,4,1,7,-1,10])
      break
    case 'book':
      shape(light, [-12,-8,-5,-8,0,-5,5,-8,12,-8,12,8,5,8,0,11,-5,8,-12,8], true)
      shape(roof, [1,-4,6,-7,11,-7,11,7,5,7,1,9])
      rect(ink,-.7,-5,1.4,15)
      rect('#fff',-10,-4,6,2)
      rect('#fff',-10,0,5,2)
      break
    case 'stage':
      shape(roof, [-12,9,-12,-1,-4,-10,1,-4,9,-8,12,9], true)
      shape(shade, [-11,8,1,-3,8,-6,3,8])
      shape(glass, [-5,8,9,-4,11,8])
      rect(light,-10,5,19,2)
      break
    case 'arcade':
      shape(glass, [-10,10,-10,0,-12,0,-9,-9,9,-9,12,0,10,0,10,10], true)
      shape(roof, [-8,-8,8,-8,11,0,-11,0])
      for (const a of [-6,0,6]) rect(light,a-1.5,-8,3,8)
      rect(ink,-10,0,20,2)
      rect(shade,-3,3,6,6)
      break
    default:
      shape(shade, [-10,11,-10,-3,-4,-3,-4,-11,6,-11,6,0,10,0,10,11], true)
      rect(glass,-3,-10,6,20)
      for (const b of [-7,-3,1,5]) rect(ink,-3,b,6,1.5)
      rect(light,-8,0,2,7)
      rect(light,6,3,2,4)
  }
  ctx.restore()
}

// 两盏车灯、全景前窗和车顶灯箱，缩小后仍可区分站点与出入口。
export function drawTrain(ctx, x, y, C) {
  ctx.beginPath()
  ctx.arc(x,y,8,0,2*Math.PI)
  ctx.lineWidth = 1.5
  ctx.strokeStyle = C.rail
  ctx.fillStyle = C.badge
  ctx.fill()
  ctx.stroke()
  ctx.fillStyle = C.rail
  ctx.fillRect(x-5,y-4,10,9)
  ctx.fillStyle = C.glass
  ctx.fillRect(x-4,y-3,8,4)
  ctx.fillStyle = C.roof
  ctx.fillRect(x-2,y-6,4,2)
  ctx.fillStyle = C.badge
  ctx.fillRect(x-4,y+2,2,2)
  ctx.fillRect(x+2,y+2,2,2)
}
