import test from 'node:test'
import assert from 'node:assert/strict'
import {PerspectiveCamera} from 'three'
import {bearing,cameraBearing} from './bearing.js'
import {pose,setup} from './circleFixture.mjs'
import {meetingPath} from './meetingPath.js'
import {SPAWN} from '../locations.js'
import {cards} from './choice/cards.js'
import {roadZ} from '../avenue/axis.js'
import {registerBox} from '../collision/world.js'
import {createPresence} from './presence.js'
import {view} from '../guide/camera.js'
import {sz} from '../store.js'

const fixed=pose({x:0,z:0,yaw:0,pose:0})
const see=(fields,local=fixed)=>bearing(local,{...fixed,...fields},{})

test('原地环顾使用屏幕前方，近距离保留八方，视角不写回身体朝向',()=>{
  const camera=new PerspectiveCamera()
  const me=Object.freeze({...fixed})
  const subject=Object.freeze({...fixed,z:-.6})
  for(const [x,z,arrow] of [[0,-1,'↑'],[1,-1,'↖'],[1,0,'←'],[1,1,'↙'],
    [0,1,'↓'],[-1,1,'↘'],[-1,0,'→'],[-1,-1,'↗']]){
    camera.lookAt(x,.3,z)
    camera.updateMatrixWorld()
    const seen=bearing(me,subject,{heading:cameraBearing(camera)})
    assert.equal(seen.arrow,arrow)
    assert.equal(seen.m,3)
    assert.equal(seen.checkWalk,true)
  }
  assert.equal(see({z:-.6}).direction,'↓ 身后 · 3 米')
  assert.equal(cameraBearing(null),undefined)
  camera.rotation.set(-Math.PI/2,0,0)
  camera.updateMatrixWorld()
  assert.equal(Math.abs(cameraBearing(camera)),Math.PI)
})

test('转动镜头不产生额外网络消息，隐藏和暂离后不返回旧提示',async t=>{
  const {c,direct}=setup(t)
  const pc=await direct()
  c.publish(fixed)
  pc.data('state',{...fixed,z:2})
  const count=pc.sent.length
  assert.equal(c.relative(2,{heading:0}).direction,'↑ 前方 · 10 米')
  const seen=c.relative(2,{heading:Math.PI})
  assert.equal(seen.direction,'↓ 身后 · 10 米')
  assert.equal('x' in seen||'z' in seen||'y' in seen,false)
  assert.deepEqual(c.relative(2),{scene:'street',m:10,arrow:'↑'})
  assert.equal(pc.sent.length,count)
  c.setHidden(2,true)
  assert.deepEqual(c.relative(2,{}),{scene:'away'})
  assert.equal(c.position(2),null)
  c.setHidden(2,false)
  pc.data('state',{...fixed,scene:'roof'})
  assert.deepEqual(c.relative(2,{}),{scene:'roof'})
  pc.data('state',{...fixed,scene:'away'})
  assert.deepEqual(c.relative(2,{}),{scene:'away'})
})

test('同点、隔层、骑乘、起跳和落座都不提供虚假直走或跨层的标记',()=>{
  for(const p of [{},{x:.02},{z:.14}]){
    const s=see(p)
    assert.equal(s.arrow,'')
    assert.equal(s.direction,'')
    assert.match(s.note,/错开一步/)
    assert.equal(s.checkWalk,false)
  }
  for(const [p,match] of [[{y:1.2},/上方/],[{y:-.31},/下方/],[{pose:3,y:1},/落地/],
    [{car:3,pose:7},/车内/],[{gesture:30},/骑车/],[{gesture:31},/骑车/],[{x:1,pose:6},/座旁/]]){
    const s=see(p)
    assert.match(s.note,match)
    assert.equal(s.checkWalk,false)
    assert.doesNotMatch(s.direction,/· 0 米/)
  }
  assert.match(see({x:1},{...fixed,gesture:30}).note,/下车/)
  assert.equal(see({x:.6,y:.12}).checkWalk,true)
  assert.equal(see({z:240}).direction,'↑ 前方 · 1.2 公里')
  const roof={...fixed,scene:'roof',yaw:Math.PI}
  const guest=bearing(roof,{...roof,z:-4},{heading:0})
  assert.equal(guest.direction,'↑ 前方 · 4 米')
  assert.equal(guest.checkWalk,false)
})

test('真实福田站和四处翻卡地点可沿步道靠近，隔墙、远处、机动车道不声称可直穿',()=>{
  const [x,z]=SPAWN,other=[x+1.8,z]
  for(const [a,b] of [SPAWN,...cards.map(c=>c.pos)]){
    const near=meetingPath([a+.6,b],[a,b])
    assert.match(near.note,/可走近/)
    assert.equal(near.mark,false)
  }
  const open=meetingPath(SPAWN,other)
  assert.match(open.note,/可沿步道靠近/)
  assert.equal(open.mark,true)
  const release=registerBox({x:x+.85,z,w:.33,d:.4})
  try{
    const blocked=meetingPath(SPAWN,other)
    assert.match(blocked.note,/绕行/)
    assert.equal(blocked.mark,true)
    assert(!meetingPath(SPAWN,[x+.85,z]).mark)
  }finally{release()}
  assert.match(meetingPath(SPAWN,cards[2].pos).note,/地图/)
  assert(!meetingPath(SPAWN,[106,roadZ(106,-1)]).mark)
  assert(!meetingPath(SPAWN,null).mark)
})

test('实际同行表单从镜头读取实时方位，只给同层步道目标提供标记',async t=>{
  const {registerHooks}=await import('node:module')
  const {readFileSync}=await import('node:fs')
  const {transformSync}=await import('rolldown/experimental')
  const {createElement}=await import('react')
  const {renderToStaticMarkup}=await import('react-dom/server')
  const mock=source=>({format:'module',shortCircuit:true,source})
  const hooks=registerHooks({load(url,ctx,next){
    if(url.endsWith('/social/runtime.js'))return mock('export const circle={}')
    if(url.endsWith('/life/navigation.js'))return mock('export const markPlace=()=>null')
    if(url.endsWith('/social/Relative.jsx'))return mock(transformSync(url,readFileSync(new URL(url),'utf8'),{sourceType:'module'}).code)
    return next(url,ctx)
  }})
  t.after(()=>hooks.deregister())
  const {circle}=await import('./runtime.js')
  const {default:Relative}=await import('./Relative.jsx')
  const [x,z]=sz.pos,me={...fixed,x,z}
  const p=createPresence(()=>100)
  p.roster([{id:2,name:2,online:true}],1)
  Object.assign(circle,{relative:(id,context)=>p.relative(id,me,context),position:p.point})
  const original=view.camera
  t.after(()=>{view.camera=original})
  view.camera=new PerspectiveCamera()
  function render(fields={},east=1){
    view.camera.lookAt(east,0,0)
    view.camera.updateMatrixWorld()
    assert(p.update(2,{...me,x:x+.6,...fields}))
    return renderToStaticMarkup(createElement(Relative,{peer:{id:2,online:true},roof:false}))
  }
  assert.match(render(),/↑ 前方 · 3 米/)
  assert.match(render({},-1),/↓ 身后 · 3 米/)
  assert.match(render({x:x+1.8}),/标记碰面点/)
  assert.match(render({x}),/错开一步/)
  assert.match(render({x,y:1.2}),/朋友在上方/)
  for(const f of [{x},{x,y:1.2},{x:x+6,pose:7,car:3},{x:106,z:roadZ(106,-1)},{scene:'away'},{scene:'roof',x:0,z:1}]){
    assert.doesNotMatch(render(f),/标记碰面点|就在身边|可沿步道靠近|· 0 米/)
  }
})
