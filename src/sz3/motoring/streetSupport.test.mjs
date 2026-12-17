import test from 'node:test'
import assert from 'node:assert/strict'
import {Group,Mesh,BoxGeometry,MeshBasicMaterial,Frustum,Matrix4,PerspectiveCamera} from 'three'
import {trialBays,ownedBay} from '../avenue/parkingBays.js'
import {streetFloorAt} from '../geo/streetFloor.js'
import {vehicleFloor,showLocalFleet} from './streetSupport.js'

test('all street cars begin on the same support as the street, including the western bay',()=>{
  const v={}
  for(const {x,z} of [...trialBays,ownedBay]){
    Object.assign(v,{x:5*x,z:5*z})
    assert.equal(vehicleFloor(v,false),streetFloorAt(x,z))
    assert.equal(vehicleFloor(v,true),vehicleFloor(v,false))
  }
  Object.assign(v,{x:-685,z:-300})
  assert.equal(vehicleFloor(v,false),.039)
  let past=.039
  for(let i=0;i<=300;i++){
    v.speed=i*.01
    const next=vehicleFloor(v,true)
    assert(next>=past&&next-past<.00012)
    past=next
  }
  assert.equal(past,.061)
  v.speed=0
  v._curb=.014
  assert.equal(vehicleFloor(v,true),.061+.014)
  assert.equal(vehicleFloor(v,false),.039)
})

test('a scenic guest only sees the shared car at all six trial bays, then gets their real parked car back',()=>{
  const scene=new Group(),local=new Group(),cockpit=new Group()
  const car=new Mesh(new BoxGeometry(.37,.3,.89),new MeshBasicMaterial())
  const peer=car.clone(),smoke=new Group()
  car.name='mine'
  peer.name='remote'
  local.add(car,cockpit,smoke)
  cockpit.visible=false
  const camera=new PerspectiveCamera(50,1,.01,50)
  const eye=new Frustum()
  function seen(panel){
    showLocalFleet(local,panel)
    const hits=[]
    scene.traverseVisible(o=>{if(o.isMesh&&eye.intersectsObject(o))hits.push(o.name)})
    return hits
  }
  scene.add(local,peer)
  for(const {x,z,yaw} of trialBays){
    car.position.set(x,.2,z)
    car.rotation.y=yaw
    peer.position.copy(car.position)
    peer.rotation.copy(car.rotation)
    camera.position.set(x,.6,z-1.7)
    camera.lookAt(car.position)
    camera.updateMatrixWorld()
    eye.setFromProjectionMatrix(new Matrix4().multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse))
    scene.updateMatrixWorld()
    peer.visible=true
    assert.deepEqual(seen('scenic'),['remote'])
    assert(local.children.includes(smoke)&&!local.visible)
    peer.visible=false
    assert.deepEqual(seen(null),['mine'])
    assert(!cockpit.visible&&car.position.x===x&&car.position.z===z)
  }
  car.geometry.dispose()
  car.material.dispose()
})
