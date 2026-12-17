import test from 'node:test'
import assert from 'node:assert/strict'
import {Frustum,Matrix4,PerspectiveCamera,Sphere,Vector3} from 'three'
import {EDGE,roadZ,turnAt} from '../avenue/axis.js'
import {safety} from './crowdGround.js'
import {createSteering,crowdPaths,crowdCandidates} from './crowdSteering.js'
import {bindPedestrians,keepSpeaker,waveBack} from './crowdMotion.js'
import {crowdRadius,makeCrowd} from './crowd.js'
import {createPopulation,crowdLimits,freezePopulation} from './crowdPopulation.js'
import {createSupply} from './crowdSupply.js'
import {gesturePose} from './gestures.js'
import {phoneLens} from '../hand/state.js'

const candidates=crowdCandidates(safety)
const sidewalk=x=>roadZ(x,1)+EDGE+.6
function setup(t,count=50,ground=safety){
  let seed=84
  t.mock.method(Math,'random',()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296))
  const population=createPopulation(candidates,ground)
  const state={walkers:Array.from({length:count},()=>({placed:false})),active:0,time:0}
  const camera=new PerspectiveCamera(72,375/812,.014,380)
  const ball=new Sphere(new Vector3(),.73),clip=new Matrix4(),frustum=new Frustum()
  const view=(x,sign=1)=>{
    camera.position.set(x,.46,sidewalk(x))
    camera.lookAt(x+sign,.46,sidewalk(x+sign))
    camera.updateMatrixWorld()
    frustum.setFromProjectionMatrix(clip.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse))
  }
  const refresh=(x,sign=1,frozen=false,active=count,walking=true)=>{
    view(x,sign)
    state.time+=.5
    population.refresh(state,active,x,sidewalk(x),1,480,-sign*Math.PI/2,camera,0,frozen,walking)
    state.active=active
  }
  const visible=n=>{
    ball.center.set(n.x,n.y+.182,n.z)
    return ball.center.distanceTo(camera.position)<=crowdRadius(0)&&frustum.intersectsSphere(ball)
  }
  return {state,walkers:state.walkers,camera,view,refresh,visible}
}

test('A low-tier walk with two camera reversals only exchanges unseen pedestrians, outside 11 m',t=>{
  assert.deepEqual(crowdLimits,[50,95,165,260])
  const {state,walkers,camera,refresh,visible}=setup(t)
  const advance=createSteering(50,crowdPaths,safety),render=makeCrowd(50)
  t.after(()=>render.dispose())
  const quality={traffic:0,distance:0,effects:0}
  let changes=0,near=0,empty=0,peak=0
  for(let frame=0;frame<172;frame++){
    const x=73+frame*.5,z=sidewalk(x),sign=frame>=58&&frame<65?-1:1
    const before=walkers.map(n=>({...n}))
    refresh(x,sign)
    assert.equal(state.active,50)
    let closest=Infinity
    for(let i=0;i<walkers.length;i++){
      const n=walkers[i],old=before[i]
      if(!n.placed)continue
      closest=Math.min(closest,Math.hypot(n.x-x,n.z-z)*5)
      if(!frame||old.generation===n.generation)continue
      changes++
      for(const actor of [old,n]){
        if(!actor.placed)continue
        assert.ok(Math.hypot(actor.x-x,actor.z-z)*5>11)
        assert.equal(visible(actor),false)
      }
      assert.ok(!(state.time-old.lastShown<2.5))
      assert.ok(n.z<roadZ(n.x,-1)-EDGE||n.z>roadZ(n.x,1)+EDGE)
      assert.ok(!turnAt(n.x,n.z,.06))
    }
    render.update(walkers,50,camera,quality,state.time)
    if(closest<=8)near++
    empty=closest>20?empty+2.5:0
    peak=Math.max(peak,empty)
    for(let i=0;i<5;i++)advance(walkers,50,.1,x,z,false,false,state.time+i*.1)
  }
  assert.ok(changes>8,'exercise the supply logic')
  assert.ok(peak<55,'avoid repeated 70+ m gaps, got '+peak)
  assert.ok(near>45,'maintain people within street chat range, got '+near)
})

test('A recent sighting, active exchanges and the real camera radius protect both sides of a replacement',t=>{
  const {view,camera}=setup(t)
  const s=createSupply(candidates,crowdPaths)
  view(90)
  const actor={x:71,z:sidewalk(71),y:.125,placed:true}
  s.observe(camera,0,90,sidewalk(90),-Math.PI/2)
  assert.ok(s.away(actor,7))
  for(const key of ['friendId','down','away','touching','chat','answer']){
    assert.equal(s.away({...actor,[key]:1},7),false,key)
  }
  assert.equal(s.away({...actor,lastShown:5},7),false)
  assert.equal(s.away({...actor,routine:{mode:2}},7),false)
  assert.equal(s.safe({...actor,x:88,z:sidewalk(88)}),false)
  const ahead={...actor,x:135,z:sidewalk(135)}
  assert.equal(s.safe(ahead),false)
  const unseen={...actor,x:144,z:sidewalk(144)}
  assert.ok(s.safe(unseen))
  s.observe(camera,1,90,sidewalk(90),-Math.PI/2)
  assert.equal(s.safe(unseen),false,'a higher draw distance keeps the same actor visible')
})

test('Panel, selfie and photo holds suppress turnover and greetings remain attached to the same generation',t=>{
  assert.ok(!freezePopulation({}))
  for(const key of ['panel','ride','portrait'])assert.ok(freezePopulation({[key]:true}))
  const id=gesturePose.id,active=phoneLens.active
  try{
    gesturePose.id='selfie'
    assert.ok(freezePopulation({}))
    gesturePose.id=null
    phoneLens.active=true
    assert.ok(freezePopulation({}))
  }finally{gesturePose.id=id;phoneLens.active=active}
  const {state,walkers,refresh}=setup(t)
  refresh(73)
  t.after(bindPedestrians(state))
  const before=walkers.map(n=>n.generation)
  refresh(135,1,true)
  assert.deepEqual(walkers.map(n=>n.generation),before)
  const [a,b]=walkers
  assert.ok(keepSpeaker({id:'0',generation:a.generation},a.x,a.z))
  assert.equal(waveBack(b.x,b.z,b.yaw,1.6,{id:'1',generation:b.generation}),'1')
  a.chat=b.chat=b.answer=0
  for(let i=0;i<12;i++)refresh(109+i*.5)
  assert.equal(a.generation,before[0])
  assert.equal(b.generation,before[1])
  assert.ok(walkers.some((n,i)=>n.generation!==before[i]))
})

test('A blocked placement leaves the whole actor untouched. Inactive slots do not reappear on a quality increase',t=>{
  let blocked=false
  const ground={place:(...args)=>!blocked&&safety.place(...args)}
  const {walkers,refresh}=setup(t,95,ground)
  refresh(73)
  const before=structuredClone(walkers)
  blocked=true
  refresh(146)
  assert.deepEqual(structuredClone(walkers),before)
  refresh(146,1,false,50)
  refresh(146,1,true,95)
  assert.ok(walkers.slice(50).every(n=>!n.placed))
  assert.deepEqual(structuredClone(walkers.slice(0,50)),before.slice(0,50))
})

test('Optional redistribution waits for movement and attempts at most one successful change per second',t=>{
  const {view,camera}=setup(t)
  const s=createSupply(candidates,crowdPaths)
  const all=candidates.map((_,i)=>i)
  const actors=Array.from({length:50},(_,i)=>({x:35-i,z:sidewalk(35-i),y:.125,placed:true}))
  let now=0,last=-Infinity,added=0
  function offer(i,c){
    assert.ok(now-last>=1)
    assert.ok(candidates.includes(c))
    actors[i].reservedUntil=now+20
    added++
    last=now
    return true
  }
  function tick(x){
    view(x)
    now+=.5
    const z=sidewalk(x)
    const local=all.filter(i=>Math.hypot(candidates[i].x-x,candidates[i].z-z)<9)
    s.observe(camera,0,x,z,-Math.PI/2)
    s.choose(actors,actors.length,now,local,all,offer)
  }
  for(let i=0;i<10;i++)tick(90)
  assert.equal(added,0)
  for(let i=0;i<20;i++)tick(90+i*.5)
  assert.ok(added>=3&&added<=10)
  const changes=added
  tick(150)
  assert.equal(added,changes,'a location jump is not a walk')
})
