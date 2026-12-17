import test,{afterEach} from 'node:test'
import assert from 'node:assert/strict'
import dimensions from '../../cars/studio/dimensions.json' with {type:'json'}
import {CARS} from '../../cars/registry.js'
import {createVehicleState,stepVehicle} from '../../drive/physics.js'
import {drive} from '../../drive/store.js'
import {parkedAt,parkedSupport,motion,resetMotion} from '../contact.js'
import {advanceWalker,radius} from '../collision/move.js'
import {roadZ} from '../avenue/axis.js'
import {exitSpot} from '../avenue/exitSpot.js'
import {parkingNear} from '../avenue/parking.js'
import {SPAWN} from '../locations.js'
import {bayOccupied,parkedObstacle,vehicleContact} from './vehicleFootprint.js'

const old={vehicles:drive.vehicles,vehicle:drive.vehicle}
afterEach(()=>{Object.assign(drive,old);resetMotion()})
const car=(model,x=0,z=0,yaw=0)=>createVehicleState(model,'car',x,z,yaw)
const close=(a,b)=>assert.ok(Math.abs(a-b)<1e-7,a+' ≠ '+b)
const foot=(v,x,z)=>[(v.x+Math.cos(v.yaw)*x+Math.sin(v.yaw)*z)/5,
  (v.z-Math.sin(v.yaw)*x+Math.cos(v.yaw)*z)/5]

test('九款街车，模型声明的四侧、四角和车顶均随偏航转动，圆形脚底不粘方角',()=>{
  assert.equal(CARS.length,9)
  for(const model of CARS)for(const yaw of [0,.37,Math.PI/2,2.8,-1.25]){
    const v=car(model,-173.1,-405.7,yaw)
    const [length,width,height]=dimensions[model.id]
    const w=width/2000,l=length/2000,r=radius*5
    const hit=(x,z,h=0)=>parkedAt(...foot(v,x,z),radius,h)
    drive.vehicles=[v]
    close(v.spec.width,w*2)
    close(v.spec.length,l*2)
    for(const a of [-1,1])for(const b of [-1,1]){
      assert.ok(hit(a*(w+r-.001),0))
      assert.ok(!hit(a*(w+r+.001),0))
      assert.ok(hit(0,b*(l+r-.001)))
      assert.ok(!hit(0,b*(l+r+.001)))
      assert.ok(hit(a*(w+r*.7),b*(l+r*.7)))
      assert.ok(!hit(a*(w+r*.72),b*(l+r*.72)))
      assert.ok(hit(a*w,b*l,height/5000-.001))
      assert.ok(!hit(a*w,b*l,height/5000))
    }
    close(parkedSupport(...foot(v,0,0),radius,1),height/5000)
    assert.equal(parkedSupport(...foot(v,0,0),radius,.01),0)
    assert.equal(parkedAt(...foot(v,0,0),radius,0,v),false)
  }
})

test('81 种配对逐个测试车鼻、车尾、车门与垂直交会，错开 1 mm 就能通过',()=>{
  const hit={}
  for(const x of CARS)for(const y of CARS){
    const a=car(x),b=car(y)
    for(const sign of [1,-1])for(const side of [true,false])for(const cross of [true,false]){
      b.yaw=cross?Math.PI/2:0
      const edge=((side?a.spec.width:a.spec.length)+(cross!==side?b.spec.width:b.spec.length))*.5
      const key=side?'x':'z'
      a.x=a.z=0
      a[key]=sign*(edge+.001)
      assert.equal(vehicleContact(a,b,hit),null)
      a[key]=sign*(edge-.001)
      assert.ok(vehicleContact(a,b,hit))
      close(hit.depth,.001)
      close(hit[side?'nx':'nz'],sign)
    }
  }
})

test('斜向前后角擦碰，连续扫掠不能从侧面高速穿过，反向驶离不再吸附',()=>{
  const a=car(CARS[0]),b=car(CARS[1]),hit={}
  a.yaw=Math.PI/2
  a.x=6
  assert.ok(vehicleContact(a,b,hit,-6,0))
  close(hit.nx,-1)
  close(a.x+hit.nx*hit.depth,-(a.spec.length+b.spec.width)*.5)
  // At x = 3, the first path has reached z = 2.5 (overlap), the second
  // is still at z = 3.5 (clear). Both endpoints are outside the other car.
  assert.ok(vehicleContact(a,b,hit,-6,10))
  assert.equal(vehicleContact(a,b,hit,-6,14),null)
  for(const angle of [.19,.68,-.34,1.12]){
    a.yaw=angle
    for(const sign of [1,-1]){
      a.x=sign*(Math.sin(angle)*a.spec.length-Math.sign(angle)*Math.cos(angle)*a.spec.width)*.5
      const edge=(b.spec.length+a.spec.length*Math.cos(angle)+a.spec.width*Math.abs(Math.sin(angle)))*.5
      a.z=sign*(edge-.02)
      assert.ok(vehicleContact(a,b,hit,a.x,sign*(edge+.1)))
      close(hit.depth,.02)
      close(hit.nz,sign)
      a.z=sign*(edge+.05)
      assert.equal(vehicleContact(a,b,hit,a.x,sign*(edge-.02)),null)
    }
  }
})

test('实跑动力步进，撞停车只退驾驶者，保留原速度投影、伤害入口和分离能力',()=>{
  const a=car(CARS[0]),b=car(CARS[1]),o=parkedObstacle(b)
  const edge=(a.spec.length+b.spec.length)/2
  Object.assign(a,{driving:true,speed:12,vz:12,z:-edge-.08})
  stepVehicle(a,.02,[o])
  assert.ok(a.collided&&a.pendingImpact>11&&a.vz<0)
  close(a.z,-edge)
  close(b.z,0)
  a.pendingImpact=0
  stepVehicle(a,.02,[o])
  assert.ok(a.z<-edge&&!a.pendingImpact)
  Object.assign(a,{x:(a.spec.width+b.spec.width)/2+.01,z:-3,vz:5,speed:5})
  for(let i=0;i<60;i++){
    stepVehicle(a,.02,[o])
    assert.ok(!a.collided)
  }
  assert.ok(a.z>1)
  b.x=30;b.yaw=.32
  assert.equal(o.contact(a,a.x,a.z),null)
  a.x=b.x;a.z=b.z
  assert.ok(o.contact(a,a.x,a.z))
  a.driving=false
  assert.equal(o.contact(a,a.x,a.z),null)
})

test('在福田站逐车召唤，靠车门下车后可步行，另一次召唤绕开原车',()=>{
  for(const model of CARS){
    const v=car(model)
    const p=parkingNear(SPAWN,-1.05,()=>false,v)
    assert.ok(p,model.id)
    Object.assign(v,{x:p.x*5,z:p.z*5,yaw:p.yaw})
    drive.vehicles=[v]
    const pos=exitSpot(p.x,p.z,p.yaw,undefined,v)
    assert.ok(pos&&!parkedAt(...pos,radius))
    const w=car(CARS[0]),entry={state:w,obstacles:[parkedObstacle(v)]}
    assert.ok(bayOccupied(p,entry))
    const q=parkingNear(SPAWN,-1.05,(x,z,r,bay)=>
      bay?bayOccupied(bay,entry):r!==undefined&&parkedAt(x,z,r),w)
    assert.ok(q&&!bayOccupied(q,entry))
    assert.notDeepEqual(q,p)
  }
})

test('跳上矮车不会落进车壳，走下或车被重新召走可回地面，无悬空',()=>{
  const x=-91.55,z=roadZ(x,1)
  const v=car(CARS.find(m=>m.id==='gpt-evija'),x*5,z*5)
  for(const move of [false,true]){
    resetMotion()
    drive.vehicles=[v]
    const pos=[x,z]
    Object.assign(motion,{height:.32,up:-.1,air:true})
    for(let i=0;i<30;i++)advanceWalker(pos,0,0,1/60)
    close(motion.height,v.spec.height/5)
    assert.equal(motion.air,false)
    if(!move)drive.vehicles=[]
    for(let i=0;i<75;i++)advanceWalker(pos,move?.012:0,0,1/60)
    close(motion.height,0)
    assert.ok(!motion.air&&!parkedAt(...pos,radius))
    if(move)assert.ok(pos[0]>x+.5)
  }
})

test('会展北广场从侧面起跳，松开前进仍能落在 GT3 车顶，20 至 120 Hz 落点一致',()=>{
  const v=car(CARS.find(m=>m.id==='gpt-992-gt3'),-29.5,-154,Math.PI/2)
  drive.vehicles=[v]
  let ref
  for(const hz of [20,30,60,120]){
    resetMotion()
    const pos=[v.x/5,(v.z+3.24)/5]
    motion.queued=true
    motion.launch=[0,-1]
    for(let i=0;i<hz;i++)advanceWalker(pos,0,i<2?-1/hz:0,1/hz)
    close(motion.height,v.spec.height/5)
    assert.ok(!motion.air&&Math.abs(pos[1]*5-v.z)<.05)
    if(ref!==undefined)close(pos[1],ref)
    ref=pos[1]
  }
})
