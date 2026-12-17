import test from 'node:test'
import assert from 'node:assert/strict'
import {PerspectiveCamera,Vector3} from 'three'
import {streetFloorAt} from '../../geo/streetFloor.js'
import {clipCamera} from '../../collision/move.js'
import {createStreetStudio} from './studio.js'

for(const [w,h,fov] of [[944,552,48],[337,730,71],[759,351,54]]){
  test('both friends stay framed beside the station '+w+'x'+h,()=>{
    const a={x:-91.55,z:-195.51,height:180},b={x:-91.67,z:-195.35,height:165}
    for(const p of [a,b])p.y=streetFloorAt(p.x,p.z)
    const lens={yaw:0,pitch:0}
    const args={ax:a.x,az:a.z,base:a.y,height:a.height,yaw:Math.PI/2,lens,clip:clipCamera}
    const camera=new PerspectiveCamera(fov,w/h,.045,480)
    let visible=true
    const studio=createStreetStudio(()=>visible?b:null)
    assert.ok(studio.aim(camera,args),studio.hint())
    camera.updateMatrixWorld()
    assert.equal(studio.hint(),'')
    for(const p of [a,b])for(let i=0;i<60;i++)for(const y of [0,p.height/500]){
      const v=new Vector3(p.x+Math.sin(i)*.065,p.y+y,p.z+Math.cos(i)*.065).project(camera)
      assert(Math.abs(v.x)<.88&&Math.abs(v.y)<.92&&v.z<1&&v.z>0)
    }
    const before=camera.position.clone()
    const up=camera.up.clone(),forward=camera.getWorldDirection(new Vector3())
    assert.equal(studio.toggleCrop(),true)
    assert(studio.aim(camera,args),studio.hint())
    assert.equal(studio.hint(),'')
    camera.updateMatrixWorld()
    assert(Math.abs(camera.getWorldDirection(new Vector3()).dot(forward)-1)<1e-5,'same angle')
    assert(camera.up.equals(up))
    const upper=(a.y+b.y)/2+Math.max(a.height,b.height)*.75/500
    const centre=new Vector3((a.x+b.x)/2,upper,(a.z+b.z)/2)
    assert(camera.position.distanceTo(centre)<before.distanceTo(centre),'tighter view')
    for(const p of [a,b])for(let i=0;i<36;i++)for(const h of [.5,.93,1.04]){
      const v=new Vector3(p.x+Math.sin(i)*.052,p.y+p.height/500*h,p.z+Math.cos(i)*.052).project(camera)
      assert(Math.abs(v.x)<.88&&Math.abs(v.y)<.92&&v.z<1&&v.z>0)
    }
    assert.equal(studio.toggleCrop(),false)
    assert(studio.aim(camera,args))
    assert(camera.position.distanceTo(before)<1e-8,'full body composition restored')
    lens.yaw=.06
    studio.aim(camera,args)
    assert(camera.position.distanceTo(before)>.001)
    visible=false
    assert(!studio.aim(camera,args))
    assert.equal(studio.hint(),'')
  })
}

test('a blocked boom leaves the caller in charge with a hint instead of teleporting the camera',()=>{
  const studio=createStreetStudio(()=>({x:0,y:0,z:0,height:180}),()=>true)
  const view=new PerspectiveCamera(55,1.7,.01,100)
  const opts={ax:.32,az:0,base:0,height:168,yaw:0,lens:{yaw:0,pitch:0},clip:()=>0}
  assert.equal(studio.aim(view,opts),false)
  assert.match(studio.hint(),/空间不足/)
  assert.equal(view.position.length(),0)
})
