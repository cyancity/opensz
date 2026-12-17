import test from 'node:test'
import assert from 'node:assert/strict'
import {PerspectiveCamera} from 'three'
import {makeCrowd,walkerStyle} from './crowd.js'
import {crowdCandidates,crowdPaths} from './crowdSteering.js'
import {safety} from './crowdGround.js'
import {SPAWN_POINT} from '../streetData.js'
import {createScenery} from '../social/pair/scenery.js'
import {createPassengerCrowd} from './passengerCrowd.js'

const origin={x:80,z:90}
const view={x:0,y:.075,z:0,yaw:0,speed:0,stale:false}
function actor(i){
  return {x:90+i,y:.075,z:90,placed:true,sw:0,s:5,dir:1,lat:0,
    yaw:0,speed:.3,style:walkerStyle(i,()=>.43),generation:2}
}
function fixture(count=30){
  const walkers=Array.from({length:count},(_,i)=>actor(i))
  const state={walkers,active:count,time:0}
  const paths=[{len:80}]
  const candidates=Array.from({length:25},(_,i)=>({sw:0,s:35+i%5*2,x:i%5*2-5,z:4+Math.floor(i/5)*1.5}))
  const stats={queries:0,places:0,steps:0}
  const indices=candidates.map((_,i)=>i)
  const rules={
    candidate:()=>true,
    place(w,path,spawn){
      stats.places++
      assert.equal(path,paths[0])
      assert.equal(spawn,true)
      const c=candidates[w.sample]
      Object.assign(w,{x:w.s-40,z:c.z+w.lat,y:.075,yaw:w.dir*Math.PI/2})
      return true
    },
    advance(w,path,dt){
      stats.steps++
      assert.equal(path,paths[0])
      assert.ok(dt>0&&dt<=.1)
      w.x+=w.dir*w.speed*dt
    },
  }
  const near=()=>{stats.queries++;return indices}
  const project=createPassengerCrowd({candidates,paths,safety:rules,near,origin})
  const show=(pose=view,tier=3)=>project(state,pose,tier,90,90)
  return {state,stats,show,rules,indices,candidates}
}

test('四档数量、候选尝试和原批次容量有上限，重复采样确定，降档立即生效',()=>{
  for(const [tier,limit] of [3,5,8,12].entries()){
    const a=fixture(),b=fixture()
    const rows=a.show(view,tier)
    assert.equal(rows.length,limit)
    assert.deepEqual(rows,b.show(view,tier))
    assert.equal(new Set(rows.map(n=>n.style)).size,limit)
    assert.ok(new Set(rows.map(n=>n.dir)).size>1)
    assert.ok(rows.every(n=>n.speed>=.226&&n.speed<=.369))
    assert.equal(a.show(view,0).length,3)
    b.rules.place=()=>{b.stats.places++;return false}
    b.stats.places=0
    b.show(null)
    assert.equal(b.show(view,tier).length,0)
    assert.equal(b.stats.places,limit*2)
  }
  assert.equal(fixture(2).show().length,2)
  assert.equal(fixture(0).show().length,0)
})

test('只借用活动普通行人的外观，身份、倒地、交谈和失效槽位不参与',()=>{
  const {state,show}=fixture()
  const exclusions=[{friendId:0},{residentId:0},{placed:false},{answer:1},{down:1},
    {chat:1},{away:1},{fall:.1},{style:null},{x:NaN}]
  exclusions.forEach((fields,i)=>Object.assign(state.walkers[i+1],fields))
  state.active=exclusions.length+1
  const rows=show()
  assert.equal(rows.length,1)
  assert.equal(rows[0].style,state.walkers[0].style)
  assert.notEqual(rows[0],state.walkers[0])
  for(const key of ['friendId','residentId','generation','routine','chat'])assert.ok(!(key in rows[0]))
  state.walkers[0].friendId=3
  assert.equal(show().length,0)
})

test('优先保留附近原位路人，满额不查网格，渲染写入与原容器隔离',()=>{
  const {state,show,stats}=fixture()
  for(let i=0;i<16;i++)Object.assign(state.walkers[i],{x:17-i,z:0})
  const before=structuredClone(state)
  state.walkers.forEach(Object.freeze)
  Object.freeze(state.walkers)
  const rows=show()
  assert.deepEqual(rows.map(n=>n.x),Array.from({length:12},(_,i)=>i+2))
  for(const row of rows)row.distance2=17
  assert.deepEqual(structuredClone(state),before)
  assert.deepEqual(stats,{queries:0,steps:0,places:0})
  assert.ok(show({...view,x:2.5,yaw:Math.PI/2}).every(n=>Math.abs(n.x-2.5)>1))
})

test('混合显示不重复借衣，借用者靠近后原位优先，高速补人仍限频',()=>{
  const {state,show,stats,rules}=fixture(4)
  const [local,source]=state.walkers
  Object.assign(local,{x:2,z:-2})
  const fast={...view,speed:18}
  assert.equal(show(fast).length,4)
  Object.assign(source,{x:4,z:-2})
  state.time=.05
  const rows=show(fast)
  assert.equal(rows.length,4)
  assert.equal(rows.filter(n=>n.style===source.style).length,1)
  assert.equal(rows.find(n=>n.style===source.style).x,4)
  state.time=.3
  show(fast)
  assert.equal(stats.queries,1)
  rules.advance=w=>{w.placed=false}
  assert.equal(show(fast).length,4)
  assert.equal(stats.queries,1)
  state.time=.31
  assert.equal(show(fast).length,4)
  assert.equal(stats.queries,2)
  state.time=.4
  assert.equal(show(fast).length,2)
  state.time=.57
  assert.equal(show(fast).length,4)
  assert.equal(stats.queries,3)
})

test('移动逐帧复查车厢，稀疏路径不重复填充，失流、桥面及退出清理',()=>{
  const {show,state,indices,stats}=fixture()
  indices.length=1
  assert.equal(show(null),null)
  const first=show()[0],x=first.x
  state.time=.05
  assert.equal(show()[0],first)
  assert.notEqual(first.x,x)
  assert.equal(stats.queries,1)
  for(let i=1;i<=20;i++){
    state.time=i*.1
    assert.equal(show().length,1)
  }
  assert.equal(show({...view,x:first.x,z:first.z}).length,0)
  assert.equal(show().length,0)
  state.time+=.5
  for(const pose of [{stale:true},{x:NaN},{y:1}]){
    assert.equal(show().length,1)
    assert.equal(show({...view,...pose}).length,0)
  }
  assert.equal(show(null),null)
  assert.equal(show()[0].x,x)
})

test('拒绝禁行点、出生点、上车点和相互挤占的落脚点，移动失败即隐藏',()=>{
  const {state,show,rules}=fixture()
  const landings=[[80,90],[90,90],[0,.9],[3,4],[3.1,4]]
  rules.place=w=>{
    if(!landings.length)return false
    const [x,z]=landings.shift()
    Object.assign(w,{x,z,y:.075,yaw:0})
    return true
  }
  assert.deepEqual(show().map(n=>[n.x,n.z]),[[3,4]])
  rules.advance=w=>{w.placed=false}
  state.time=.01
  assert.equal(show().length,0)
})

test('实际候选、步道和副驾视角可直接复用现有实例批次，不写回模拟',t=>{
  const candidates=crowdCandidates(safety)
  const scenery=createScenery()
  scenery.update({...view,x:SPAWN_POINT.x,z:SPAWN_POINT.z,ms:10})
  const pose=scenery.read()
  const ids=[]
  for(let i=0;i<candidates.length;i++){
    const c=candidates[i]
    if(Math.hypot(c.x-pose.x,c.z-pose.z)<22)ids.push(i)
  }
  const project=createPassengerCrowd({candidates,paths:crowdPaths,safety,origin:SPAWN_POINT,near:()=>ids})
  const walkers=Array.from({length:12},(_,i)=>Object.freeze(actor(i)))
  const state={walkers,active:12,time:1}
  const rows=project(state,pose,3,90,90)
  assert.ok(rows.length>0)
  const camera=new PerspectiveCamera(68,1,.014,380)
  camera.position.set(pose.x,.6,pose.z)
  camera.lookAt(rows[0].x,rows[0].y+.18,rows[0].z)
  const render=makeCrowd(12)
  t.after(()=>render.dispose())
  for(let i=0;i<8;i++){
    state.time+=.05
    const drawn=project(state,pose,3,90,90)
    assert.ok(drawn.length>0&&drawn.length<=12)
    for(const w of drawn){
      assert.ok(safety.candidate(w.x,w.z))
      assert.ok(Math.hypot(w.x-pose.x,w.z-pose.z)>1)
      assert.ok(Number.isFinite(w.y+w.yaw))
    }
    render.update(drawn,drawn.length,camera,{traffic:3,distance:3,effects:0},state.time)
    assert.ok(render.group.children.slice(0,6).some(mesh=>mesh.count>0))
  }
  assert.ok(walkers.every(n=>!('distance2' in n)))
})
