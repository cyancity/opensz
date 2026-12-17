import assert from 'node:assert/strict'
import test from 'node:test'
import {walkPath} from '../avenue/walkSafety.js'
import {canSpawn,createSteering,resetPedestrian} from './crowdSteering.js'
import {avoidPeople,bindPedestrians,getPedestrians,hitPedestrians,nearestPedestrian,placeQAPedestrian,
  personRadius,playerRadius,waveBack} from './crowdMotion.js'
import {SPAWN_POINT} from '../streetData.js'

const paths=[walkPath([[0,-10],[0,10]])]
const safety={place(p){
  p.x=-p.lat;p.z=p.s-10;p.y=.075;p.yaw=p.dir===1?0:Math.PI
  return Math.abs(p.x)<=.66
}}
function walker(z=0,dir=1,lat=0){
  const n={s:z+10,speed:.31,dir,lat,sw:0}
  safety.place(n)
  resetPedestrian(n)
  return n
}
function setup(t,walkers,free=()=>true){
  const sim={walkers,active:walkers.length,free}
  const advance=createSteering(walkers.length,paths,safety)
  t.after(bindPedestrians(sim))
  return (x=10,z=20,dt=.05,grace=false)=>advance(walkers,walkers.length,dt,x,z,grace)
}

test('No respawn inside two metres at Futian, beside the player, or between camera and player',()=>{
  const point={x:14,z:26}
  const allowed=(x,z,initial=true,others=[])=>canSpawn({x,z},3,others,others.length,point.x,point.z,SPAWN_POINT,initial,0)
  for(let a=0;a<6.28;a+=.1){
    const dx=.3999*Math.cos(a),dz=.3999*Math.sin(a)
    assert.ok(!allowed(point.x+dx,point.z+dz))
    assert.ok(!allowed(SPAWN_POINT.x+dx,SPAWN_POINT.z+dz,false))
  }
  assert.ok(!allowed(14,27.25))
  assert.ok(allowed(14,24.75))
  assert.ok(!allowed(14,24.75,true,[{placed:true,x:14.05,z:24.75}]))
})
test('Player capsule clips swept movement, slides past a shoulder and respects solids and height',t=>{
  const n=walker()
  const pos=[0,1],gap=playerRadius+personRadius
  setup(t,[n],(x,z)=>x<.16)
  assert.ok(avoidPeople(pos,0,-1))
  assert.ok(pos[1]<-gap&&pos[1]>-gap-.001)
  const glancing=[.093,.035]
  assert.ok(avoidPeople(glancing,.093,-.2))
  assert.ok(glancing[0]>.1&&Math.hypot(...glancing)>=gap)
  const high=[0,.24]
  assert.equal(avoidPeople(high,0,-.24,.4),false)
  const denied=[.095,.4]
  avoidPeople(denied,.095,-.28)
  assert.ok(denied[0]<.16&&Math.hypot(...denied)>=gap)
})
test('Head-on walkers steer around each other, a still player and the spawn envelope',t=>{
  const a=walker(-1),b=walker(1,-1)
  const step=setup(t,[a,b])
  for(let i=0;i<180;i++){
    step()
    assert.ok(Math.hypot(a.x-b.x,a.z-b.z)>=2*personRadius-1e-9)
  }
  assert.ok(a.z>b.z&&a.dir===1&&b.dir===-1)
  const c=walker(-1)
  const pass=setup(t,[c])
  for(let i=0;i<175;i++){
    pass(0,0,.05,i<160)
    assert.ok(Math.hypot(c.x,c.z)>=(i<160?.4:personRadius+playerRadius)-1e-9)
  }
  assert.ok(c.z>0)
})
test('A wave is answered by a visible-facing nearby walker, then the route resumes',t=>{
  const near=walker(.56),behind=walker(-.2)
  const step=setup(t,[near,behind])
  assert.equal(nearestPedestrian(0,0).id,'1')
  assert.equal(nearestPedestrian(0,0,.12),null)
  assert.ok(Object.isFrozen(getPedestrians())&&Object.isFrozen(getPedestrians()[0]))
  assert.equal(waveBack(0,0,0),'0')
  for(let i=0;i<18;i++)step()
  assert.ok(near.wave>.95&&Math.cos(near.yaw)<-.95)
  assert.ok(!behind.wave)
  for(let i=0;i<66;i++)step()
  assert.ok(near.z>.57&&!near.wave)
})
test('Swept vehicle reports each contact once, then recovery and a safe walking departure',t=>{
  const n=walker(),step=setup(t,[n])
  const car={x:0,z:1.2,fromX:0,fromZ:-1.1,yaw:0,halfWidth:.194,halfLength:.447,speed:19}
  assert.equal(hitPedestrians({...car,speed:0}).length,0)
  const [first]=hitPedestrians(car)
  assert.ok(first&&first.t>0&&first.t<.5&&first.nz>.99)
  assert.equal(hitPedestrians(car).length,0)
  assert.equal(nearestPedestrian(0,0),null)
  for(let i=0;i<12;i++)step()
  assert.ok(n.fall>.95&&n.z>0)
  assert.equal(hitPedestrians(car).length,0)
  hitPedestrians({...car,fromZ:1.2,z:2})
  for(let i=0;i<59;i++)step()
  assert.ok(!n.fall&&!n.down&&n.z>.3&&n.away>0)
  assert.equal(hitPedestrians({...car,fromX:-2,x:2,fromZ:n.z,z:n.z,yaw:Math.PI/2}).length,1)
})
test('Rounded vehicle corners reject a nearby diagonal miss',t=>{
  setup(t,[walker()])
  const car={yaw:0,halfWidth:.2,halfLength:.5,speed:6}
  assert.equal(hitPedestrians({...car,x:-.25,z:-.55}).length,0)
  const [corner]=hitPedestrians({...car,x:-.24,z:-.54})
  assert.ok(Math.abs(corner.nx-Math.SQRT1_2)<1e-8&&Math.abs(corner.nz-corner.nx)<1e-8)
})

test('Only inward travel strikes a pre-existing side, bumper or round corner overlap',t=>{
  const car={yaw:0,fromX:0,fromZ:0,halfWidth:.188,halfLength:.46,speed:.1}
  for(const [x,z,dx,dz] of [
    [.22,0,.0001,0],[-.22,.1,-.0001,0],[0,.5,0,.0001],[0,-.5,0,-.0001],
    [.22,-.49,.0001,-.0001],
  ]){
    const n=walker(z,1,-x)
    setup(t,[n])
    assert.deepEqual(hitPedestrians({...car,x:-dx,z:-dz}),[])
    assert.equal(n.touching,false)
    assert.equal(n.down,0)
    const [hit]=hitPedestrians({...car,x:dx,z:dz,speed:dz<0?-.1:.1})
    assert.ok(hit&&hit.t===0&&hit.nx*dx+hit.nz*dz>0)
    assert.equal(hitPedestrians({...car,x:dx,z:dz}).length,0)
  }
})
test('A parallel pass keeps the walker upright, lateral drift and a new bumper contact still hit',t=>{
  const car={yaw:0,fromX:0,fromZ:0,halfWidth:.188,halfLength:.46,speed:4}
  const side=walker(0,1,-.22),front=walker(.5201)
  setup(t,[side,front])
  const hits=hitPedestrians({...car,x:0,z:.0002})
  assert.deepEqual(hits.map(h=>h.id),['1'])
  assert.ok(hits[0].t>0&&hits[0].t<1)
  assert.equal(side.down,0)
  const [drift]=hitPedestrians({...car,x:.001,z:.04})
  assert.equal(drift.id,'0')
  assert.equal(drift.nx,1)
})
test('Parking and a fully blocked step do not consume the next actual impact',t=>{
  const car={yaw:0,fromX:0,fromZ:0,x:0,z:0,halfWidth:.188,halfLength:.46,speed:0}
  const n=walker(.5)
  setup(t,[n])
  assert.deepEqual(hitPedestrians(car),[])
  assert.deepEqual(hitPedestrians({...car,speed:.15}),[])
  assert.equal(n.touching,false)
  assert.equal(hitPedestrians({...car,z:.0001,speed:.15}).length,1)
})

test('QA stages one walker briefly without creating a browser command or altering the path',t=>{
  t.mock.timers.enable({apis:['setTimeout']})
  const n=walker(-3),step=setup(t,[n])
  const params={x:3,z:4,y:.097,yaw:Math.PI}
  assert.equal(placeQAPedestrian({...params,x:NaN}),null)
  assert.equal(placeQAPedestrian({...params,y:'0.1'}),null)
  const placed=placeQAPedestrian(params)
  assert.equal(placed.id,'0')
  assert.ok(Object.isFrozen(placed))
  assert.equal(placeQAPedestrian(params),null)
  for(let i=0;i<15;i++){
    step();t.mock.timers.tick(50)
    assert.deepEqual([n.x,n.z,n.y,n.yaw],[3,4,.097,Math.PI])
  }
  assert.equal(n.s,7)
  t.mock.timers.tick(110)
  assert.equal(getPedestrians().length,0)
  assert.equal(globalThis.__cityQA,undefined)
})
test('QA uses the real vehicle sweep and finishes recovery, without expiring a recycled slot',t=>{
  t.mock.timers.enable({apis:['setTimeout']})
  const n=walker(-3),step=setup(t,[n])
  const target=placeQAPedestrian({x:0,z:.85,yaw:Math.PI})
  const [hit]=hitPedestrians({fromX:0,fromZ:0,x:0,z:.6,yaw:0,halfWidth:.19,halfLength:.45,speed:8})
  assert.equal(hit.id,target.id)
  for(let i=0;i<22;i++){step();t.mock.timers.tick(50)}
  assert.equal(n.fall,1)
  assert.equal(getPedestrians()[0].status,'recovering')
  for(let i=0;i<38;i++){step();t.mock.timers.tick(50)}
  assert.equal(n.down,0)
  assert.equal(n.placed,false)
  resetPedestrian(n)
  assert.ok(placeQAPedestrian({x:0,z:1}))
  resetPedestrian(n)
  t.mock.timers.tick(900)
  assert.equal(n.placed,true)
})
test('A production browser-like global cannot stage a walker even on a QA-shaped URL',t=>{
  const n=walker()
  setup(t,[n])
  const original=Object.getOwnPropertyDescriptor(globalThis,'window')
  t.after(()=>{if(original)Object.defineProperty(globalThis,'window',original);else delete globalThis.window})
  globalThis.window={location:{hostname:'localhost',search:'?qa=1&profile=qa'},__cityQA:{read(){}}}
  assert.equal(placeQAPedestrian({x:0,z:1}),null)
  assert.equal(n.z,0)
})
