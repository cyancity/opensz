// 来了就是深圳人 v3：地图渲染器（Hud 小地图/大地图共用）
// 静态底图（水/公园/建筑/路网）共用一张离屏画布，仅在首次绘制和日夜切换时着色；
// 道路名/地标/地铁/店铺图标等文字层动态绘制，保证任意缩放级别下清晰。
// 坐标契约：u 单位（1u = 5m），x 东 z 南，场景范围沿用 streetData。
import osm from '../sz/futian-osm.json' with {type:'json'}
import poiJson from '../sz/futian-poi.json' with {type:'json'}
import { RIVERS } from '../maps/streetGrid.js'
import { ALL_ROADS, XMIN, XMAX, ZMIN, ZMAX } from './streetData.js'
import { SHOP_FRONTS } from './geo/shopSigns.js'
import { currentBoundary } from './mapBoundary/boundary.js'
import { drawBoundary } from './mapBoundary/draw.js'
import { getState } from './store.js'
import { MAP_FONT, mapPalette } from './mapBoundary/palette.js'
export { pickedExit } from './mapBoundary/icons.js'
import { drawLandmark, drawTrain, landmarkArt, drawExit } from './mapBoundary/icons.js'
import { pilot } from './autopilot/runtime.js'
import { drawPilotLine } from './autopilot/mapLine.js'

const S = 0.2 // 米 → u
const PAD = 24 // 底图外扩（u），避免描边在边缘被裁

const PPB=Math.min(3,4404/(XMAX-XMIN+2*PAD))
export const WORLD = {
  xmin: XMIN, xmax: XMAX, zmin: ZMIN, zmax: ZMAX,
  w: XMAX - XMIN, h: ZMAX - ZMIN,
}

// 道路分级：rank 越大越高级，绘制时低级先画、高级后画盖在上面
const RANK = { pedestrian: 0, service: 1, residential: 2, unclassified: 2, tertiary: 3, secondary: 4, primary: 5, trunk: 6, motorway: 6 }
const MIN_WIDTH = [.9, 1, 1.1, 1.4, 1.8, 2.2, 2.6]
const rankOf = (t) => RANK[t] ?? 2

// 街巷小印章。字形直接走游戏字体，避免不同系统的彩色表情差异。
const POI_STYLE = {
  'amenity:restaurant': { glyph: '食', color: '#aa4740' },
  'amenity:fast_food': { glyph: '餐', color: '#a65023' },
  'amenity:cafe': { glyph: '咖', color: '#834732' },
  'amenity:bank': { glyph: '银', color: '#8c5a17' },
  'amenity:pharmacy': { glyph: '药', color: '#167156' },
  'shop:convenience': { glyph: '便', color: '#20713f' },
  'shop:supermarket': { glyph: '超', color: '#285a9f' },
  'shop:mall': { glyph: '购', color: '#6640ae' },
  'tourism:hotel': { glyph: '宿', color: '#2f6093' },
  'amenity:hospital': { glyph: '医', color: '#ab3161' },
}

let base = null

const inRect = (x, z, pad = 0) => x >= XMIN - pad && x <= XMAX + pad && z >= ZMIN - pad && z <= ZMAX + pad

// 预处理：主要道路的名称标注采样点（沿线旋转文字）
function computeRoadLabels() {
  const out = []
  for (const r of ALL_ROADS) {
    if (!r.name) continue
    const rank = rankOf(r.t)
    if (rank < RANK.tertiary) continue
    const pts = r.pts
    // 累计弧长
    let len = 0
    const cum = [0]
    for (let i = 1; i < pts.length; i++) {
      len += Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1])
      cum.push(len)
    }
    if (len < 35) continue
    const count = Math.min(3, Math.max(1, Math.round(len / 110)))
    for (let k = 0; k < count; k++) {
      const target = (len * (k + 0.5)) / count
      let i = 1
      while (i < cum.length - 1 && cum[i] < target) i++
      const segLen = cum[i] - cum[i - 1] || 1
      const t = (target - cum[i - 1]) / segLen
      const x = pts[i - 1][0] + (pts[i][0] - pts[i - 1][0]) * t
      const z = pts[i - 1][1] + (pts[i][1] - pts[i - 1][1]) * t
      let ang = Math.atan2(pts[i][1] - pts[i - 1][1], pts[i][0] - pts[i - 1][0])
      // 文字保持正立（翻转超过 90° 的）
      if (ang > Math.PI / 2) ang -= Math.PI
      if (ang < -Math.PI / 2) ang += Math.PI
      out.push({ x, z, angle: ang, name: r.name, major: rank >= RANK.secondary, rank })
    }
  }
  // 同名且距离过近的去重（<28u 只留一个）
  const kept = []
  for (const l of out) {
    let dup = false
    for (const k of kept) {
      if (k.name === l.name && (k.x - l.x) ** 2 + (k.z - l.z) ** 2 < 28 * 28) { dup = true; break }
    }
    if (!dup) kept.push(l)
  }
  return kept
}

// 预处理：POI（米 → u，界外丢弃）
const fronts=Object.values(SHOP_FRONTS)
const activePoiIds=new Set(fronts.map(f=>f.poiId).filter(Boolean))
export function computePois() {
  const icons = [], metro = [], entrances = []
  for (const p of poiJson.pois || []) {
    const x = p.x * S, z = p.z * S
    // 商场内部的地图节点由实际可达门口接管。只去重同一节点，不能删去其它分店。
    if (!inRect(x, z, 40) || activePoiIds.has(p.id)) continue
    if (p.kind === 'railway:station') metro.push({ x, z, name: p.name })
    else if (p.kind === 'railway:subway_entrance') entrances.push({ x, z, name: p.name })
    else if (POI_STYLE[p.kind]) icons.push({ x, z, name: p.name, ...POI_STYLE[p.kind] })
  }
  return { icons, metro, entrances }
}

function computeLandmarks() {
  const out = []
  for (const l of poiJson.landmarks || []) {
    const x = l.x * S, z = l.z * S
    if (!inRect(x, z, 30)) continue
    out.push({
      x, z, name: l.name,
      art: landmarkArt(l),
      park: l.kind === 'park',
      tall: (l.h || 0) >= 150, // 超高层地标更重要
    })
  }
  return out
}

function polygon(ctx, pts, bx, bz) {
  ctx.beginPath()
  ctx.moveTo(bx(pts[0][0] * S), bz(pts[0][1] * S))
  for (let i = 1; i < pts.length; i++) ctx.lineTo(bx(pts[i][0] * S), bz(pts[i][1] * S))
  ctx.closePath()
}

function buildBase() {
  const canvas = document.createElement('canvas')
  canvas.width = Math.round((WORLD.w + PAD * 2) * PPB)
  canvas.height = Math.round((WORLD.h + PAD * 2) * PPB)
  const roads = MIN_WIDTH.map(() => [])
  for (const r of ALL_ROADS) roads[rankOf(r.t)].push(r)
  const landmarks = computeLandmarks()
  // 保留原始命中顺序，仅在绘图时让城市轮廓和主要公园优先。
  const priority = {spire: 6, wings: 5, wave: 4, exchange: 3, garden: 2}
  const pins = landmarks.filter(l => l.art !== 'station').map(l => ({
    ...l, priority: priority[l.art] ?? (l.tall ? 1 : 0), title: l.name.split('/')[0],
  }))
  pins.sort((a,b) => b.priority - a.priority)
  return {
    canvas, roads, landmarks, pins, roadLabels: computeRoadLabels(), pois: computePois(),
    bx0: XMIN - PAD, bz0: ZMIN - PAD,
  }
}

function paintBase({canvas, roads}, C) {
  const {width: w, height: h} = canvas
  const ctx = canvas.getContext('2d')
  const bx = (x) => (x - XMIN + PAD) * PPB
  const bz = (z) => (z - ZMIN + PAD) * PPB

  // 陆地底色
  ctx.fillStyle = C.land
  ctx.fillRect(0, 0, w, h)

  // 公园绿地
  ctx.fillStyle = C.park
  for (const p of osm.parks || []) {
    if (!p.p || p.p.length < 3) continue
    polygon(ctx, p.p, bx, bz)
    ctx.fill()
  }

  // 水面（OSM 水域多边形 + 河道中心线加粗）
  ctx.fillStyle = C.water
  ctx.strokeStyle = C.water
  for (const wt of osm.water || []) {
    if (!wt.p || wt.p.length < 3) continue
    polygon(ctx, wt.p, bx, bz)
    ctx.fill()
  }
  ctx.lineCap = 'round'
  ctx.lineJoin = 'round'
  for (const rv of RIVERS || []) {
    if (!rv.pts || rv.pts.length < 2) continue
    ctx.beginPath()
    ctx.moveTo(bx(rv.pts[0][0]), bz(rv.pts[0][1]))
    for (let i = 1; i < rv.pts.length; i++) ctx.lineTo(bx(rv.pts[i][0]), bz(rv.pts[i][1]))
    ctx.lineWidth = Math.max(2.5, (rv.width || 4) * PPB)
    ctx.stroke()
  }

  // 建筑轮廓固定为 1 底图像素
  ctx.fillStyle = C.building
  ctx.strokeStyle = C.buildingEdge
  ctx.lineWidth = 1
  for (const b of osm.buildings || []) {
    if (!b.p || b.p.length < 3) continue
    polygon(ctx, b.p, bx, bz)
    ctx.fill()
    ctx.stroke()
  }

  // 道路：按等级从低到高，每级先描 casing 再填色
  const trace = (r) => {
    ctx.beginPath()
    ctx.moveTo(bx(r.pts[0][0]), bz(r.pts[0][1]))
    for (let i = 1; i < r.pts.length; i++) ctx.lineTo(bx(r.pts[i][0]), bz(r.pts[i][1]))
  }
  // The convention centre spans the one-way Zhongxin 4th Road tunnel.
  // Keep the tunnel legible without painting a surface lane across the building.
  ctx.save()
  ctx.setLineDash([2.5 * PPB, 2 * PPB])
  ctx.strokeStyle = C.tunnel
  ctx.lineWidth = .9 * PPB
  for (const tunnel of osm.roads) if (tunnel.tunnel && tunnel.p.length > 1) {
    trace({pts:tunnel.p.map(([x,z])=>[x*S,z*S])})
    ctx.stroke()
  }
  ctx.restore()
  for (const [rank, group] of roads.entries()) {
    ctx.strokeStyle = C.casing
    for (const r of group) {
      ctx.lineWidth = Math.max(MIN_WIDTH[rank], r.w) * PPB + 2
      trace(r)
      ctx.stroke()
    }
    ctx.strokeStyle = C.road
    if (rank === RANK.pedestrian) ctx.setLineDash([1.5 * PPB, 1.25 * PPB])
    for (const r of group) {
      ctx.lineWidth = Math.max(MIN_WIDTH[rank], r.w) * PPB
      trace(r)
      ctx.stroke()
    }
    if (rank === RANK.pedestrian) ctx.setLineDash([])
  }
}

export function getBaseMap() {
  if (!base) base = buildBase()
  const palette = mapPalette(getState().minute)
  if (base.palette !== palette) {
    paintBase(base, palette)
    base.palette = palette
  }
  return base
}

// view: { cx, cz (u，视野中心), pxPerU (css像素/u), w, h (css像素) }
export function worldToScreen(view, x, z) {
  return [(x - view.cx) * view.pxPerU + view.w / 2, (z - view.cz) * view.pxPerU + view.h / 2]
}

// 街区缩放下，优先给可进店的门口预留圆标和名称的位置。被玩家、菜单或任务
// 标记挡住的图标不参与点击，普通空地仍保留原始手动落点。
export function reserveShopPins(view,labels) {
  if(view.pxPerU<=3.2)return null
  const pins=new Map()
  for(const front of fronts){
    const [x,y]=worldToScreen(view,...front.pos)
    const w=Math.min(140,front.name.length*12+8)
    if(labels.place(x,y-9,w,40))pins.set(front.locId,{front,x,y,w})
  }
  return pins
}

export function pickedShop(pins,x,y) {
  if(!pins)return null
  for(const p of pins.values()){
    const dx=x-p.x,dy=y-p.y
    if(dx*dx+dy*dy<=11*11 || (Math.abs(dx)<=p.w/2&&Math.abs(dy+19)<=8))return p.front
  }
  return null
}

function masksShop(pins,x,y) {
  if(!pins)return false
  for(const p of pins.values()){
    if(Math.abs(x-p.x)<p.w/2+7&&Math.abs(y-p.y+9)<27)return true
  }
  return false
}

// 把底图按视野 blit 到目标 ctx（ctx 已按 dpr 缩放，全部用 css 像素）
export function blitBase(ctx, view, labels) {
  const b = getBaseMap()
  const C = b.palette
  ctx.fillStyle = C.land
  ctx.fillRect(0, 0, view.w, view.h)
  const uw = view.w / view.pxPerU
  const uh = view.h / view.pxPerU
  const x0 = view.cx - uw / 2
  const z0 = view.cz - uh / 2
  // 与底图覆盖范围求交，手动换算 src/dst（避免越界采样行为不一致）
  const bxmin = b.bx0, bzmin = b.bz0
  const bxmax = b.bx0 + WORLD.w + PAD * 2
  const bzmax = b.bz0 + WORLD.h + PAD * 2
  const ix0 = Math.max(x0, bxmin), iz0 = Math.max(z0, bzmin)
  const ix1 = Math.min(x0 + uw, bxmax), iz1 = Math.min(z0 + uh, bzmax)
  if (ix1 > ix0 && iz1 > iz0) {
    const dx = ((ix0 - x0) / uw) * view.w
    const dy = ((iz0 - z0) / uh) * view.h
    const dw = ((ix1 - ix0) / uw) * view.w
    const dh = ((iz1 - iz0) / uh) * view.h
    ctx.drawImage(
      b.canvas,
      (ix0 - bxmin) * PPB, (iz0 - bzmin) * PPB,
      (ix1 - ix0) * PPB, (iz1 - iz0) * PPB,
      dx, dy, dw, dh
    )
  }
  // 大小地图每次重绘都读取当前行程，边界、地名和玩法标记仍在路线之上。
  drawPilotLine(ctx, view, pilot, C, labels)
  const area = currentBoundary()
  if (area) return drawBoundary(ctx, view, area, labels)
  // 清单不可用时保留原有矩形提示。
  const [wx0, wz0] = worldToScreen(view, XMIN, ZMIN)
  const [wx1, wz1] = worldToScreen(view, XMAX, ZMAX)
  ctx.save()
  ctx.beginPath()
  ctx.rect(0, 0, view.w, view.h)
  ctx.rect(wx0, wz0, wx1 - wx0, wz1 - wz0)
  ctx.fillStyle = C.outside
  ctx.fill('evenodd')
  ctx.restore()
}

// 地标和文字都在目标画布绘制。只改变插画尺寸，不缩放命中坐标或字形。
export function drawDynamic(ctx, view, opts = {}) {
  if (opts.minimap) return
  const {palette: C, pins, pois, roadLabels} = getBaseMap()
  const zoom = view.pxPerU
  const area = currentBoundary()
  const onScreen = ({x,z}) => {
    const [sx,sy] = worldToScreen(view, x, z)
    if (sx < -40 || sx > view.w+40 || sy < -40 || sy > view.h+40) return null
    return !area || area.contains(x,z) ? [sx,sy] : null
  }
  const place = (x,y,w,h) => !opts.labels || opts.labels.place(x,y,w,h)
  ctx.save()
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.lineJoin = 'round'
  function text(name,x,y,color) {
    ctx.lineWidth = 3.5
    ctx.strokeStyle = C.halo
    ctx.strokeText(name,x,y)
    ctx.fillStyle = color
    ctx.fillText(name,x,y)
  }
  function caption(name,x,y,color,size) {
    if (!name) return
    ctx.font = `bold ${size}px ${MAP_FONT}`
    if (place(x,y,ctx.measureText(name).width+7,size+6)) text(name,x,y,color)
  }

  const exit=drawExit(ctx,view,C,onScreen,place)

  // 优先保留已预订的店门、玩家与任务框。插画和文字单独避让，挤不下名称时仍可点图。
  const size = Math.min(30, 18 + zoom * 6)
  const minPriority = zoom < .55 ? 2 : zoom < 1.6 ? 1 : 0
  for (const pin of pins) {
    if (pin.priority < minPriority) break
    const p = onScreen(pin)
    if (!p || !place(...p,size+2,size+2)) continue
    drawLandmark(ctx,pin.art,...p,size,C)
    caption(pin.title,p[0],p[1]+size/2+11,pin.park ? C.green : C.text,13)
  }

  for (const m of pois.metro) {
    const p = onScreen(m)
    if (!p || !place(...p,19,19)) continue
    drawTrain(ctx,...p,C)
    if (zoom > 2.5) caption(m.name,p[0],p[1]+19,C.rail,12)
  }

  // 道路名沿路旋转，按实测字宽和旋转后的包围盒避让。
  for (const l of roadLabels) {
    if (!l.major && zoom < 2.2) continue
    const p = onScreen(l)
    if (!p) continue
    ctx.font = `bold ${l.major ? 13 : 12}px ${MAP_FONT}`
    if (opts.labels) {
      const w = ctx.measureText(l.name).width + 6
      const c = Math.abs(Math.cos(l.angle)), s = Math.abs(Math.sin(l.angle))
      if (!place(...p,c*w+s*19,s*w+c*19)) continue
    }
    ctx.save()
    ctx.translate(...p)
    ctx.rotate(l.angle)
    text(l.name,0,0,l.major ? C.major : C.minor)
    ctx.restore()
  }

  if (zoom > 7) {
    ctx.fillStyle = C.rail
    for (const e of pois.entrances) {
      const p = onScreen(e)
      if (p && place(...p,6,6)) ctx.fillRect(p[0]-2,p[1]-2,4,4)
    }
  }

  if (zoom > 3.2) {
    for (const poi of pois.icons) {
      const p = onScreen(poi)
      if (!p || masksShop(opts.shopPins,...p) || !place(...p,20,20)) continue
      const [x,y] = p
      ctx.fillStyle = poi.color
      ctx.strokeStyle = '#ffffff'
      ctx.lineWidth = 1.5
      ctx.beginPath()
      ctx.arc(x,y,9,0,Math.PI*2)
      ctx.fill()
      ctx.stroke()
      ctx.font = `bold 12px ${MAP_FONT}`
      ctx.fillStyle = '#ffffff'
      ctx.fillText(poi.glyph,x,y+.5)
      if (zoom > 8) caption(poi.name,x,y+20,C.text,12)
    }
  }
  ctx.restore()
  return exit
}

// 视野工具：包住整个世界（留边）
export function fitWorldView(w, h) {
  const pxPerU = Math.min(w / (WORLD.w + 60), h / (WORLD.h + 60))
  return { cx: (XMIN + XMAX) / 2, cz: (ZMIN + ZMAX) / 2, pxPerU, w, h }
}

// 缩放范围：fit 全图 → 40u 宽视野
export function clampZoom(pxPerU, w, h) {
  const min = Math.min(w / (WORLD.w + 60), h / (WORLD.h + 60))
  const max = Math.min(w, h) / 40
  return Math.max(min, Math.min(max, pxPerU))
}

// 限制平移不要跑出世界太远
export function clampPan(view) {
  const m = 120
  view.cx = Math.max(XMIN - m, Math.min(XMAX + m, view.cx))
  view.cz = Math.max(ZMIN - m, Math.min(ZMAX + m, view.cz))
  return view
}
