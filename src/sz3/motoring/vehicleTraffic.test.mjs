import test from 'node:test'
import assert from 'node:assert/strict'
import {CARS} from '../../cars/registry.js'
import {createVehicleState} from '../../drive/physics.js'
import {createContacts,resolveTraffic} from '../avenue/mobileCollision.js'
import {TYPES,trafficPose} from '../avenue/trafficFlow.js'

// Measure the live traffic resolver independently of the parking solver.
// The moving contact normal must still be reported in street coordinates.
function meet(model,kind,sign,across,gap){
  const x=-108,dir=1,lane=2
  const c={kind,x,frameX:x,half:TYPES[kind].length*.1,scale:1,v:0,pull:0,shift:0,turn:0}
  const pose=trafficPose(c,dir,lane,{})
  const s=Math.sin(pose.yaw),co=Math.cos(pose.yaw)
  const v=createVehicleState(model,'car',pose.x*5,pose.z*5,pose.yaw)
  const along=(TYPES[kind].length+v.spec.length)/2
  const side=(TYPES[kind].width+v.spec.width)/2
  const dx=sign*(across?co:s),dz=sign*(across?-s:co)
  v.x+=((across?side:along)+gap)*dx
  v.z+=((across?side:along)+gap)*dz
  v.vx=-dx*8;v.vz=-dz*8
  const hits=[]
  resolveTraffic({lanes:[{dir,lane,cars:[c]}]},createContacts(),1,1/60,null,v,h=>hits.push(h))
  return {hits,v,c,dx,dz}
}

for(const kind of ['sedan','bus'])test(kind+' 与九种街车分别校验前后左右，间隔 1 cm 不触发，压入 1 cm 有法向反弹',()=>{
  for(const model of CARS)for(const sign of [1,-1])for(const side of [false,true]){
    const clear=meet(model,kind,sign,side,.01)
    assert.equal(clear.hits.length,0)
    assert.equal(clear.v.collided,false)
    assert.equal(clear.c.brake,undefined)
    const {hits,v,c,dx,dz}=meet(model,kind,sign,side,-.01)
    assert.ok(v.collided,model.id)
    assert.equal(hits.length,1)
    assert.equal(hits[0].kind,'traffic')
    assert.ok(Math.abs(hits[0].closing-8)<1e-5)
    assert.ok(hits[0].nx*dx+hits[0].nz*dz>.9999)
    assert.ok(v.vx*dx+v.vz*dz>0)
    assert.equal(c.brake,1)
  }
})
