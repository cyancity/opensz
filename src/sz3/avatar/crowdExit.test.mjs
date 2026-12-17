import test from 'node:test'
import assert from 'node:assert/strict'
import {walkPath} from '../avenue/walkSafety.js'
import {solidAt} from '../collision/world.js'
import {benches,seatNear} from './seats.js'
import {safety,freeStep} from './crowdGround.js'
import {personRadius,playerRadius,avoidPeople,bindPedestrians} from './crowdMotion.js'
import {canSpawn,crowdPaths,createSteering,resetPedestrian} from './crowdSteering.js'
import {createPathExit} from './crowdExit.js'
import {SPAWN_POINT} from '../streetData.js'

const dist=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z)
const observer={x:-91.67,z:-195.35}
const station=benches.filter(b=>b.name==='福田站'&&b.z>-200)
const front=b=>({x:b.x+.17722*Math.sin(b.yaw),z:b.z+.17722*Math.cos(b.yaw)})
const approach=crowdPaths.findIndex(p=>{
  const [x,z]=p.pts.at(-1)
  return Math.hypot(x+96.85513,z+195.17198)<.005
})
function resident(speed=.3){
  const n={sw:approach,s:6.55,lat:.11,dir:1,speed,style:{phase:1,look:'metro'}}
  assert.ok(approach>=0&&safety.place(n,crowdPaths[approach],true))
  assert.equal(n.lat,.11)
  assert.ok(canSpawn(n,0,[],0,observer.x,observer.z,SPAWN_POINT,false,0))
  resetPedestrian(n,0,480)
  return n
}

test('Futian shelter dead end resumes a continuous sidewalk from the same feet, with the same actor and routine',()=>{
  const orig=front(station[1])
  for(const [speed,dt] of [[.226,.1],[.30,.05],[.519,1/60]]){
    const n=resident(speed),walkers=[n]
    const advance=createSteering(1,crowdPaths,safety)
    const {generation,style,routine}=n
    let changes=0,max=0
    for(let i=0;i<18/dt;i++){
      const before={x:n.x,z:n.z,sw:n.sw,y:n.y}
      advance(walkers,1,dt,observer.x,observer.z)
      if(before.sw!==n.sw){
        changes++
        assert.equal(dist(before,n),0,'no snap when the path index changes')
        assert.equal(before.y,n.y)
      }
      assert.ok(dist(before,n)<=(speed+.1)*dt+.0001)
      assert.equal(n.generation,generation)
      assert.equal(n.style,style)
      assert.equal(n.routine,routine)
      assert.ok(!solidAt(n.x,n.z,personRadius))
      max=Math.max(max,dist(orig,n))
    }
    assert.equal(changes,1)
    assert.ok(max>1.3,'walked out of the shelter')
  }
})

test('an approaching walker leaves clearance for the player at all three Futian benches',()=>{
  assert.equal(station.length,3)
  for(const bench of station){
    const p=front(bench),n=resident(),walkers=[n],advance=createSteering(1,crowdPaths,safety)
    const pos=[p.x,p.z],release=bindPedestrians({walkers,active:1,free:freeStep})
    try{
      assert.ok(freeStep(...pos,0))
      const seat=seatNear(...pos,solidAt)
      assert.ok(seat?.kind==='bench'&&dist(seat,bench)<.001)
      for(let i=0;i<360;i++){
        advance(walkers,1,.05,p.x,p.z)
        assert.ok(dist(n,p)>=personRadius+playerRadius-1e-6)
        assert.ok(dist(n,seat)>=personRadius+playerRadius-1e-6)
        assert.equal(avoidPeople(pos,...pos),false)
      }
      assert.deepEqual(pos,[p.x,p.z])
    }finally{release()}
  }
})

// Tiny orthogonal test sidewalks, one through a pinch and one crossing it.
// A point inside the lower path can be projected onto the upper layer;
// the two aren't connected if there is a height difference.
function rig({side=false,lift=0,open=false,parallel=false}={}){
  const main=walkPath([[-2,0],[2,0]])
  const other=walkPath(parallel?[[-2,1],[2,1]]:[[0,-2],[0,2]])
  const paths=[main,other]
  const rules={place(p,path){
    const vertical=path===other&&!parallel,sign=p.dir===1?0:Math.PI
    p.x=vertical?-p.lat:p.s-2
    p.z=vertical?p.s-2:p.lat+(path===other?1:0)
    p.y=path===other?lift:0
    p.yaw=(vertical?0:Math.PI/2)+sign
    return path!==main||open||Math.abs(p.x)<.14||Math.abs(p.x)>.25||side&&p.lat<-.12
  }}
  const n={sw:0,s:2,lat:0,dir:1,speed:.3}
  assert.ok(rules.place(n,main))
  resetPedestrian(n)
  return {paths,rules,n,exit:createPathExit(paths,rules,.67)}
}

test('normal turnarounds, transient obstructions, imported appointments and recycled slots do not reroute',()=>{
  const plain=rig({open:true})
  assert.equal(plain.exit(plain.n,.01),false)
  assert.equal(plain.exit(plain.n,.02),false)
  assert.equal(plain.n.sw,0)
  for(const interrupt of [
    n=>resetPedestrian(n),n=>{n.friendId='guest'},n=>{n.down=1},
    n=>{n.away=1},n=>{n.s+=1}
  ]){
    const {exit,n}=rig()
    assert.equal(exit(n,0),false)
    interrupt(n)
    assert.equal(exit(n,.1),false)
    assert.equal(n.sw,0)
  }
  const {exit,n}=rig()
  assert.equal(exit(n,0),false)
  assert.equal(exit(n,6),false)
  assert.equal(exit(n,6.1),true)
  assert.equal(n.sw,1)
  assert.equal(n.x,0)
  assert.equal(n.z,0)
})

test('a nearer stacked path, remote strip and dedicated signal approach cannot be used as a shortcut',()=>{
  for(const options of [{lift:.8},{parallel:true},{reserved:true}]){
    const {exit,n,paths}=rig(options)
    if(options.reserved)paths[1].approach=true
    exit(n,0)
    assert.equal(exit(n,.1),false)
    assert.equal(n.sw,0)
    assert.deepEqual([n.x,n.z,n.y,n.lat],[0,0,0,0])
  }
})

test('a single sidewalk can gradually pass a narrow pinch using a verified free strip',()=>{
  const {n,paths,rules}=rig({side:true})
  const advance=createSteering(1,[paths[0]],rules)
  for(let i=0;i<110;i++){
    const p={x:n.x,z:n.z}
    advance([n],1,.05,4,10)
    assert.equal(n.sw,0)
    assert.ok(dist(n,p)<=.02)
    assert.ok(Math.abs(n.x)<.14||Math.abs(n.x)>.25||n.z<-.12)
  }
  assert.ok(Math.abs(n.x)>.6)
})
