import test from 'node:test'
import assert from 'node:assert/strict'
import {safety} from './crowdGround.js'
import {onCrossing} from './ambience/crossings.js'
import {createFlow,stepFlow,STOP_GAP,yieldCrossing} from '../avenue/trafficFlow.js'
import {bindTraffic} from '../avenue/mobileCollision.js'
import {FUHUA} from '../avenue/fuhuaTraffic.js'
import {fuhua} from '../avenue/trafficSignals.js'
import {stopLine} from '../avenue/signalTiming.js'
import {createQueueRelease} from './queueRelease.js'
import {crowdPaths,createSteering,resetPedestrian,trySpawn} from './crowdSteering.js'
import {sampleAlong} from '../streetData.js'

const approaches=crowdPaths.filter(p=>p.approach)
function walker(path,s=1,lat=-.15){
  const n={sw:crowdPaths.indexOf(path),s,lat,speed:.3,dir:-1,style:{phase:1}}
  assert.ok(safety.place(n,path,true))
  resetPedestrian(n,1,720)
  n.routine.again=10
  return n
}
const angle=n=>Math.atan2(Math.sin(n.yaw-n.course),Math.cos(n.yaw-n.course))

test('All four approaches have real spawn samples and clear pavement up to the landing',t=>{
  t.mock.method(Math,'random',()=>.4)
  assert.equal(approaches.length,4)
  for(const path of approaches){
    const samples=sampleAlong(path.pts,4)
    assert.ok(samples.length&&samples.every(p=>safety.candidate(p.x,p.z)))
    const spawn={sw:crowdPaths.indexOf(path),s:2}
    const [x,z]=path.pts[0],local={}
    assert.ok(trySpawn(local,spawn,safety,0,[],0,x,z+6,true,0))
    assert.equal(local.sw,spawn.sw)
    assert.ok(!trySpawn({},spawn,safety,0,[],0,local.x,local.z,true,0))
    const n=walker(path,2)
    for(let k=40;k>=0;k--){
      n.s=k*.05
      assert.ok(safety.place(n,path))
      assert.ok(!onCrossing(n.x,n.z))
      assert.equal(FUHUA.crossingAt(n.x,n.z),null)
    }
  }
})

test('Actual queues release independently at 23 and 31 s, with a brief glance and no crossing',t=>{
  const flow=createFlow(fuhua.stops,fuhua.color,FUHUA)
  t.after(bindTraffic(flow))
  const cases=approaches.map(path=>{
    const n=walker(path,1.3)
    const stop=fuhua.stops.find(s=>Math.abs(s.x-n.x)<11)
    return {n,green:fuhua.period-stop.offset,advance:createSteering(1,crowdPaths,safety),
      px:n.x,pz:n.z+2,peak:0,shortest:1}
  })
  for(let k=1;k<=660;k++){
    const seconds=k/20
    stepFlow(flow,seconds,.05)
    for(const c of cases){
      const {n,green,advance,px,pz}=c
      if(seconds<green-1||seconds>green+1.6)continue
      const before=n.s
      advance([n],1,.05,px,pz,false,false,seconds)
      const stride=(before-n.s)/(.05*n.speed)
      assert.ok(stride>.54&&stride<1.001)
      assert.ok(!yieldCrossing(flow,n.x,n.z)&&!onCrossing(n.x,n.z))
      assert.equal(n.lat,n.homeLat)
      if(seconds<green+.2||seconds>green+1.4){
        assert.ok(Math.abs(angle(n))<.04)
        assert.ok(stride>.99)
      }
      c.peak=Math.max(c.peak,angle(n))
      c.shortest=Math.min(c.shortest,stride)
    }
  }
  for(const {peak,shortest} of cases){
    assert.ok(peak>.6&&shortest<.59)
  }
})

function fixture(){
  const stop=fuhua.stops[0],green=fuhua.period-stop.offset,dir=-1
  const n=walker(approaches[0])
  const half=.46,x=stopLine(stop,dir)-dir*(STOP_GAP+half)
  const car={x,half,v:0,brake:1}
  const row={road:FUHUA,dir,lane:2,cars:[{...car,x:x+2},car]}
  const lanes=[row]
  let reads=0
  const release=createQueueRelease(()=>{reads++;return lanes})
  const sample=(t,people=[n],px=n.x,pz=n.z+2)=>
    release.sample(green+t,px,pz,people,people.length)
  function roll(){
    Object.assign(car,{v:.23,brake:0,x:x-.05})
  }
  return {green,n,car,row,lanes,release,sample,roll,reads:()=>reads}
}

test('Only sample nearby at 5 Hz around the correct light, once for the crowd',()=>{
  const f=fixture()
  for(let k=-40;k<=-1;k++)f.sample(k/20,[f.n],0,0)
  assert.equal(f.reads(),0)
  const g=fixture()
  for(let k=-200;k<=-20;k++)g.sample(k/20)
  assert.ok(g.reads()>0&&g.reads()<=4)
  const h=fixture()
  const people=Array.from({length:50},()=>h.n)
  for(let k=-20;k<0;k++)h.sample(k/20,people)
  assert.equal(h.reads(),5)
  h.car.v=.12;h.car.brake=.48
  assert.equal(h.sample(.2),null)
  h.roll()
  assert.equal(h.sample(.4),h.n)
  assert.equal(h.sample(.6),h.n)
  assert.equal(h.sample(1.1),null)
  assert.equal(h.reads(),7)
})

test('No first sight, swap, follower, false start, stale observation or other road',()=>{
  const fresh=fixture()
  fresh.roll()
  assert.equal(fresh.sample(.2),null)
  for(const change of [
    f=>{f.row.cars=[]},
    f=>{f.row.cars[1]={...f.car}},
    f=>{f.row.road={id:'other'}},
    f=>{f.row.dir=1},
    f=>{f.row.lane=1},
    f=>{f.car.x=stopLine(fuhua.stops[1],-1)+.7},
    f=>{f.car.brake=1},
    f=>{f.car.v=0},
    f=>{f.sample(0,[f.n],0,0)},
  ]){
    const f=fixture()
    assert.equal(f.sample(-.2),null)
    f.roll()
    change(f)
    assert.equal(f.sample(.2),null)
  }
  const f=fixture()
  f.sample(-.2)
  Object.assign(f.row.cars[0],{v:.2,brake:0})
  assert.equal(f.sample(.2),null)
  f.roll()
  assert.equal(f.sample(.9),null)
  const red=fixture()
  red.sample(-.6)
  red.roll()
  assert.equal(red.sample(-.4),null)
  assert.equal(red.sample(0),null)
})

test('Select only an approaching ordinary walker by this landing and close to the player',()=>{
  const f=fixture(),n=f.n
  const people=[walker(approaches[1]),walker(approaches[2]),walker(approaches[0],4),
    ...[{course:-n.course},{paused:true},{placed:false},{down:1},{chat:1},{answer:1},
      {steerTime:.1},{away:1},{residentId:0},{friendId:0},{routine:{jog:true}},
      {routine:{mode:2}},{routine:null},{z:n.z-2}].map(fields=>({...n,...fields}))]
  f.sample(-.2,people)
  f.roll()
  assert.equal(f.sample(.2,people),null)
  const g=fixture()
  g.sample(-.2)
  g.roll()
  assert.equal(g.sample(.2,[g.n],g.n.x,g.n.z+5),null)
})

test('A new neighbour, avoidance, interaction or recycled slot cancels the entire glance',()=>{
  for(const cause of ['neighbour','player','driver','steerTime','generation','answer','away']){
    const f=fixture(),{n,green,release}=f
    f.sample(-.2)
    f.roll()
    assert.equal(f.sample(.2),n)
    assert.ok(release.glance(n,green+.5,n.x,n.z+2,false,[])>.99)
    if(cause in n)n[cause]++
    const dz=cause==='player' ? .4 : cause==='driver' ? 1.5 : 2
    const near=cause==='neighbour'?[{}]:[]
    assert.equal(release.glance(n,green+.51,n.x,n.z+dz,cause==='driver',near),0)
    assert.equal(f.sample(.55),null)
  }
})

test('One observer out of two, with normal steering restored on the very first avoidance step',t=>{
  const {green,lanes,roll}=fixture()
  t.after(bindTraffic({lanes}))
  const n=walker(approaches[0],.52),other=walker(approaches[0],1.5)
  const people=[n,other]
  const advance=createSteering(2,crowdPaths,safety)
  function step(time,x=n.x,z=n.z+2){
    advance(people,2,.05,x,z,false,false,green+time)
  }
  step(-.2)
  roll()
  step(.2)
  for(let k=5;k<=9;k++)step(k/20)
  assert.ok(angle(n)>.5)
  assert.ok(Math.abs(angle(other))<.01)
  const baseline=structuredClone(people)
  const x=n.x+.38*Math.sin(n.course),z=n.z+.38*Math.cos(n.course)
  createSteering(2,crowdPaths,safety)(baseline,2,.05,x,z)
  step(.5,x,z)
  assert.ok(n.steerTime>0)
  assert.deepEqual(people,baseline)
})
