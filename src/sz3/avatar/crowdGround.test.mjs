import assert from 'node:assert/strict'
import test from 'node:test'
import {drive} from '../../drive/store.js'
import {pedestrianPaths} from '../avenue/walkSafety.js'
import {safety} from './crowdGround.js'
import {bindPedestrians,hitPedestrians,personRadius} from './crowdMotion.js'
import {canSpawn,createSteering,resetPedestrian} from './crowdSteering.js'
import {SPAWN_POINT} from '../streetData.js'
import {roadSession} from '../motoring/roadSession.js'

// Futian south sidewalk, before and after the first GT3 step (metres).
const bay={kind:'car',x:-450,z:-978.9002840909092,yaw:1.5636941734822878}
const first={fromX:bay.x/5,fromZ:bay.z/5,x:-449.99702973291346/5,z:-978.9002629952621/5,
  yaw:bay.yaw,halfWidth:.188,halfLength:.46,speed:.15}
const path=pedestrianPaths.at(-1)
const player=[-91.55,-195.51]
test.beforeEach(t=>{
  const {mode,vehicle,vehicles}=drive
  t.after(()=>Object.assign(drive,{mode,vehicle,vehicles}))
})
function resident(x,lat){
  const i=path.pts.findIndex(p=>p[0]>x)
  const t=(x-path.pts[i-1][0])/(path.pts[i][0]-path.pts[i-1][0])
  const n={sw:0,dir:-1,lat,speed:.31,s:path.cum[i-1]+t*(path.cum[i]-path.cum[i-1])}
  assert.ok(safety.place(n,path,true))
  assert.equal(n.lat,lat)
  assert.ok(canSpawn(n,0,[],0,...player,SPAWN_POINT,true,-1.05))
  resetPedestrian(n)
  return n
}
function summon(t,n){
  Object.assign(drive,{mode:'walk',vehicle:null,vehicles:[bay]})
  t.after(bindPedestrians({walkers:[n],active:1}))
  const advance=createSteering(1,[path],safety)
  return driving=>{
    drive.mode=driving?'drive':'walk'
    drive.vehicle=driving?bay:null
    const {x,z}=n
    advance([n],1,.05,...(driving?[first.fromX,first.fromZ]:player),false,driving)
    assert.ok(Math.hypot(n.x-x,n.z-z)<.02)
  }
}
function local(n){
  const x=n.x-first.fromX,z=n.z-first.fromZ,s=Math.sin(bay.yaw),c=Math.cos(bay.yaw)
  return [x*c-z*s,x*s+z*c]
}
test('A summoned GT3 leaves an overlapping rear pedestrian without a strike on its first 3 mm',t=>{
  const n=resident(-90.44,-.42)
  summon(t,n)
  const [side,along]=local(n)
  assert.ok(Math.abs(side)<.188&&along<-.4&&along>-.46)
  assert.deepEqual(hitPedestrians(first),[])
  assert.equal(n.down,0)
  assert.equal(n.touching,false)
  const [hit]=hitPedestrians({...first,fromX:first.x,fromZ:first.z,x:first.fromX,z:first.fromZ,speed:-.15})
  assert.ok(hit&&hit.nx<-.99)
})
test('The automatic driver keeps moving past the side overlap but brakes on a real approach',t=>{
  const n=resident(-90.1,-.33)
  summon(t,n)
  const impacts=[],session=roadSession(event=>impacts.push(event.kind),assert.fail)
  let brakes=0
  const car={...bay,_px:bay.x,_pz:bay.z,_pyaw:bay.yaw,x:first.x*5,z:first.z*5,
    speed:first.speed,autoDriving:true,autoBrake(){brakes++},_curb:0}
  Object.assign(drive,{mode:'drive',vehicle:car,vehicles:[car]})
  const state={day:1,minute:484}
  session.advance(car,.02,state,1000)
  assert.equal(brakes,0)
  assert.deepEqual(impacts,[])
  assert.equal(car.x,first.x*5)
  car.z+=.003
  session.advance(car,.02,state,1020)
  assert.equal(brakes,1)
  // The overlap was predicted before the new step was committed.
  assert.deepEqual(impacts,[])
  assert.equal(n.down,0)
  assert.equal(n.touching,false)
  assert.equal(car.speed,0)
  assert.equal(car.x,car._px)
  assert.equal(car.z,car._pz)
})
test('A walker already beside a summoned car walks clear through boarding and parking',t=>{
  const n=resident(-90.1,-.33)
  const step=summon(t,n)
  const [side]=local(n)
  assert.ok(side<-.1&&side>-.188)
  for(let i=0;i<60;i++){
    step(i>=4&&i<36)
    if(i===4)assert.deepEqual(hitPedestrians(first),[])
  }
  const [u,v]=local(n)
  assert.ok(Math.abs(u)>=.203+personRadius||Math.abs(v)>=.485+personRadius)
  assert.equal(n.generation,1)
})
test('A walker on the curb side has an exit even at the lateral path limit',t=>{
  const walkers=[-90.42,-90.15,-90,-89.85,-89.58].map(x=>resident(x,-.53))
  for(const n of walkers){
    const step=summon(t,n)
    for(let i=0;i<80;i++)step(false)
    const [u,v]=local(n)
    assert.ok(Math.abs(u)>=.203+personRadius||Math.abs(v)>=.485+personRadius,
      JSON.stringify({u,v,lat:n.lat}))
  }
})
test('New walkers cannot spawn or walk into the car through the escape path',t=>{
  const n=resident(-89.2,-.33),step=summon(t,n)
  for(let i=0;i<48;i++){
    const driving=i>=12&&i<35
    step(driving)
    const [u,v]=local(n)
    assert.ok(Math.abs(u)>=(driving?.27:.203+personRadius)||Math.abs(v)>=(driving?.55:.485+personRadius))
    const spawn={s:n.s+first.fromX-n.x,lat:-.33,dir:-1}
    // walkerRules may fall back to the sidewalk centre during spawn.
    if(safety.place(spawn,path,true))assert.equal(spawn.lat,0)
  }
})
