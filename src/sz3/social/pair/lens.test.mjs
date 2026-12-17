import test from 'node:test'
import assert from 'node:assert/strict'
import {PerspectiveCamera} from 'three'
import {createPassengerLens} from './lens.js'

const peer={id:2,state:{pose:7,car:1,x:0,y:0,z:0,yaw:0}}
const frame={car:1,x:2,y:.21,z:3,yaw:2,dx:0,dy:.5,dz:2,qx:0,qy:0,qz:0,qw:1,fov:65}

test('同游镜头与车身共用一个时间点，不改乘客的画幅、原视角或公开车姿',()=>{
  const camera=new PerspectiveCamera(57,.49,.045,440)
  camera.position.set(4,1,5)
  camera.rotation.set(-.3,.35,0)
  const lens=createPassengerLens()
  const rotation=camera.quaternion.clone()
  const visible=lens.show(camera,[peer],peer.id,frame)
  assert.equal(camera.aspect,.49)
  assert.deepEqual(camera.position.toArray(),[2,.71,5])
  assert.equal(visible[0].state.yaw,2)
  assert.equal(peer.state.yaw,0)
  assert.equal(visible[0].state.x,camera.position.x)
  lens.show(camera,[peer],2,{...frame,z:-6})
  assert.equal(camera.position.z,-4)
  lens.restore()
  assert.deepEqual(camera.position.toArray(),[4,1,5])
  assert.ok(rotation.equals(camera.quaternion))
  assert.equal(camera.fov,57)
  camera.fov=58
  lens.restore()
  assert.equal(camera.fov,58)
})
test('换人或换车时不展示替身',()=>{
  const lens=createPassengerLens()
  const camera=new PerspectiveCamera()
  assert.equal(lens.show(camera,[peer],3,frame),null)
  assert.equal(lens.show(camera,[peer],2,{...frame,car:2}),null)
  assert.deepEqual(camera.position.toArray(),[0,0,0])
})
