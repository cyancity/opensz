import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import {streetSignalBatch} from './streetSignalBatch.js'
import {streetArms, ARM} from './streetArms.js'
import {streetFurniture} from '../collision/streetLayout.js'
import {streetSignals} from './signalLayout.js'
import {driveSweep,sweepAt} from '../collision/world.js'
import {Y} from '../geo/surfaceLevels.js'
import {streetFloorAt} from '../geo/streetFloor.js'
import {createDriveFocus,stepDriveFocus} from '../driveFocus.js'
import {responsiveFov} from '../touch/fov.js'
import {filterByView,makeVisibility} from '../../perf/streetVisibility.js'

const every=streetArms()
const arms=every.filter(a=>a.lamp)
const lamps=streetFurniture().lamps
const dir=s=>Math.abs(s.fx)>.9 ? (s.fx>0?'E':'W') : (s.fz>0?'S':'N')
const key=a=>a.stop.index+dir(a.stop)
// 旧值：['10W','10N','22N','64N','81W','85S','86N','87E','87W']，且只在路灯承载的悬臂里找。
// 64N、81W、86N 原先靠路灯承载，是因为路口被地砖盖满时，立在车道里的树挡住了原杆悬臂。
// 车道露出、树随之移除后，这三个来向由原信号杆承载，故改在全部悬臂里找，检查项不变。
// 22N 的路灯 (172.816,-97.156) 原先站在被盖住的车道上；车道露出后，最近的实铺面在 x≈173.55，
// 距该来向停止线中线 4.82，超过悬臂可达的 4.09，没有合法灯杆可挂，不再计入下表，另由下面的测试逐点证明。
const wanted=['10W','10N','64N','81W','85S','86N','87E','87W']

function signals(t){
  const {signalIM,lensIM,updateStreetSignals}=streetSignalBatch(new T.BoxGeometry(),Y.paving)
  t.after(()=>{
    for(const m of [signalIM,lensIM]){m.dispose();m.material.dispose();m.geometry.dispose()}
  })
  return {boxes:signalIM.children[1],lenses:lensIM.children[1],update:updateStreetSignals}
}

function find(mesh,arm,step=1){
  const a=mesh.instanceMatrix.array
  for(let i=0;i<mesh.count;i+=step){
    const k=16*i
    if(Math.abs(a[k+12]-arm.x)<.0001 && Math.abs(a[k+14]-arm.z)<.0001)return i
  }
  return -1
}

test('照明杆只承载一组新增车行灯，灯脚位于路缘，整箱在通行面上方',()=>{
  const used=new Set()
  for(const a of arms){
    const lamp=lamps.find(p=>p.x===a.x&&p.z===a.z)
    assert.ok(lamp && !used.has(lamp),key(a))
    used.add(lamp)
    for(let i=0;i<16;i++){
      const y=streetFloorAt(a.x+.055*Math.cos(i*Math.PI/8),a.z+.055*Math.sin(i*Math.PI/8))
      assert.ok(y===Y.paving || y===Y.curb,key(a))
    }
    const {fx,fz}=a.stop
    for(const u of [-ARM.width/2,0,ARM.width/2])for(const v of [-ARM.depth/2,ARM.depth/2]){
      assert.equal(streetFloorAt(a.hx-fz*u+fx*v,a.hz+fx*u+fz*v),Y.major,key(a))
    }
  }
})

test('彩田、金田等路口窄屏盲区，合法停车点在近远追尾和横竖屏可见完整灯面',t=>{
  const {boxes,lenses,update}=signals(t)
  const lens=new T.Matrix4(), pos=new T.Vector3()
  const samples={}
  for(const id of wanted){
    const a=every.find(a=>key(a)===id)
    assert.ok(a,id)
    const s=a.stop,side=s.length*2.5-1.5
    let hits=0
    for(const d of [31,20,12,4.2,2.4])for(const m of [-side,0,side]){
      const x=s.x-(s.fx*d+s.fz*m)/5,z=s.z-(s.fz*d-s.fx*m)/5
      // 只使用整个车宽都有沥青的机位。个别外围路口的平直投影会落在弯道外。
      if([-.2,0,.2].some(k=>streetFloorAt(x-s.fz*k,z+s.fx*k)!==Y.major))continue
      assert.equal(driveSweep(x-s.fx*.5,z-s.fz*.5,x+s.fx*.5,z+s.fz*.5,.21),1,id)
      const v={kind:'car',x:x*5,z:z*5,yaw:Math.atan2(s.fx,s.fz),speed:0,groundY:Y.major}
      for(const far of [false,true]){
        const f=stepDriveFocus(createDriveFocus(),v,1/60,far,false,()=>false,()=>1)
        for(const [w,h] of [[375,812],[844,390]]){
          const cam=new T.PerspectiveCamera(responsiveFov(f.fov,w/h,true),w/h,.01,300)
          cam.position.set(f.x,f.y,f.z)
          cam.lookAt(f.lookX,f.lookY,f.lookZ)
          cam.updateMatrixWorld()
          update(1,cam)
          const i=find(boxes,a,4)
          assert.ok(i>=0 && i+3<lenses.count,id+' '+m+' '+d)
          for(let j=0;j<3;j++){
            lenses.getMatrixAt(i+j,lens)
            pos.setFromMatrixPosition(lens)
            assert.equal(sweepAt(f.x,f.z,pos.x,pos.z,.03,f.y-Y.major,ARM.level),1,id)
            pos.project(cam)
            assert.ok(Math.abs(pos.x)<.85&&Math.abs(pos.y)<.8&&Math.abs(pos.z)<1,id)
          }
          hits++
        }
      }
    }
    assert.ok(hits>=16,id)
    if(id==='22N' || id.startsWith('10'))assert.equal(hits,60,id)
    samples[id]=hits
  }
  t.diagnostic(JSON.stringify(samples))
})

test('彩田路 × 福华路北向：落脚在实铺面上的任何位置都挂不到悬臂，该来向没有车行灯臂',()=>{
  // 旧代码里 22N 靠路灯 (172.816,-97.156) 承载，灯脚站在被地砖盖住的车道上。车道露出后，
  // 逐点遍历停止线周围 22 单位：满足来向距离 4~20、悬臂可达（横距不超过 ARM.reach 加停止线半宽减 0.18）、
  // 臂端在干路沥青上、杆脚整周是铺面或路缘的位置，一个都没有。若将来放宽悬臂可达范围或改了铺面，
  // 这里会出现可用落脚点，届时应补灯杆并把本测试改成要求 22N 有灯臂。
  const pole=streetSignals.find(p=>p.index===22&&p.stop.fz<-.9),s=pole.stop
  assert.equal(key({stop:s}),'22N')
  assert.ok(!every.some(a=>a.stop===s),'22N')
  let sites=0,probed=0
  for(let x=s.x-22;x<=s.x+22;x+=.1)for(let z=s.z-22;z<=s.z+22;z+=.1){
    const advance=-s.distance(x,z)
    if(advance<4||advance>20)continue
    const offset=(z-s.z)*s.fx-(x-s.x)*s.fz,span=Math.abs(offset)
    if(span<.91||span>ARM.reach+s.length/2-.18)continue
    const side=-Math.sign(offset),reach=Math.min(ARM.reach,span)
    probed++
    if(streetFloorAt(x-side*reach*s.fz,z+side*reach*s.fx)!==Y.major)continue
    let paved=true
    for(let i=0;i<8&&paved;i++){
      const y=streetFloorAt(x+.055*Math.cos(i*Math.PI/4),z+.055*Math.sin(i*Math.PI/4))
      paved=y===Y.paving||y===Y.curb
    }
    if(paved)sites++
  }
  assert.ok(probed>5000,String(probed))
  assert.equal(sites,0)
})

test('金田路远端共杆灯随相机转头同步裁剪，视距边界始终存在支柱',t=>{
  const {boxes,lenses,update}=signals(t)
  const scene=new T.Scene(), geo=new T.BoxGeometry(), mat=new T.MeshBasicMaterial()
  const poles=new T.InstancedMesh(geo,mat,lamps.length)
  t.after(()=>{poles.dispose();geo.dispose();mat.dispose()})
  const m=new T.Matrix4()
  lamps.forEach((p,i)=>poles.setMatrixAt(i,m.makeRotationY(p.ry).setPosition(p.x,Y.paving,p.z)))
  scene.add(filterByView(poles))
  const draw=makeVisibility(scene)
  const a=arms.find(a=>key(a)==='10N'),cam=new T.PerspectiveCamera(78,375/812,.01,300)
  const {fx,fz}=a.stop
  function frame(d,yaw){
    cam.position.set(a.x-d*fx,.95,a.z-d*fz)
    cam.rotation.set(0,Math.atan2(-fx,-fz)+yaw,0)
    cam.updateMatrixWorld()
    draw(cam,1/60)
    update(1,cam)
    assert.equal(boxes.count,lenses.count)
    for(const arm of arms)if(find(boxes,arm,4)>=0)assert.ok(find(poles,arm)>=0,key(arm))
    return find(boxes,a,4)>=0
  }
  assert.equal(frame(30,0),true)
  assert.equal(frame(30,Math.PI),false)
  assert.equal(frame(30,0),true)
  assert.equal(frame(32,0),false)
  for(const d of [30.99,29,25.1,24,23.51,23.49,23.48,24.2]){
    for(const yaw of [0,.09,.31,.38,.41,.7,1.2,Math.PI,-1,-.3,0])frame(d,yaw)
  }
})
