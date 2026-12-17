import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import {CARS} from '../../cars/registry.js'
import {VEHICLE_SPECS,specFor} from '../../drive/powertrain.js'
import {streetCars} from '../avenue/streetFleet.js'
import {roadZ} from '../avenue/axis.js'
import {CollisionGrid,castPlanar} from './grid.js'
import {driveCandidates,driveSweep,registerBox,sweepAt} from './world.js'
import {streetFurniture} from './streetLayout.js'
import {bodyClear,vehicleHull,sweepBody,scanBody,onPlanting} from './vehicleHull.js'
import {resolveVehicle} from './vehicleContact.js'

const tree=streetFurniture().trees.find(t=>Math.hypot(t.x-178.52847,t.z-33.97479)<.001)
const trunk=.065*tree.s
const close=(a,b,e=1e-6)=>assert(Math.abs(a-b)<=e,a+' vs '+b)
const along=(v,p)=>(p.x-v.x/5)*Math.sin(v.yaw)+(p.z-v.z/5)*Math.cos(v.yaw)
function car(spec,x,z,yaw=0){
  return {kind:'car',spec,x:x*5,z:z*5,yaw,_px:x*5,_pz:z*5,_pyaw:yaw,vx:0,vz:0,speed:0}
}
function approach(spec,dir,yaw,distance,side=0){
  const s=Math.sin(yaw),c=Math.cos(yaw)
  return car(spec,tree.x-dir*s*distance-side*c,tree.z-dir*c*distance+side*s,yaw)
}
function advance(v,speed,details={},dt=1/60){
  v.speed=speed
  v.vx=speed*Math.sin(v.yaw);v.vz=speed*Math.cos(v.yaw)
  v.x+=v.vx*dt;v.z+=v.vz*dt
  return resolveVehicle(v,dt,details)
}

test('逐顶点复核街车的防撞梁、保险杠和裙边，轮轴与动力一致，后视镜不加宽整车',t=>{
  assert.equal(CARS.length,9)
  const rounded=n=>Math.round(n*1000)
  for(const model of CARS){
    const spec=specFor(model),h=vehicleHull({spec}),root=model.build(T)
    root.updateMatrixWorld(true)
    let front=0,rear=0,side=0,outside=0
    const p=new T.Vector3()
    root.traverse(obj=>{
      if(!obj.isMesh)return
      const a=obj.geometry.attributes.position
      for(let i=0;i<a.count;i++){
        p.fromBufferAttribute(a,i).applyMatrix4(obj.matrixWorld)
        // The mirror stalks lie above the beltline forward of the cabin
        // centre. Measure the lower body and both complete end sections.
        if(p.z>0&&p.z<1.35&&p.y>.645)continue
        front=Math.max(front,p.z);rear=Math.max(rear,-p.z)
        side=Math.max(side,Math.abs(p.x))
        const dx=Math.max(0,Math.abs(p.x)-h.x1*5)
        const dz=Math.max(0,p.z-h.z1*5,h.z0*5-p.z)
        outside=Math.max(outside,Math.hypot(dx,dz)-h.radius*5)
      }
    })
    close(h.front*5,front,.001)
    close(h.rear*5,rear,.001)
    close(h.w*5,side,.002)
    assert(outside<.001)
    const wheels=root.userData.wheels
    assert.equal(wheels.length,4)
    const z=wheels.map(w=>w.position.z)
    close(Math.max(...z)-Math.min(...z),spec.wheelbase)
    close(Math.min(...z),(spec.rearShare-1)*spec.wheelbase)
    for(const wheel of wheels){
      const box=new T.Box3().setFromObject(wheel,true)
      const front=wheel.position.z>0
      const r=front?spec.frontRadius:spec.radius
      // The existing low-detail Emira front and SVJ rear tyre meshes
      // differ by 18/14 mm from their drivetrain radii. No change to RPM.
      const tolerance=front&&model.id==='gpt-emira'?.019:
        !front&&model.id==='gpt-aventador-svj'?.015:.003
      close((box.max.z-box.min.z)*.5,r,tolerance)
    }
    t.diagnostic(model.id+' 车身长/宽/轴距 mm '+[front+rear,2*side,spec.wheelbase].map(rounded).join('/'))
    root.traverse(obj=>{obj.geometry?.dispose();obj.material?.dispose()})
  }
  for(const bay of streetCars('gpt-emira')){
    const spec=specFor(bay.model)
    assert.equal(vehicleHull({spec}),vehicleHull({spec:VEHICLE_SPECS[bay.modelId??bay.id]}))
  }
})

test('九车实树正撞、倒顶、左右后角接触，立即反向离开且无第二次碰撞',()=>{
  for(const model of CARS)for(const dir of [1,-1]){
    const spec=specFor(model),h=vehicleHull({spec})
    for(const yaw of [0,.79,-1.7,Math.PI])for(const side of [0,-h.x1,h.x1]){
      const end=dir>0?h.front:h.rear
      const v=approach(spec,dir,yaw,end+trunk+.063,side)
      const details={}
      assert(advance(v,dir*27,details)>26.9)
      assert.equal(details.kind,'tree')
      close(Math.hypot(details.x-tree.x,details.z-tree.z),trunk)
      close(dir*along(v,tree),end+trunk+.001)
      const before=dir*along(v,tree)
      assert.equal(advance(v,-dir*2,details),0)
      assert.equal(details.kind,null)
      assert(dir*along(v,tree)>before+.006)
    }
  }
})

test('高速跨过完整树干、原地转向中间扫到树干，都不能只校验终点',()=>{
  const spec=VEHICLE_SPECS['gpt-revuelto']
  const v=approach(spec,-1,-.83,.601),hit={}
  assert(advance(v,-95,hit,1/15)>94)
  assert.equal(hit.kind,'tree')
  close(-along(v,tree),vehicleHull(v).rear+trunk+.001)
  const q=approach(spec,1,Math.PI/4,.49),list=[],h=vehicleHull(q)
  scanBody(list,h,q.x/5,q.z/5,0)
  assert(bodyClear(list,h,q.x/5,q.z/5,0,1))
  assert(bodyClear(list,h,q.x/5,q.z/5,1,0))
  q._pyaw=0;q.yaw=Math.PI/2
  assert.equal(advance(q,0,hit),0)
  assert.equal(hit.kind,'tree')
  assert.equal(q.yaw,0)
  assert(bodyClear(list,h,q.x/5,q.z/5,0,1))
  assert.equal(advance(q,-2,hit),0)
  assert.equal(hit.kind,null)
})

test('短车无需等到旧胶囊边界就能驶离，侧向各留 3 cm 可通过，绝不按后视镜全长挡路',()=>{
  for(const model of CARS){
    const spec=specFor(model),h=vehicleHull({spec})
    for(const side of [-1,1]){
      const v=approach(spec,1,.51,.69,(h.w+trunk+.006)*side)
      const details={}
      for(let i=0;i<15;i++)assert.equal(advance(v,29,details),0)
      assert(along(v,tree)<-.7)
      assert.equal(details.kind,null)
    }
  }
  const v=approach(VEHICLE_SPECS['city-hatch'],-1,0,.47)
  assert(driveSweep(v.x/5,v.z/5-.275,v.x/5,v.z/5+.275,.188)<1)
  const z=v.z
  assert.equal(advance(v,0),0)
  close(v.z,z)
  assert.equal(advance(v,3),0)
  assert(v.z>z)
})

test('旧档已轻微嵌树时原侧退出，不将修正距离计为撞击',()=>{
  const spec=VEHICLE_SPECS['gpt-aventador-svj']
  const h=vehicleHull({spec})
  const v=approach(spec,-1,0,h.rear+trunk-.018)
  const hit={}
  assert.equal(advance(v,1.7,hit),0)
  assert.equal(hit.kind,null)
  assert(-along(v,tree)>h.rear+trunk)
  assert(-along(v,tree)<h.rear+trunk+.08)
})

test('高处横梁放行低跑车，挡住更高的 SUV，射线和步行高度查询维持原义',()=>{
  const x=-91.55,z=roadZ(x,1)
  const off=registerBox({x:x+.65,z,w:.04,d:2,base:.28,height:.04})
  try{
    assert.equal(driveSweep(x,z,x+1,z,.05),1)
    assert.equal(sweepAt(x,z,x+1,z,.05,.3,.3)<1,true)
    const low=car(VEHICLE_SPECS['gpt-revuelto'],x,z,Math.PI/2)
    assert.equal(advance(low,35,{},1/30),0)
    close(low.x,x*5+35/30)
    const high=car(VEHICLE_SPECS['city-crossover'],x,z,Math.PI/2)
    const hit={}
    assert(advance(high,35,hit,1/30)>34.99)
    assert.equal(hit.kind,'wall')
    close(high.x/5+vehicleHull(high).front,x+.629)
    assert.equal(advance(high,-1,hit),0)
    assert.equal(hit.kind,null)
  }finally{off()}
})

test('每个常规物理步只查一次格网，擦碰后的切向复测也复用同一批实体',t=>{
  const read=t.mock.method(CollisionGrid.prototype,'collect')
  const spec=VEHICLE_SPECS['gpt-m4-f82'],h=vehicleHull({spec})
  const v=approach(spec,-1,.71,h.rear+trunk+.041,h.x1+.013)
  const hit={}
  assert(advance(v,-22,hit)>10)
  assert.equal(hit.kind,'tree')
  assert.equal(read.mock.callCount(),1)
  assert.equal(advance(v,2,hit),0)
  assert.equal(read.mock.callCount(),2)
  assert.equal(hit.kind,null)
  assert.equal(advance(car(spec,-91.55,roadZ(-91.55,1),Math.PI/2),16),0)
  assert.equal(read.mock.callCount(),3)
})

test('已有窄相查询与按高度收集再扫掠的刚体、绿篱结果一致，不重复跨格物件',()=>{
  const list=[]
  const x=-91.55,z=roadZ(x,1)
  let solids=0,plants=0
  for(const [u,w] of [[x,z],[tree.x,tree.z]])for(let i=0;i<32;i++){
    const s=Math.sin(i*.27),c=Math.cos(i*.27),r=.188*.78
    const ax=u-2.7*s,az=w-2.7*c,bx=u+2.7*s,bz=w+2.7*c
    const count=driveCandidates(list,u-3,w-3,u+3,w+3,.33).length
    assert.equal(new Set(list).size,count)
    for(const planting of [false,true]){
      let t=1
      for(const shape of list){
        if(!!shape.planting!==planting||shape.base>0)continue
        t=Math.min(t,castPlanar(shape,ax,az,bx,bz,r))
      }
      close(t,driveSweep(ax,az,bx,bz,r,null,planting))
      if(t<1)planting?plants++:solids++
    }
    const a=u+2*s,b=w+2*c
    assert.equal(onPlanting(list,a,b,s,c,false),
      driveSweep(a-s*.275,b-c*.275,a+s*.275,b+c*.275,r,null,true)<1)
  }
  assert(solids>0&&plants>0)
})

test('旋转墙角、窄柱及嵌在车腹的薄墙均不能从两次端点检查之间溜过',()=>{
  const h=vehicleHull({spec:VEHICLE_SPECS['city-hatch']})
  const grid=new CollisionGrid(),list=[]
  const guard=grid.box(0,0,.005,1.8,1,.31)
  const low=grid.box(-.72,0,.22,.22,.05),high=grid.box(.72,0,.1,.1,1,0,.35)
  grid.collect(list,-2,-2,2,2,.06,.34)
  assert.deepEqual(list,[guard])
  assert(!bodyClear(list,h,0,0,0,1))
  const hit={}
  const t=sweepBody(list,h,-1,0,0,1,0,0,hit)
  assert(t>0&&t<.5)
  assert.equal(hit.shape,guard)
  close(hit.nx,-Math.cos(.31))
  close(hit.nz,Math.sin(.31))
  assert(bodyClear(list,h,2*t-1-.0005,0,0,1))
  assert(!bodyClear(list,h,2*t-1+.0005,0,0,1))
  grid.remove(guard)
  grid.collect(list,-2,-2,2,2,0,.5)
  assert.deepEqual(new Set(list),new Set([low,high]))
  const post=grid.pole(.04,.08,.01,1)
  assert(!bodyClear([post],h,0,0,0,1))
  assert(sweepBody([post],h,-1,0,3.14,1,0,-3.14,hit)<1)
  assert.equal(hit.shape,post)
})
