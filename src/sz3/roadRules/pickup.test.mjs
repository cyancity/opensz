import {test} from 'node:test'
import assert from 'node:assert/strict'
import {streetGeometry} from '../geo/CoreStreets/geometry.js'
import {dropLanes,crossings,medianZ,SERVICE,HALF,WALK} from '../geo/CoreStreets/layout.js'
import {dropAt} from './network.js'
import {pickupPassage} from './pickup.js'
import {pedestrianGround,walkPath} from '../avenue/walkSafety.js'
import {safety,freeStep} from '../avatar/crowdGround.js'
import {createSteering,resetPedestrian} from '../avatar/crowdSteering.js'
import {recoveryTime} from '../avatar/crowdMotion.js'
import {arrivalFloor} from '../avatar/arrivalScene.js'
import {nextPoint,routeBetween} from '../life/navigation.js'
import {routeClear} from '../collision/world.js'

const arrow=[-38.5,-37.19],hotel=[-38.5,-35.47],kerb=[-38.5,-37.99]
const state={free:freeStep}

test('全三段落客道实际铺面均不提供出生、漫步或约见位置，四个路口横道允许自动穿过',()=>{
  const mesh=streetGeometry()
  try{
    const p=mesh.road.attributes.position,idx=mesh.road.index
    let count=0
    for(let j=0;j<(idx?.count??p.count);j+=3){
      const ids=[j,j+1,j+2].map(i=>idx?idx.getX(i):i)
      if(!ids.every(i=>Math.abs(p.getY(i)-SERVICE)<.00001))continue
      const x=ids.reduce((s,i)=>s+p.getX(i),0)/15
      const z=ids.reduce((s,i)=>s+p.getZ(i),0)/15
      assert.equal(dropAt(x,z),true)
      assert.equal(pedestrianGround(x,z),0)
      assert.equal(safety.candidate(x,z),false)
      assert.equal(arrivalFloor(state,x,z),0)
      count++
    }
    assert.equal(count,dropLanes.reduce((sum,lane)=>sum+2*(lane.rim.length-1),0))
    for(const {rim} of dropLanes)for(const at of rim)for(const side of [-1,0,1]){
      const [x,z]=at(side).map(v=>v/5)
      assert.ok(dropAt(x,z))
      assert.equal(pedestrianGround(x,z),0)
    }
    for(const {points} of crossings){
      const [x,z]=points.at(-2).map(v=>v/5)
      assert.ok(dropAt(x,z)&&pickupPassage(x,z,.115))
      assert.equal(pedestrianGround(x,z),0)
      assert.equal(pickupPassage(x+.5,z,.115),false)
    }
  }finally{for(const geo of Object.values(mesh))geo.dispose()}
})

test('按实绘路缘留出 0.9 米，不改变驾驶侧零边距分类、不封两侧的步道',()=>{
  const [a,b]=dropLanes[0].rim.slice(5,7).map(at=>at(1))
  const dx=b[0]-a[0],dz=b[1]-a[1],len=Math.hypot(dx,dz)
  for(const d of [.1,.899,.901,1.5]){
    const x=((a[0]+b[0])*.5-d*dz/len)/5,z=((a[1]+b[1])*.5+d*dx/len)/5
    assert.equal(dropAt(x,z),false)
    assert.equal(dropAt(x,z,.18),d<.9)
    assert.equal(pedestrianGround(x,z)>0,d>.9)
  }
  for(const p of [kerb,hotel,[0,-38.7],[35,-37.5]]){
    assert.ok(safety.candidate(...p))
    assert.equal(arrivalFloor(state,...p),WALK/5)
  }
})

test('车辆冲击恢复、重新放置与自由走动共用行人边缘，玩家仍能手动过街',()=>{
  assert.ok(dropAt(...arrow))
  assert.equal(pickupPassage(...arrow,.115),false)
  assert.equal(freeStep(...arrow,0),true)
  assert.equal(routeClear(...kerb,...hotel,.071),true)
  const path=walkPath([kerb,hotel])
  const n={sw:0,s:0,speed:.34,dir:1,lat:0}
  assert.equal(safety.place({...n,s:arrow[1]-kerb[1]},path,true),false)
  assert.ok(safety.place(n,path,true))
  resetPedestrian(n)
  Object.assign(n,{down:recoveryTime,impact:1.8,face:0,knockX:0,knockZ:1})
  const advance=createSteering(1,[path],safety)
  let recovered=false,reversed=false
  for(let frame=0;frame<150;frame++){
    advance([n],1,1/30,100,200)
    assert.ok(n.placed&&!dropAt(n.x,n.z,.18))
    if(n.down===0)recovered=true
    if(recovered&&n.dir<0)reversed=true
  }
  assert.ok(recovered&&reversed)
})

function scan(from,to,check){
  const path=routeBetween(from,to)
  assert.ok(path.length,JSON.stringify([from,to]))
  let [u,v]=from,crossed=0
  for(const [x,z] of path){
    assert.ok(routeClear(u,v,x,z,.071))
    const steps=Math.ceil(Math.hypot(x-u,z-v)/.035)
    for(let i=1;i<=steps;i++){
      const a=u+(x-u)*i/steps,b=v+(z-v)*i/steps
      const lane=dropAt(a,b)
      if(lane)crossed++
      check(a,b,lane)
    }
    u=x
    v=z
  }
  assert.ok(!dropAt(u,v,.092))
  return {path,crossed}
}
const marked=(x,z,lane)=>{
  if(lane)assert.ok(crossings.some(c=>Math.abs(x*5-c.points.at(-2)[0])<=2.42))
}

test('酒店与东西侧步道双向走现有斑马线，避开主线车道，皇庭到展馆路线不丢',()=>{
  for(const x of [-49,-38.5,45]){
    const z=(medianZ(x*5)+15)/5
    const a=x===-38.5?kerb:[x,z],b=x===-38.5?hotel:[x,z+2.5]
    for(const [from,to] of [[a,b],[b,a]]){
      const {path,crossed}=scan(from,to,(u,v,lane)=>{
        assert.ok(v*5-medianZ(u*5)>HALF)
        marked(u,v,lane)
      })
      assert.ok(crossed>0)
      assert.deepEqual(path.at(-1),to)
    }
  }
  for(const [from,to] of [[[-1.1,-45.44],[0,-34]],[[-38.5,-47],hotel]]){
    const {path,crossed}=scan(from,to,marked)
    assert.ok(crossed>0)
    assert.deepEqual(path.at(-1),to)
  }
})

test('中段孤岛仅允许端点短程垂直进出，不沿主路绕行或成为经过者捷径',()=>{
  const a=[0,-38.7],b=[0,-35]
  for(const [from,to] of [[a,b],[b,a]]){
    const {path,crossed}=scan(from,to,(x,z,lane)=>{
      assert.ok(z*5-medianZ(5*x)>HALF)
      if(lane)assert.equal(x,0)
    })
    assert.ok(crossed>0)
    assert.deepEqual(path.at(-1),to)
  }
  assert.equal(scan([-3,-36.2],[3,-36.2],marked).crossed,0)
})

test('手动踏入落客道后可以启动带路，位于车道上的标记只走到邻近步道',()=>{
  const {path,crossed}=scan(arrow,hotel,()=>{})
  assert.ok(crossed>0)
  assert.deepEqual(path.at(-1),hotel)
  const target=Object.freeze(arrow.slice())
  const back=scan(hotel,target,()=>{})
  assert.equal(back.crossed,0)
  assert.deepEqual(target,arrow)
  assert.ok(pedestrianGround(...back.path.at(-1)))
  const [x,z]=crossings[0].points.at(-2).map(v=>v/5)
  const pos=[x,z+.2],goal=[x,z+.9]
  const route={target:{pos:goal},path:routeBetween(pos,goal),index:0}
  assert.ok(Math.hypot(pos[0]-goal[0],pos[1]-goal[1])<.78)
  assert.ok(dropAt(...pos)&&nextPoint(route,pos))
  assert.equal(nextPoint(route,goal),null)
})
