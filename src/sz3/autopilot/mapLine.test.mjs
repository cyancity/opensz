import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { compileFunction } from 'node:vm'
import { transformSync } from 'rolldown/utils'
import { blitBase, getBaseMap, worldToScreen } from '../MapRender.js'
import { LabelLayout } from '../geo/labelLayout.js'
import { mapPalette } from '../mapBoundary/palette.js'
import { createPilot } from './control.js'
import { pilot } from './runtime.js'
import { drawPilotLine, pilotPath } from './mapLine.js'

const day = mapPalette(600), night = mapPalette(0)
const city = {cx:4,cz:-2,w:375,h:812,pxPerU:8}
const mini = {cx:4,cz:-2,w:180,h:180,pxPerU:.75}
const points = Object.freeze([
  {x:0,z:-2,s:0}, {x:4,z:-2,s:20}, {x:4,z:4,s:50},
  {x:12,z:4,s:90}, {x:12,z:-2,s:120}, {x:4,z:-2,s:160}, {x:4,z:-6,s:180},
].map(Object.freeze))
const trip = (remaining, path=points) => ({snapshot:()=>({remaining}),path:()=>path})

function screen() {
  const strokes = [], arcs = [], text = [], stack = []
  let path
  return {
    strokes, arcs, text, stack, images:0,
    save(){ stack.push([this.lineWidth,this.strokeStyle,this.fillStyle]) },
    restore(){ [this.lineWidth,this.strokeStyle,this.fillStyle] = stack.pop() },
    beginPath(){ path = [] },
    moveTo(x,y){ path.push(['M',x,y]) },
    lineTo(x,y){ path.push(['L',x,y]) },
    arc(x,y,r){ arcs.push([x,y,r]) },
    stroke(){ strokes.push({path,color:this.strokeStyle,width:this.lineWidth}) },
    fillText(...args){ text.push(args) },
    drawImage(){ this.images++ },
    rect(){}, fill(){}, fillRect(){}, setLineDash(){},
  }
}

test('大地图有行车路线时保留目标不叠画虚线，接管后从原进度恢复', () => {
  const source = readFileSync(new URL('../hud/HudMap.jsx',import.meta.url),'utf8')
  const {code,errors} = transformSync('HudMap.jsx',source,{jsx:{runtime:'classic'}})
  assert.deepEqual(errors,[])
  const body = code.replace(/^import .*$/gm,'').replace(/^export default /m,'')
  const pin = Object.freeze({name:'我的标记',pos:[4,-6]})
  const route = Object.freeze({index:1,path:[[0,0],[4,4]],target:pin})
  const state = Object.freeze({route,pin,task:Object.freeze({index:3})})
  let path
  const bindings = {LOCS:[],worldToScreen,sz:{pos:[4,-2],yaw:0},getState:()=>state,
    targetOf:s=>s.route.target,pilotPath,pilot:{snapshot:()=>({remaining:20}),path:()=>path}}
  const paint = compileFunction(body+'\nreturn drawGameplay',Object.keys(bindings))(...Object.values(bindings))
  for (path of [points,undefined,[points[0]]]) {
    const ctx = screen()
    ctx.translate=ctx.rotate=ctx.closePath=()=>{}
    paint(ctx,city,null,true)
    const lines = ctx.strokes.filter(s=>s.color==='#007c75' && s.path.length)
    if (path===points) assert.equal(lines.length,0)
    else assert.deepEqual(lines.map(s=>s.path),[[['M',187.5,406],['L',187.5,454],['L',187.5,374]]])
    assert.deepEqual(ctx.arcs,[[187.5,374,8]])
    assert.deepEqual(ctx.text,[['我的标记',187.5,393]])
  }
})

test('按米数插值，经过同一路口两次时保留中间整段转弯', () => {
  const ctx = screen()
  drawPilotLine(ctx,city,trip(145),day)
  assert.deepEqual(ctx.strokes[1].path,[
    ['M',187.5,430],['L',187.5,454],['L',251.5,454],
    ['L',251.5,406],['L',187.5,406],['L',187.5,374],
  ])
  assert.equal(ctx.strokes[0].color,day.ink)
  assert.equal(ctx.strokes[1].color,day.roof)
  assert.ok(ctx.strokes[0].width > ctx.strokes[1].width)
  assert.equal(ctx.stack.length,0)
  const repeat = screen()
  drawPilotLine(repeat,mini,trip(20),night)
  assert.deepEqual(repeat.strokes[1].path,[['M',90,90],['L',90,87]])
  assert.equal(repeat.strokes[1].color,night.roof)
  assert.deepEqual(repeat.arcs,[[90,87,9.5]])
  assert.equal(repeat.strokes.at(-1).color,night.light)
  assert.deepEqual(repeat.text,[])
})

test('大图终点环落在末点，终字避开预留区域，不误标车位，拥挤时仅保留环', () => {
  const labels = new LabelLayout(city.w,city.h)
  labels.reserve(187.5,374,82,54)
  labels.reserve(187.5,332,26,26)
  const ctx = screen()
  drawPilotLine(ctx,city,trip(0),day,labels)
  assert.deepEqual(ctx.arcs[0],[187.5,374,13])
  assert.deepEqual(ctx.text,[['终',151.5,332.5]])
  assert.equal(labels.place(151.5,332,20,20),false)
  labels.reserve(city.w/2,city.h/2,city.w,city.h)
  const full = screen()
  drawPilotLine(full,city,trip(0),day,labels)
  assert.deepEqual(full.arcs,[ctx.arcs[0]])
  assert.equal(full.text.length,0)
  assert.ok(full.strokes.every(s=>!s.path.length))
})

test('保留跨屏线段，离屏绕行后重入不抄近路，屏外无终点标识', () => {
  const ctx = screen()
  const route = [{x:-200,z:0,s:0},{x:200,z:0,s:2000},
    {x:200,z:40,s:2200},{x:-200,z:40,s:4200}]
  drawPilotLine(ctx,{...mini,cx:0,cz:0},trip(4200,route),day)
  assert.deepEqual(ctx.strokes[1].path,[
    ['M',-60,90],['L',240,90],['M',240,120],['L',-60,120],
  ])
  assert.equal(ctx.arcs.length,0)
})

test('真实控制器等待时保留路线，接管、到达与中止后不再绘制', () => {
  const car = {x:0,z:-10,yaw:0,speed:0,kind:'car',condition:100,driving:true}
  let status
  const driver = createPilot({
    plan:()=>({points,distance:180}), notify(){}, blocked:()=>false,
    follow:()=>({step:()=>({status,remaining:20,turn:0,controls:{}})}),
  })
  const tick = () => driver.tick(car,1/60,1,{},{},{})
  for (const end of ['takeover','arrived','lost','leave']) {
    assert.equal(driver.start(car,{}, {pos:[90,80]}),'')
    status = 'red'
    tick()
    const ctx = screen()
    drawPilotLine(ctx,mini,driver,day)
    assert.deepEqual(ctx.strokes[1].path,[['M',90,90],['L',90,87]])
    if (end === 'takeover') driver.takeover()
    else if (end === 'leave') driver.leave()
    else { status = end; tick() }
    const next = screen()
    drawPilotLine(next,mini,driver,day)
    assert.equal(next.strokes.length + next.arcs.length,0)
  }
})

test('两种 blitBase 调用都只在目标画布绘制，重绘时清除行程', t => {
  const base = {
    beginPath(){}, moveTo(){}, lineTo(){}, closePath(){}, fill(){}, fillRect(){},
    stroke(){}, save(){}, restore(){}, setLineDash(){},
  }
  let active = true
  t.mock.method(pilot,'snapshot',()=>active ? {remaining:145} : null)
  t.mock.method(pilot,'path',()=>points)
  const original = globalThis.document
  globalThis.document = {createElement:()=>({getContext:()=>base})}
  try { getBaseMap() }
  finally {
    if (original === undefined) delete globalThis.document
    else globalThis.document = original
  }
  for (const view of [city,mini]) {
    const ctx = screen()
    const labels = view === city ? new LabelLayout(view.w,view.h) : undefined
    blitBase(ctx,view,labels)
    assert.equal(ctx.images,1)
    assert.deepEqual(ctx.strokes[1].path[0],['M',...worldToScreen(view,4,1)])
    assert.deepEqual(ctx.arcs[0].slice(0,2),worldToScreen(view,4,-6))
    assert.equal(ctx.text.length,labels ? 1 : 0)
  }
  active = false
  const cleared = screen()
  blitBase(cleared,mini)
  assert.equal(cleared.images,1)
  assert.equal(cleared.strokes.length + cleared.arcs.length,0)
})
