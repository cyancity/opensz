import test from 'node:test'
import assert from 'node:assert/strict'
import { places, rider, checkOut, checkIn, nearBike } from '../cycling/session.js'
import { bikeStations } from '../cycling/pins.js'
import { LabelLayout } from '../geo/labelLayout.js'
import { neighbourhood, screenPoint } from '../geo/mapView.js'
import { LOCS, SPAWN } from '../locations.js'
import { getBaseMap, drawDynamic, reserveShopPins, worldToScreen, pickedShop } from '../MapRender.js'
import manifest from '../../../public/chunks/manifest.json' with {type:'json'}
import { buildBoundary } from './geometry.js'
import { mapPalette } from './palette.js'
import { drawBikePins, pickedBike, bikeAnchor } from './bikePins.js'

const home = places.find(p => p.id === 'bike-expo-west-1')
const pos = [home.x,home.z]
const player = [home.x-3,home.z-4]
const view = neighbourhood(357,770,pos)
const centre = [view.w/2,view.h/2]
const palette = mapPalette(720)

function canvas() {
  const stack = []
  return {
    text:[], fills:[], depth:0,
    save() { stack.push([this.font,this.fillStyle]); this.depth++ },
    restore() { [this.font,this.fillStyle] = stack.pop(); this.depth-- },
    beginPath(){}, arc(){}, moveTo(){}, lineTo(){}, closePath(){}, stroke(){},
    translate(){}, rotate(){}, fillRect(){}, setLineDash(){}, scale(){},
    fill() { this.fills.push(this.fillStyle) },
    measureText(text) { return {width:text.length*10} },
    strokeText(){},
    fillText(text) { this.text.push(text) },
  }
}

function render(v = view, options = {}) {
  const labels = new LabelLayout(v.w,v.h)
  const ctx = canvas()
  const frame = drawBikePins(ctx,v,{labels,player,palette,...options})
  assert.equal(ctx.depth,0)
  return {ctx,frame}
}

test('同站只出一牌，按玩家到实车的米数显示，点图或距离返回独立的地点副本', () => {
  const groups = bikeStations(player)
  assert.equal(groups.length,new Set(places.map(p => p.title)).size)
  assert.equal(groups.reduce((n,g) => n+g.count,0),places.length)
  assert.deepEqual(groups[0].pos,pos)
  assert.equal(groups[0].metres,25)
  const {ctx,frame} = render()
  const pin = frame.pins[0]
  assert.equal(pin.count,3)
  assert.ok(ctx.text.includes('3') && ctx.text.includes('25 m'))
  assert.deepEqual([pin.x,pin.y],centre)
  const hit = pickedBike(frame,...centre)
  assert.deepEqual(hit,{name:'共享单车 · '+home.title,pos})
  assert.equal(nearBike(...hit.pos,home.y),home)
  hit.pos[0]++
  assert.deepEqual(pickedBike(frame,pin.caption.x,pin.caption.y).pos,pos)
  assert.equal(pickedBike(frame,pin.x+21,pin.y),null)
  assert.equal(pickedBike(frame,pin.x+18,pin.y+18),null)
  assert.equal(rider.active,false)
})

test('缩远、离屏、未开放区域或全被占用时不绘制也不命中', () => {
  for (const pxPerU of [.4,.75,3.2]) {
    const {frame,ctx} = render({...view,pxPerU})
    assert.equal(frame,null)
    assert.equal(pickedBike(frame,...centre),null)
    assert.deepEqual(ctx.fills,[])
  }
  const labels = new LabelLayout(view.w,view.h)
  labels.reserve(...centre,view.w,view.h)
  for (const {frame,ctx} of [
    render({...view,cx:5000}), render(view,{labels}),
    render(view,{area:{contains:() => false}}),
  ]) {
    assert.deepEqual(frame.pins,[])
    assert.equal(pickedBike(frame,...centre),null)
    assert.deepEqual(ctx.text,[])
    assert.deepEqual(ctx.fills,[])
  }
})

test('横竖屏优先保留 POI、任务名、署名，避让后的牌仍点回原车', () => {
  for (const [w,h] of [[357,770],[826,348]]) {
    const v = neighbourhood(w,h,pos)
    const labels = new LabelLayout(w,h)
    labels.reserve(w/2,h/2,32,32)
    labels.reserve(w-102,h-15,204,30)
    const task = Object.freeze({name:'会展中心北广场取件',pos:screenPoint(v,w/2,h/2-50)})
    const {frame} = render(v,{labels,targets:[task,null]})
    const pin = frame.pins.find(p => p.name.endsWith(home.title))
    assert.ok(pin)
    assert.deepEqual(pickedBike(frame,pin.x,pin.y).pos,pos)
    assert.equal(pickedBike(frame,w/2,h/2),null)
    for (const p of frame.pins) {
      for (const box of [p,p.caption].filter(Boolean)) {
        const rx = box.w ? box.w/2 : 20, ry = box.w ? 9.5 : 20
        assert.ok(box.x+rx <= w-204 || box.y+ry <= h-30)
        assert.ok(Math.abs(box.x-w/2) >= 64+rx || Math.abs(box.y-h/2+50) >= 32+ry)
        assert.ok(Math.abs(box.x-w/2) >= 16+rx || Math.abs(box.y-h/2) >= 16+ry)
      }
    }
  }
})

test('实车正好投影在右下署名上时，图牌与距离都不占用署名点击区', () => {
  const {w,h,pxPerU} = view
  const x = w-102, y = h-15
  const v = {...view,cx:home.x-(x-w/2)/pxPerU,cz:home.z-(y-h/2)/pxPerU}
  const labels = new LabelLayout(w,h)
  labels.reserve(x,y,204,30)
  const {frame} = render(v,{labels})
  assert.equal(pickedBike(frame,x,y),null)
  const pin = frame.pins[0]
  assert.deepEqual(pin.pos,pos)
  assert.ok(pin.y+20 <= h-30)
  assert.deepEqual(bikeAnchor(frame,pos),[pin.x,pin.y])
  assert.deepEqual(pickedBike(frame,pin.x,pin.y).pos,pos)
  assert.equal(bikeAnchor(frame,[pos[0]+1,pos[1]]),null)
  assert.equal(bikeAnchor(null,pos),null)
  assert.ok(pin.caption && pin.caption.y+9.5 <= h-30)
})

test('空间只够图牌时不产生隐藏文字热区', () => {
  const labels = new LabelLayout(view.w,view.h)
  const [x,y] = centre
  for (const side of [-1,1]) {
    labels.reserve(x+side*50,y,58,120)
    labels.reserve(x,y+side*50,120,58)
  }
  const {frame} = render(view,{labels})
  assert.deepEqual(pickedBike(frame,x,y).pos,pos)
  assert.equal(frame.pins[0].caption,undefined)
  assert.equal(pickedBike(frame,x,y+31),null)
})

test('骑走减量，异地临停单列，召回归位，拒绝前一帧的过期命中', t => {
  const before = render().frame
  const saved = {...rider}
  t.after(() => Object.assign(rider,saved))
  assert.ok(checkOut(home))
  assert.equal(pickedBike(before,...centre),null)
  const riding = bikeStations(player)[0]
  assert.equal(riding.count,2)
  assert.notDeepEqual(riding.pos,pos)
  const parked = [home.x-15,home.z-20]
  assert.ok(checkIn([...parked,home.y]))
  const v = neighbourhood(357,770,parked)
  const night = mapPalette(0)
  const {frame,ctx} = render(v,{palette:night})
  assert.ok(ctx.fills.includes(night.light))
  assert.ok(ctx.text.includes('临停 100 m'))
  assert.deepEqual(pickedBike(frame,...centre),{name:'临停单车',pos:parked})
  assert.ok(checkOut(rider.parked))
  assert.ok(checkIn(null))
  assert.equal(pickedBike(frame,...centre),null)
  assert.equal(bikeStations(player).some(p => p.parked),false)
  assert.equal(render().frame.pins[0].count,3)
  assert.equal(nearBike(...pos,home.y),home)
})

test('出生点默认街区视野下，真实地标、门店和玩法地点排版后仍能找到单车', () => {
  const area = buildBoundary(manifest)
  const bitmap = canvas()
  const original = globalThis.document
  try {
    globalThis.document = {createElement:() => ({getContext:() => bitmap})}
    getBaseMap()
  } finally {
    if (original === undefined) delete globalThis.document
    else globalThis.document = original
  }
  for (const [w,h] of [[357,770],[826,348]]) {
    const v = neighbourhood(w,h,SPAWN)
    const labels = new LabelLayout(w,h)
    labels.reserve(w/2,h/2,48,44)
    labels.reserve(w-34,136,64,272)
    labels.reserve(115,30,230,62)
    labels.reserve(w-102,h-15,204,30)
    const shopPins = reserveShopPins(v,labels)
    drawDynamic(canvas(),v,{labels,shopPins})
    for (const loc of LOCS) {
      if (loc.front) continue
      const [x,y] = worldToScreen(v,...loc.pos)
      labels.place(x,y-9,Math.min(140,loc.name.split('·')[0].length*12+8),40)
    }
    const {frame} = render(v,{area,labels,player:SPAWN})
    assert.ok(frame.pins.some(p => p.caption),w+'×'+h)
    for (const p of frame.pins) {
      assert.equal(pickedShop(shopPins,p.x,p.y),null)
      assert.deepEqual(pickedBike(frame,p.x,p.y).pos,p.pos)
      assert.deepEqual([p.x,p.y],worldToScreen(v,...p.pos).map((n,i) => n+[p.dx,p.dy][i]))
    }
  }
})
