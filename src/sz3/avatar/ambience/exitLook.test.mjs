import test from 'node:test'
import assert from 'node:assert/strict'
import {PerspectiveCamera} from 'three'
import {stationFootway,onVerifiedWalk} from '../../../maps/verifiedFootways.js'
import {expoGate,expoArrival} from '../../geo/expoMetro.js'
import {exitPanels} from '../../geo/metroDetail.js'
import {sampleAlong,SIDEWALK_W,SPAWN_POINT} from '../../streetData.js'
import {pedestrianPaths} from '../../avenue/walkSafety.js'
import {nearestDock} from '../../cycling/docks.js'
import {safety} from '../crowdGround.js'
import {makeCrowd,walkerStyle} from '../crowd.js'
import {createSteering,resetPedestrian,canSpawn} from '../crowdSteering.js'

const sw=pedestrianPaths.findIndex(p=>p.pts===stationFootway)
const path=pedestrianPaths[sw]
const candidate=sampleAlong(path.pts,4).find(p=>p.z>expoGate.z+2&&safety.candidate(p.x,p.z))
const [px,pz]=expoArrival.pos
const c=Math.cos(expoGate.yaw),s=Math.sin(expoGate.yaw)
const [,front,back]=exitPanels(expoGate)
const side=(front.x+back.x)/2
const boardX=expoGate.x+side*c+front.z*s,boardZ=expoGate.z-side*s+front.z*c

// People.jsx samples the pavement every 4 u, then jitters s by up to 1.905.
// Use real placement, including fallback to centre, and ordinary style seeds.
function walker({offset=0,dir=-1,random=.16,lateral=.6,speed=.305}={}){
  const n={sw,s:path.len*candidate.t+offset,dir,speed,
    lat:dir*(.105+lateral*(SIDEWALK_W/2-.355)),style:walkerStyle(0,()=>random)}
  assert.ok(safety.place(n,path,true))
  assert.ok(canSpawn(n,0,[],0,px,pz,SPAWN_POINT,true,expoArrival.yaw))
  resetPedestrian(n,0,750)
  return n
}

test('D 口真实候选点北行，持手机者边走边认双面立牌，3.4 秒后沿原线离开',()=>{
  for(const speed of [.226,.368])for(const lateral of [.04,.6]){
    const n=walker({speed,lateral,offset:1.25})
    const advance=createSteering(1,pedestrianPaths,safety)
    const r=n.routine,lat=n.lat
    assert.equal(r.carry,1)
    assert.equal(lat===0,lateral===.6)
    let frames=0,starts=0
    for(let i=0;i<145;i++){
      const before=n.s,reading=r.readingExit
      advance([n],1,.1,px,pz)
      if(n.z<pz+.6)break
      assert.ok(n.placed&&!n.paused&&n.sw===sw&&n.lat===lat)
      assert.ok(Math.abs(before-n.s-speed*.1)<1e-9)
      if(!r.readingExit)continue
      if(!reading)starts++
      frames++
      assert.equal(r.mode,1)
      assert.ok(onVerifiedWalk(n.x,n.z)&&n.z>expoGate.z+.85&&!nearestDock(n.x,n.z))
      const yaw=Math.atan2(boardX-n.x,boardZ-n.z)
      assert.ok(Math.abs(Math.sin(r.face-yaw))<.004&&Math.cos(r.face-yaw)>0)
    }
    assert.equal(starts,1)
    assert.ok(frames===34||frames===35)
    assert.equal(r.mode,0)
  }
})

test('同一站口候选点按原生成范围采样，只有部分普通路人认牌',t=>{
  let seed=54,seen=0
  const random=()=>(seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296
  for(let i=0;i<96;i++){
    const n={sw,s:path.len*candidate.t+(random()-.5)*3.81,dir:random()<.5?-1:1}
    n.lat=n.dir*(.105+random()*(SIDEWALK_W/2-.355))
    if(!safety.place(n,path,true)||!canSpawn(n,i,[],0,px,pz,SPAWN_POINT,true,expoArrival.yaw))continue
    n.speed=.226+.143*random()
    n.style=walkerStyle(i,random)
    resetPedestrian(n,i,750)
    const advance=createSteering(1,pedestrianPaths,safety)
    for(let j=0;j<80;j++){
      advance([n],1,.1,px,pz)
      if(!n.routine.readingExit)continue
      assert.equal(n.dir,-1)
      assert.equal(n.routine.carry,1)
      seen++
      break
    }
  }
  assert.ok(seen>0&&seen<24)
  t.diagnostic('固定种子，96 次独立生成尝试，8 秒内认牌 '+seen+' 次')
})

test('近景实例保留步频、步相和肩包，跨 8 秒仍朝向立牌，收手后恢复普通手机步态',t=>{
  const n=walker(),crowd=makeCrowd(1)
  t.after(()=>crowd.dispose())
  const camera=new PerspectiveCamera(68,1,.014,380)
  const advance=createSteering(1,pedestrianPaths,safety)
  for(let i=0;i<150;i++)advance([],0,.05,px,pz)
  let frames=0
  for(let i=1;i<=90;i++){
    const time=7.5+i*.05
    advance([n],1,.05,px,pz)
    camera.position.set(n.x,.36,n.z+1.4)
    crowd.update([n],1,camera,{traffic:0,distance:0,effects:0},time)
    const mesh=crowd.group.children[n.style.female?5:4]
    assert.equal(mesh.count,1)
    const gait=mesh.geometry.attributes.iGait
    assert.equal(gait.getX(0),Math.fround(n.style.phase))
    assert.equal(gait.getY(0),Math.fround(n.speed*25.36))
    const payload=gait.getZ(0)
    assert.equal(Math.floor(payload),n.style.bag+2)
    const cue=(payload%1)*65536
    if(!n.routine.readingExit){assert.equal(cue,0);continue}
    frames++
    const age=(time-cue%512/64)%8
    const turn=(Math.floor(cue/512)-32)/64
    assert.ok(Math.abs(age-(time-n.routine.start))<.016)
    assert.ok(Math.abs(n.yaw+turn-n.routine.face)<.009)
  }
  assert.ok(frames>=67&&frames<=69)
  assert.equal(n.routine.mode,0)
})

test('玩家迎面靠近当帧收手并侧让，车辆、近邻和交谈也会中断，本次经过不重播',()=>{
  for(const cause of ['player','car','neighbour','chat']){
    const n=walker({offset:.6}),advance=createSteering(2,pedestrianPaths,safety)
    for(let i=0;i<8;i++)advance([n],1,.1,px,pz)
    assert.ok(n.routine.readingExit)
    const lat=n.lat
    if(cause==='chat')n.chat=.2
    if(cause==='neighbour'){
      const other=walker()
      other.s=n.s+.24
      assert.ok(safety.place(other,path,true))
      advance([n,other],2,.1,px,pz)
    }else if(cause==='player'){
      advance([n],1,.1,n.x,n.z-.37)
      assert.ok(n.steerTime>0&&n.lat!==lat&&!n.paused)
    }else advance([n],1,.1,n.x+1,n.z,false,cause==='car')
    assert.equal(n.routine.mode,0)
    assert.ok(!n.routine.readingExit)
    for(let i=0;i<30;i++){
      advance([n],1,.1,px,pz)
      assert.ok(!n.routine.readingExit)
    }
  }
})

test('同一条步道只选一人，南行、空手、居民和好友不认牌',()=>{
  const a=walker(),b=walker({offset:.88})
  const advance=createSteering(2,pedestrianPaths,safety)
  for(let i=0;i<33;i++)advance([a,b],2,.1,px,pz)
  assert.ok(a.routine.readingExit&&!b.routine.readingExit)
  const resident=walker(),friend=walker()
  resident.residentId='resident'
  friend.friendId='friend'
  for(const n of [walker({dir:1}),walker({random:.1}),resident,friend]){
    const step=createSteering(1,pedestrianPaths,safety)
    for(let i=0;i<25;i++){
      step([n],1,.1,px,pz)
      assert.ok(!n.routine.readingExit&&!n.paused)
    }
  }
})
