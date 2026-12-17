import test from 'node:test'
import assert from 'node:assert/strict'
import {Group,Matrix4,Vector3} from 'three'
import {makeRideShadows,makeStandShadows} from './wheelShadow.js'
import {places,station,checkOut,checkIn,rider} from './session.js'
import {streetFloorAt} from '../geo/streetFloor.js'
import {makeRide,stepRide} from './dynamics.js'

const near=(a,b)=>assert.ok(Math.abs(a-b)<1e-5,`${a} ≠ ${b}`)
const gate=places.filter(d=>d.id.startsWith('bike-expo-d-'))

function verifyBatch(mesh){
  assert.equal(mesh.material.isMeshBasicMaterial,true)
  assert.equal(mesh.material.transparent,true)
  assert.equal(mesh.material.vertexColors,true)
  assert.equal(mesh.material.depthWrite,false)
  assert.equal(mesh.castShadow,false)
  assert.equal(mesh.geometry.groups.length,0)
  const {index,attributes:{position,color}}=mesh.geometry
  assert.equal(color.itemSize,4)
  assert.equal(color.count,position.count)
  for(let i=0;i<index.count;i+=3){
    const a=index.getX(i),b=index.getX(i+1),c=index.getX(i+2)
    const dx=j=>position.getX(j)-position.getX(a)
    const dz=j=>position.getZ(j)-position.getZ(a)
    assert.ok(dz(b)*dx(c)-dx(b)*dz(c)>0,'所有三角形朝上')
  }
}

test('停车轮影单批次，胎底窄而深，外圈完全透明，不覆盖车身中心',()=>{
  const kit=makeStandShadows(places.length)
  const {mesh}=kit
  assert.ok(mesh.isInstancedMesh)
  verifyBatch(mesh)
  const {position,color}=mesh.geometry.attributes
  const width=Math.max(...Array.from({length:position.count},(_,i)=>position.getX(i)))
  const length=Math.max(...Array.from({length:position.count},(_,i)=>position.getZ(i)))
  assert.ok(length>width*2&&length<.1)
  assert.ok(color.getW(0)>.25&&color.getW(0)<.4)
  for(let i=0;i<color.count;i++){
    assert.ok(color.getZ(i)>color.getX(i)&&color.getX(i)>0)
    const r=Math.hypot(position.getX(i)/width,position.getZ(i)/length)
    if(r>.999)assert.equal(color.getW(i),0)
    else if(i)assert.ok(color.getW(i)>0&&color.getW(i)<color.getW(0))
  }
  kit.finish(0)
  assert.equal(mesh.visible,false)
  kit.dispose()
})

test('D 口两种朝向分别借出、异地停放、再借和归还，批次不留旧影',()=>{
  assert.equal(gate.length,2)
  const kit=makeStandShadows(gate.length)
  const pose=new Matrix4(),wheel=new Matrix4()
  function check(expected){
    let count=0
    for(const home of gate){
      const d=station(home)
      if(!d)continue
      pose.makeRotationY(d.yaw).setPosition(d.x,d.y+.0015,d.z)
      const before=pose.clone()
      kit.add(count++,pose,d!==home)
      assert.ok(pose.equals(before))
    }
    kit.finish(count)
    assert.equal(kit.mesh.count,2*expected.length)
    let i=0
    for(const d of expected)for(const offset of [-.110,.106]){
      kit.mesh.getMatrixAt(i++,wheel)
      const p=new Vector3().setFromMatrixPosition(wheel)
      near(p.x,d.x+Math.sin(d.yaw)*offset)
      near(p.z,d.z+Math.cos(d.yaw)*offset)
      near(p.y,streetFloorAt(p.x,p.z)+.0015)
    }
  }
  try{
    check(gate)
    for(const home of gate){
      assert.ok(checkOut(home))
      check(gate.filter(d=>d!==home))
      const remote=places.find(d=>d.id.startsWith('bike-fuhua-north-'))
      rider.yaw=Math.PI/2
      assert.ok(checkIn([remote.x,remote.z,remote.y]))
      check(gate.map(d=>d===home?rider.parked:d))
      assert.ok(checkOut(rider.parked))
      check(gate.filter(d=>d!==home))
      assert.ok(checkIn(null))
      check(gate)
    }
  }finally{
    checkIn(null)
    kit.dispose()
  }
})

test('骑行前后轮共用一个网格，转向时按各自投影取踏面高度，平移不重传顶点',()=>{
  const kit=makeRideShadows(x=>x<0?.0674:.075)
  const {mesh}=kit
  const pose={x:0,y:.075,z:2},state={yaw:Math.PI/2,turn:.45}
  kit.update(pose,state)
  verifyBatch(mesh)
  const {position,color}=mesh.geometry.attributes
  const center=i=>mesh.localToWorld(new Vector3().fromBufferAttribute(position,i))
  const rear=center(0),front=center(position.count/2)
  near(rear.x,-.110)
  near(rear.y,.0674+.0015)
  near(front.x,.09+.016*Math.cos(state.turn))
  near(front.z,2+.016*Math.sin(state.turn))
  near(front.y,.075+.0015)
  const versions=[position.version,color.version]
  pose.z+=1
  kit.update(pose,state)
  near(center(0).z,3)
  assert.deepEqual([position.version,color.version],versions)
  kit.dispose()
})

test('实际抬把周期内前轮影渐隐至零再恢复，后轮始终贴地且浓度稳定',()=>{
  const pose=gate[0],state=makeRide(pose.yaw)
  state.speed=3.5
  const kit=makeRideShadows()
  kit.update(pose,state)
  const {position,color}=kit.mesh.geometry.attributes
  const first=color.count/2,initial=color.getW(first),rear=color.getW(0)
  assert.ok(initial>0&&rear>0)
  let soft=false,gone=false
  for(let i=0;i<60;i++){
    stepRide(state,{lift:i===0,forward:1},1/60)
    kit.update(pose,state)
    near(position.getZ(0),-.110)
    near(position.getY(0)+kit.mesh.position.y,pose.y+.0015)
    near(color.getW(0),rear)
    if(color.getW(first)>0&&color.getW(first)<initial)soft=true
    if(state.lift>.2){
      gone=true
      for(let j=first;j<color.count;j++)assert.equal(color.getW(j),0)
    }
  }
  assert.ok(soft&&gone)
  near(color.getW(first),initial)
  kit.dispose()
})

test('静止时复用铺装高度，靠近人物的两侧比外侧更淡',()=>{
  let calls=0
  const kit=makeRideShadows(()=>{calls++;return .075})
  const pose={x:0,y:.075,z:0}
  for(let i=0;i<3;i++)kit.update(pose,{yaw:0})
  assert.equal(calls,2)
  const {position,color}=kit.mesh.geometry.attributes
  const half=position.count/2
  for(const base of [0,half]){
    // 在同一圈内比较前、后两端，避开胎底中心和全透边缘。
    const edges=[]
    for(let i=base;i<base+half;i++){
      const z=position.getZ(i)
      if(Math.abs(position.getX(i))<1e-6&&Math.abs(Math.abs(z-position.getZ(base))-.033)<1e-5){
        edges.push([Math.abs(z),color.getW(i)])
      }
    }
    edges.sort((a,b)=>a[0]-b[0])
    assert.equal(edges.length,2)
    assert.ok(edges[0][1]<edges[1][1])
  }
  kit.dispose()
})

test('卸载时释放轮影实例、几何与材质',()=>{
  for(const kit of [makeStandShadows(2),makeRideShadows()]){
    const {mesh}=kit
    if(mesh.isInstancedMesh)new Group().add(mesh)
    const resources=[mesh.geometry,mesh.material]
    if(mesh.isInstancedMesh)resources.push(mesh)
    const released=new Set()
    for(const resource of resources)resource.addEventListener('dispose',()=>released.add(resource))
    kit.dispose()
    assert.equal(mesh.parent,null)
    assert.equal(released.size,resources.length)
  }
})
