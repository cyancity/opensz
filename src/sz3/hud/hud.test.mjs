import test from 'node:test'
import assert from 'node:assert/strict'
import {directionTo,drawCalledCar} from './markers.js'
import {watchDrawer} from './drawer.js'
import {vehicleWarning} from '../carCondition.js'

test('任务方向随朝向变化，在目标点不再指向任意方向',()=>{
  const goals=[[0,-1],[1,-1],[1,0],[1,1],[0,1],[-1,1],[-1,0],[-1,-1]]
  const arrows=heading=>goals.map(goal=>directionTo([0,0],goal,heading).glyph).join('')
  assert.equal(arrows(Math.PI),'↑↗→↘↓↙←↖')
  assert.equal(arrows(-Math.PI*2),'↓↙←↖↑↗→↘')
  assert.equal(directionTo([1,2],[1,2],1).label,'已到达')
})

test('叫车坐标从米换成街景单位，近车让开玩家箭头，远车留在圆内',()=>{
  const view={w:180,h:180}
  const noop=()=>{}
  let projected,marker,depth=0
  const ctx={beginPath:noop,arc:noop,moveTo:noop,lineTo:noop,closePath:noop,
    fill:noop,stroke:noop,fillRect:noop,save(){depth++},restore(){depth--},
    translate(x,y){marker=[x,y]}}
  function project(v,x,z){
    assert.equal(v,view)
    projected=[x,z]
    return [90+x,90+z]
  }
  drawCalledCar(ctx,view,null,project)
  assert.equal(marker,undefined)
  drawCalledCar(ctx,view,{x:12,z:0},project)
  assert.deepEqual(projected,[2.4,0])
  assert.deepEqual(marker,[120,90])
  drawCalledCar(ctx,view,{x:0,z:-250},project)
  assert.deepEqual(projected,[0,-50])
  assert.deepEqual(marker,[90,40])
  drawCalledCar(ctx,view,{x:0,z:2000},project)
  assert.deepEqual(marker,[90,159])
  drawCalledCar(ctx,view,{x:0,z:0},project)
  assert.deepEqual(marker,[90,60])
  assert.equal(depth,0)
})

test('抽屉在最后一次操作后 4 秒收起，返回焦点并注销监听',t=>{
  t.mock.timers.enable({apis:['setTimeout']})
  const events=new Map()
  const inside={closest:s=>s==='[data-hud-control="task"]'}
  let closed=0,focused=false
  const doc={
    activeElement:inside,
    querySelector:()=>({focus(){focused=true}}),
    addEventListener:(name,fn)=>events.set(name,fn),
    removeEventListener:name=>events.delete(name)
  }
  const release=watchDrawer(doc,'task',()=>closed++)
  t.mock.timers.tick(3999)
  events.get('scroll')({type:'scroll',target:inside})
  t.mock.timers.tick(3999)
  assert.equal(closed,0)
  t.mock.timers.tick(1)
  assert.equal(closed,1)
  assert.ok(focused)
  release()
  assert.equal(events.size,0)
  for(const event of [{type:'keydown',key:'Escape'},{type:'pointerdown'},{type:'click'}]){
    const dispose=watchDrawer(doc,'task',()=>closed++)
    events.get(event.type)({...event,target:{closest:()=>false}})
    dispose()
  }
  t.mock.timers.tick(5000)
  assert.equal(closed,4)
})

test('车旁读卡期间保留菜单，收起卡片、点外部或 Esc 可关闭',t=>{
  t.mock.timers.enable({apis:['setTimeout']})
  const handlers=new Map()
  let shown=true,closed=0
  const doc={
    querySelector:selector=>selector==='[data-hud-control="menu"] [data-park-card]'&&shown?{}:null,
    addEventListener:(event,fn)=>handlers.set(event,fn),
    removeEventListener:event=>handlers.delete(event),
  }
  let release=watchDrawer(doc,'menu',()=>closed++)
  for(let i=0;i<3;i++)t.mock.timers.tick(4000)
  assert.equal(closed,0)
  shown=false
  t.mock.timers.tick(4000)
  assert.equal(closed,1)
  release()
  shown=true
  for(const event of [{type:'keydown',key:'Escape'},{type:'pointerdown'}]){
    release=watchDrawer(doc,'menu',()=>closed++)
    handlers.get(event.type)({...event,target:{closest:()=>false}})
    release()
  }
  assert.equal(closed,3)
  assert.equal(handlers.size,0)
})

test('车辆故障按设备给出下车提示，车损阈值不漏报',()=>{
  assert.match(vehicleWarning(0,true),/点.*下车/)
  assert.doesNotMatch(vehicleWarning(0,true),/F/i)
  assert.match(vehicleWarning(0,false),/F/)
  assert.match(vehicleWarning(30,true),/40/)
  assert.match(vehicleWarning(50,true),/烟/)
  assert.equal(vehicleWarning(51,true),'')
})
