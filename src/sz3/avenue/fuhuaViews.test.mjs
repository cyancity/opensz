import test from 'node:test'
import assert from 'node:assert/strict'
import {PerspectiveCamera} from 'three'
import {createFuhuaFlow} from './fuhuaQueue.js'
import {advanceTraffic,createContacts} from './mobileCollision.js'
import {trafficPose} from './trafficFlow.js'
import {createDriveFocus,stepDriveFocus} from '../driveFocus.js'
import {responsiveFov} from '../touch/fov.js'
import {capturePairFrame,decodePair} from '../social/pair/wire.js'
import {createPassengerLens} from '../social/pair/lens.js'
import {createConvoy} from '../social/pair/convoy.js'
import {REACH} from '../social/pair/convoyWire.js'
import {VEHICLE_SPECS} from '../../drive/powertrain.js'

function crew(){
  const flow=createFuhuaFlow(),contacts=createContacts()
  // 福华路在乘客协议中的固定槽位是 14 和 15。本测试不运行另两条大道。
  const rows=Array.from({length:14},()=>({cars:[]})).concat(flow.lanes)
  return {flow,contacts,convoy:createConvoy(()=>rows),slots:flow.lanes.flatMap(r=>r.cars)}
}

function advance(time,camera,team,driver){
  const {flow,contacts,slots}=team
  flow.observe(camera,time)
  const previous=slots.map(c=>c.x)
  advanceTraffic(flow,contacts,time,.2,null,driver,driver?[driver]:[],()=>assert.fail('测试车辆被撞'))
  let returns=0
  for(const [j,row] of flow.lanes.entries()){
    for(const [k,c] of row.cars.entries()){
      const i=j*row.cars.length+k
      assert.equal(c,slots[i])
      if(Math.abs(previous[i]-c.x)<1)continue
      // 相机距端点不到 90m，只有真正的远端回收可以发生。
      returns++
      for(const x of [previous[i],c.x]){
        const p=flow.road.laneAt(x,row.dir,0)
        assert.ok(Math.hypot(camera.position.x-p.x,camera.position.z-p.z)>85)
        if(driver)assert.ok(Math.hypot(driver.x*.2-p.x,driver.z*.2-p.z)>85)
      }
    }
  }
  return returns
}

test('两种跟车镜头和横竖屏副驾，原槽位镜像，回头不出现本地或远端跳车',()=>{
  for(const far of [false,true]){
    const dir=far?-1:1
    const host=crew(),guest=crew()
    const width=far?844/390:390/844
    const eye=new PerspectiveCamera(60,width,.01,1000)
    const other=new PerspectiveCamera(60,1/width,.01,1000)
    const lens=createPassengerLens({update(){}})
    const focus=createDriveFocus()
    const {road}=host.flow
    const x=(dir>0?road.east:road.west)-dir*15
    const z=(road.laneAt(x,1,0).z+road.laneAt(x,-1,0).z)*.5
    const vehicle={kind:'car',spec:VEHICLE_SPECS['city-crossover'],yaw:dir*Math.PI/2,
      x:x*5,y:0,z:z*5,groundY:road.groundY,vx:0,vz:0,speed:0}
    const ticket={scene:'street',id:2,born:1797500000000,nonce:7,car:2}
    const peers=[{id:2,state:{pose:7,car:2}}]
    let shared=0,moved=0,local=0
    for(let seq=1;seq<=1350;seq++){
      const time=seq*.2
      const yaw=seq%17===0?Math.PI:0
      const f=stepDriveFocus(focus,vehicle,.05,far,false,()=>false,()=>1,{yaw,pitch:0})
      eye.position.set(f.x,f.y,f.z)
      eye.lookAt(f.lookX,f.lookY,f.lookZ)
      eye.fov=responsiveFov(f.fov,width,true)
      eye.updateProjectionMatrix()
      const packet=capturePairFrame(eye,vehicle,far?'far':'near',{...ticket,seq,ms:seq*200})
      assert.ok(packet)
      const frame=decodePair(packet)
      assert.ok(lens.show(other,peers,2,frame))
      moved+=advance(time,eye,host,vehicle)
      local+=advance(time,other,guest,null)
      const convoy=host.convoy.capture(packet,time)
      assert.ok(guest.convoy.receive(convoy,frame))
      guest.convoy.advance(frame)
      const projected=guest.convoy.read().positions
      for(const [body,render] of projected){
        const i=guest.slots.indexOf(body)
        assert.ok(i>=0)
        const c=host.slots[i]
        const p=trafficPose(c,i<22?-1:1,0,{})
        assert.ok(Math.hypot(p.x-render.x,p.z-render.z)<.01)
        assert.ok(Math.hypot(p.x-x,p.z-z)<=REACH+.01)
        assert.equal(body.kind,c.kind)
        shared++
      }
    }
    assert.ok(shared>100 && moved>20 && local>20)
    lens.restore()
    guest.convoy.clear()
  }
})
