import test from 'node:test'
import assert from 'node:assert/strict'
import { getState } from '../store.js'
import { LabelLayout } from '../geo/labelLayout.js'
import { blitBase, drawDynamic, fitWorldView, getBaseMap, worldToScreen } from '../MapRender.js'
import { mapPalette } from './palette.js'

test('B+C 按霓虹插值过半切换，常规游戏忽略调试时段', () => {
  const day = mapPalette(600), night = mapPalette(0)
  assert.equal(day.land, '#fbf3e6')
  assert.equal(night.land, '#1c1838')
  for (const m of [346.16, 480, 1105, 1119.19]) {
    assert.equal(mapPalette(m, '?art=bc&t=night'), day)
  }
  for (const m of [1119.21, 1290, 1439.9, 0, 346.15]) {
    assert.equal(mapPalette(m, '?artdemo=0&t=morning'), night)
  }
})

test('调试固定时段可原页切换，cycle 恢复跟随时钟', () => {
  const query = '?art=bc&artdemo=1&t='
  const day = mapPalette(600), night = mapPalette(1290)
  assert.equal(mapPalette(600, query+'night'), night)
  assert.equal(mapPalette(0, query+'dusk'), day)
  assert.equal(mapPalette(0, query+'morning'), day)
  assert.equal(mapPalette(0, query+'cycle'), night)
  assert.equal(mapPalette(600, query+'cycle'), day)
  assert.equal(mapPalette(0, '?artdemo=1&art=cozy'), day)
  assert.equal(mapPalette(600, '?artdemo=1&art=c'), night)
  assert.equal(mapPalette(600, '?artdemo=1&art=off&t=night'), day)
})

// 仅记录画笔与关键绘图指令，不申请位图，不加载网络清单。
function context() {
  const stack = []
  return {
    fills: new Set(), strokes: new Set(), backgrounds: [], images: [], titles: [], icons: [],
    beginPath(){}, moveTo(){}, lineTo(){}, closePath(){}, rect(){}, arc(){}, rotate(){}, setLineDash(){},
    save() { stack.push([this.x,this.y,this.font,this.fillStyle,this.strokeStyle,this.lineWidth]) },
    restore() { [this.x,this.y,this.font,this.fillStyle,this.strokeStyle,this.lineWidth] = stack.pop() },
    translate(x,y) { this.x = x; this.y = y },
    scale(s) { this.icons.push([this.x,this.y,s*30]) },
    fillRect(x,y,w,h) { if (w > 1000) this.backgrounds.push(this.fillStyle) },
    fill() { this.fills.add(this.fillStyle) },
    stroke() { this.strokes.add(this.strokeStyle+'@'+this.lineWidth) },
    drawImage(canvas) { this.images.push(canvas) },
    measureText(name) { return {width: name.length*13} },
    strokeText(name,x,y) { this.titles.push({name,x,y,font:this.font,halo:this.strokeStyle}) },
    fillText(){},
  }
}

test('同一张底图与同一批选点数据跨大小地图、缩放和昼夜复用', t => {
  const state = getState(), original = state.minute
  const bitmap = context(), screen = context()
  let created = 0
  t.after(() => {
    state.minute = original
    delete globalThis.location
  })
  state.minute = 600
  globalThis.document = {
    createElement(tag) {
      created++
      assert.equal(tag,'canvas')
      return {getContext: () => bitmap}
    },
  }
  let base
  try {
    base = getBaseMap()
  } finally {
    delete globalThis.document
  }
  const {canvas,landmarks,pois} = base
  assert.equal(canvas.width,4404)
  assert.ok(canvas.height <= 4404)
  for (const color of ['#cfe8c4','#bfe0f5','#e7e0f3']) assert.ok(bitmap.fills.has(color),color)
  assert.ok(bitmap.strokes.has(base.palette.buildingEdge+'@1'))
  const stroked = color => [...bitmap.strokes].some(s => s.startsWith(color+'@'))
  assert.ok(stroked('#ff8a6c40') && stroked('#ffffff'))
  const mini = {cx:0,cz:0,w:120,h:120,pxPerU:.5}
  const city = fitWorldView(375,812)
  for (const minute of [601,602,1105]) {
    state.minute = minute
    blitBase(screen,mini)
    blitBase(screen,city,new LabelLayout(375,812))
    drawDynamic(screen,mini,{minimap:true})
  }
  assert.equal(screen.icons.length,0)
  assert.equal(screen.images.length,6)
  assert.deepEqual(bitmap.backgrounds,['#fbf3e6'])
  const target = landmarks.find(l => l.name === '平安金融中心')
  for (const [w,h] of [[375,812],[844,390]]) {
    const view = fitWorldView(w,h)
    const ctx = context()
    drawDynamic(ctx,view,{labels:new LabelLayout(w,h)})
    const [x,y] = worldToScreen(view,target.x,target.z)
    assert.ok(ctx.icons.some(([u,v]) => u === x && v === y))
    assert.ok(ctx.titles.some(l => l.name === target.name && l.halo === '#ffffff'))
  }
  state.minute = 1290
  blitBase(screen,mini)
  assert.ok(stroked('#3ff0ff99') && bitmap.fills.has('#2a2450'))
  for (const pxPerU of [.7, 2, 10]) {
    const view = {cx:target.x,cz:target.z,w:844,h:390,pxPerU}
    const labels = new LabelLayout(view.w,view.h)
    const ctx = context()
    drawDynamic(ctx,view,{labels})
    const [x,y] = worldToScreen(view,target.x,target.z)
    assert.ok(ctx.icons.some(([u,v,d]) => u === x && v === y && d >= 20 && d <= 30))
    const label = ctx.titles.find(l => l.name === target.name)
    assert.match(label.font,/13px .*幼圆/)
    assert.equal(label.halo,base.palette.halo)
    assert.equal(label.x,x)
    assert.ok(!labels.place(x,y,2,2))
    labels.reset(view.w,view.h)
    labels.reserve(x,y,48,44)
    const masked = context()
    drawDynamic(masked,view,{labels})
    assert.ok(!masked.icons.some(([u,v]) => u === x && v === y))
  }
  globalThis.location = {search:'?artdemo=1&art=bc&t=morning'}
  blitBase(screen,city)
  globalThis.location.search = '?artdemo=1&art=bc&t=night'
  blitBase(screen,mini)
  assert.deepEqual(bitmap.backgrounds,['#fbf3e6','#1c1838','#fbf3e6','#1c1838'])
  assert.ok(screen.images.every(image => image === canvas))
  assert.equal(created,1)
  assert.equal(getBaseMap().pois,pois)
  assert.equal(getBaseMap().landmarks,landmarks)
})
