import test from 'node:test'
import assert from 'node:assert/strict'
import {VEHICLE_SPECS} from '../../drive/powertrain.js'
import {EDGE,roadZ} from '../avenue/axis.js'
import {forecourtPalms} from '../geo/wongteeSurvey.js'
import {avenueLamps,avenueTrees} from './avenueLayout.js'
import {driveCandidates,driveSweep,registerBox,solidAt,supportAt,sweepAt} from './world.js'
import {bodyClear,sweepBody,vehicleHull} from './vehicleHull.js'
import {resolveVehicle} from './vehicleContact.js'

const x=-91.55,z=roadZ(x,1),dt=1/60
const close=(a,b)=>assert.ok(Math.abs(a-b)<1e-7,`${a} vs ${b}`)
function car(u=x,w=z,yaw=Math.PI/2){
  return {kind:'car',spec:VEHICLE_SPECS['city-hatch'],x:u*5,z:w*5,yaw,
    _px:u*5,_pz:w*5,_pyaw:yaw,vx:0,vz:0,speed:0}
}
function step(v,dx,dz,details={},seconds=dt){
  v.vx=dx*5/seconds;v.vz=dz*5/seconds
  v.speed=v.vx*Math.sin(v.yaw)+v.vz*Math.cos(v.yaw)
  v.x+=dx*5;v.z+=dz*5
  return resolveVehicle(v,seconds,details)
}

test('低矮路面按标记放行四轮车，步行扫掠、顶面和注销仍有效',()=>{
  for(const surface of ['curb','shoulder','sidewalk','planting']){
    const height=surface==='planting'?.16:.034
    const off=registerBox({x:x+.65,z,w:.06,d:1.9,height,surface,yaw:.12})
    try{
      assert(solidAt(x+.65,z))
      assert(sweepAt(x,z,x+1.3,z)<1)
      close(supportAt(x+.65,z),height)
      assert.equal(driveSweep(x,z,x+1.3,z,.1),1)
      assert(driveSweep(x,z,x+1.3,z,.1,null,true)<1)
      for(const d of [-1,1]){
        const v=car(d===1?x:x+1.3)
        let bumps=0
        for(let i=0;i<65;i++){
          const hit={}
          if(step(v,d*.02,0,hit)>0)bumps++
          assert(!v.collided)
          assert(hit.kind===null||hit.kind==='curb')
        }
        assert.equal(bumps,1)
        close(v.x/5,d===1?x+1.3:x)
        assert.equal(v._planting,false)
      }
      const bike={...car(),kind:'moto'}
      assert(step(bike,1.3,0,{},.1)>0)
      assert(bike.x/5<x+.65)
    }finally{off()}
    assert.equal(sweepAt(x,z,x+1.3,z),1)
  }
})

test('车况 83% 的 GT3 慢速骑上低缘，前进或倒车均只受轻阻，停车后可原路退出',()=>{
  for(const dir of [1,-1]){
    const v={...car(),spec:VEHICLE_SPECS['gpt-992-gt3'],condition:83}
    const off=registerBox({x:x+.55*dir,z,w:.1,d:1.6,height:.034,surface:'curb'})
    try {
      const start=v.x
      for(let i=0;i<110;i++){
        assert.ok(step(v,dir*.005,0)<.8)
        assert.ok(v.speed*dir>1.4)
      }
      assert.ok(v._planting)
      step(v,0,0)
      for(let i=0;i<110;i++)step(v,-dir*.005,0)
      close(v.x,start)
      assert.ok(!v._planting&&!v.collided)
    } finally {off()}
  }
})

test('以 2 m/s 往返深南大道低绿篱，进退各报一次轻冲击且车速损失不到一成',()=>{
  for(const hz of [30,60]){
    const v=car(x,z+EDGE-.67,0)
    for(const dir of [1,-1]){
      let bumps=0,peak=0
      for(let i=0;i<4.5*hz;i++){
        const hit={}
        const impact=step(v,0,dir*2/(5*hz),hit,1/hz)
        peak=Math.max(peak,v._curb)
        assert.ok(v.speed*dir>1.8&&!v.collided)
        if(impact>0){
          assert.equal(hit.kind,'curb')
          assert.ok(impact>.8&&impact<2.25)
          bumps++
        }
      }
      assert.equal(bumps,1)
      assert.ok(peak>.01&&peak<.04&&!v._planting)
    }
  }
})

test('未标记的矮墙、过高路缘和离地横梁都保留硬碰撞',()=>{
  for(const options of [{height:.03},{height:.09,surface:'curb'},
    {height:.03,base:.2,surface:'sidewalk'},{height:.3,surface:'planting'}]){
    const off=registerBox({x:x+.65,z,w:.06,d:2,...options})
    try{
      const v=car(),hit={}
      assert(step(v,.4,0,hit,.1)>0)
      assert.equal(hit.kind,'wall')
      assert(v.x/5+vehicleHull(v).front<x+.62)
      assert.equal(step(v,-.02,0,hit),0)
      assert.equal(hit.kind,null)
    }finally{off()}
  }
})

test('同一步压上绿带并擦墙，保留墙面法线和真实法向速度，倒车即脱离',()=>{
  const bed=registerBox({x:x+.6,z,w:.3,d:1.6,height:.14,surface:'planting'})
  const wall=registerBox({x:x+.62,z,w:.04,d:2})
  try{
    const v=car(),hit={}
    const impact=step(v,.24,.48,hit,.1)
    assert(v._planting)
    assert.equal(hit.kind,'wall')
    close(hit.nx,-1)
    close(impact,12)
    close(v.vz,24)
    close(v.z/5,z+.48)
    const before=v.x
    assert.equal(step(v,-.04,0,hit),0)
    close(v.x,before-.2)
  }finally{wall();bed()}
})

test('深南大道绿带允许手动开上人行道，慢速和单步横跨均能拦下自动驾驶提案',()=>{
  const start=z+EDGE-.6
  for(const slow of [false,true]){
    const v=car(x,start,0),hit={}
    const auto={...v,autoDriving:true}
    const stepZ=slow?.002:1.65
    for(let i=0;i<(slow?825:1);i++){
      const before=auto.z
      const impact=step(v,0,stepZ,hit,slow?dt:.1)
      if(!auto.stopped){
        const probe={}
        assert.equal(step(auto,0,stepZ,probe,slow?dt:.1),0)
        assert.equal(probe.kind,hit.kind)
        if(probe.kind){
          assert.equal(probe.kind,'curb')
          if(slow)assert.equal(impact,0)
          close(auto.z,before)
          assert.equal(auto.speed,0)
          auto.stopped=true
        }
      }
    }
    assert(auto.stopped)
    assert(auto.z/5<z+EDGE)
    close(v.z/5,start+1.65)
    assert(!v.collided)
  }
})

test('低树池边缘可骑过，树干、绿篱中的灯杆和行道树仍按实体轮廓阻挡',()=>{
  const h=vehicleHull(car())
  const [mx,mz]=forecourtPalms.find(([,v])=>v> -231)
  const palm={x:mx/5,z:mz/5}
  const tree=avenueTrees(1).find(p=>p.palm)
  const lamp=avenueLamps(1)[0]
  for(const p of [palm,tree,lamp]){
    const {x,z}=p
    const list=driveCandidates([],x-.2,z-.2,x+.2,z+.2,h.height)
    const trunk=list.find(s=>s.r&&s.x===x&&s.z===z)
    assert(trunk)
    if(p===palm){
      const rim=list.find(s=>s.rideOver)
      assert(rim)
      assert(solidAt(x+.16,z,.01))
      assert(bodyClear([rim,trunk],h,x+h.w+.1,z,0,1))
    }
    const hit={}
    assert(sweepBody(list,h,x,z-1,0,x,z+1,0,hit)<.5)
    assert.equal(hit.shape,trunk)
    assert.equal(trunk.impactKind,p===lamp?undefined:'tree')
  }
})

test('两侧共余 3 mm 时沿墙滑动，轻微嵌入可就近退出，不跳到墙外',()=>{
  const h=vehicleHull(car()),gap=.0003
  const off=[-1,1].map(d=>registerBox({x:x+d*(h.w+gap+.01),z,w:.02,d:2}))
  try{
    for(const offset of [0,.0004,-.0004]){
      const v=car(x+offset,z,0)
      for(let i=0;i<10;i++){
        assert.equal(step(v,i===0&&offset?0:.0006,.01),0)
        assert(Math.abs(v.x/5-x)<gap)
        close(v.z/5,z+(i+1)*.01)
      }
      assert(!v.collided)
    }
  }finally{for(const remove of off)remove()}
})
