import test from 'node:test'
import assert from 'node:assert/strict'
import {PerspectiveCamera, Vector3} from 'three'
import {createVehicleState, stepVehicle} from '../../drive/physics.js'
import {VEHICLE_SPECS} from '../../drive/powertrain.js'
import {createCockpit} from './cockpit.js'
import {cockpitAngle, stepCockpitAngle} from './cockpitSteer.js'

const gt3 = 'gpt-992-gt3'
const tau = 2 * Math.PI
const close = (x, y, e=1e-8) => assert.ok(Math.abs(x-y)<e, x+' vs '+y)
const rack = angle => cockpitAngle(gt3,angle)

test('GT3 中位和外侧的局部传动比，普通满舵和漂移满舵都保留完整圈数', () => {
  const h = 1e-5
  close(rack(h)/h,14.2)
  close((rack(.6)-rack(.6-h))/h,11.2)
  close(rack(.6),7.8)
  for (const a of [.55,.60]) {
    const total = (rack(a)-rack(-a))/tau
    assert.ok(total >= 2.3 && total <= 2.5,total)
  }
  assert.ok(rack(.60)>rack(.55))
  assert.equal(rack(1.5),rack(.6))
  assert.equal(rack(-1.5),rack(-.6))
  for (const invalid of [null,undefined,NaN,Infinity,-Infinity]) assert.equal(rack(invalid),0)
})

test('九种车的行程各有标定，正负对称、连续递增且没有整圈折返', () => {
  const cars = Object.values(VEHICLE_SPECS).filter(s=>!s.bike)
  assert.equal(cars.length,9)
  const turns = new Set()
  for (const {id} of cars) {
    let previous = 0
    for (let i=1;i<=600;i++) {
      const angle = cockpitAngle(id,i/1000)
      close(cockpitAngle(id,-i/1000),-angle)
      assert.ok(angle>previous && angle-previous<.02,id)
      previous = angle
    }
    turns.add(previous)
  }
  assert.equal(turns.size,cars.length)
  assert.equal(cockpitAngle('unknown',.5),rack(.5))
})

test('20–144 Hz 两边急反打经过中位，逐帧无取模跳变，不因长帧倒转', () => {
  for (const hz of [20,30,60,75,120,144]) for (const sign of [1,-1]) {
    let angle = sign * rack(.6), travel = 0, count = 0, crossed = 0
    const target = -angle
    while (angle!==target && count<hz) {
      const next = stepCockpitAngle(angle,target,1/hz)
      assert.ok(sign*(next-angle)<0 && Math.abs(next-angle)<Math.PI)
      travel += Math.abs(next-angle)
      angle = next
      count++
      if (!crossed && sign*angle<=0) crossed = count
    }
    close(travel,15.6)
    assert.equal(angle,target)
    assert.ok(crossed>0 && crossed/hz<=Math.max(3/hz,.075))
    assert.ok(count>=6 && count/hz<=Math.max(6/hz,.15))
  }
  assert.equal(stepCockpitAngle(7,-7,0),7)
  assert.equal(stepCockpitAngle(7,-7,NaN),7)
  assert.ok(stepCockpitAngle(7,-7,1)>7-Math.PI)
})

test('真实物理左右前轮夹住等效转角，常规转向和回盘逐帧同步，不改车身', () => {
  const seat = createCockpit(()=>null), camera = new PerspectiveCamera(65,16/9,.045,480)
  const v = createVehicleState({id:gt3},'car',0,0,0)
  v.wheels = [-.75,.75].map(x=>({front:true,x,z:1.3}))
  v.driving = true
  v.controls = {throttle:0,brake:0,steer:0}
  seat.update(camera,v,1/60)
  const wheel = seat.root.getObjectByName('steering')
  for (const steer of [1,-1,0]) {
    v.controls.steer = steer
    for (let frame=0;frame<180;frame++) {
      stepVehicle(v,1/60,[])
      const [right,left] = v.wheels
      assert.ok(right.angle<=v.wheelAngle+1e-12 && v.wheelAngle<=left.angle+1e-12)
      const before = [v.x,v.z,v.yaw,v.speed,v.steer,v.wheelAngle,left.angle,right.angle]
      seat.update(camera,v,1/60)
      assert.deepEqual([v.x,v.z,v.yaw,v.speed,v.steer,v.wheelAngle,left.angle,right.angle],before)
      close(wheel.rotation.z,rack(v.wheelAngle))
    }
    close(wheel.rotation.z,rack(.55*steer),.0001)
  }
  seat.dispose()
})

test('GT3 十二点黄色回正标跟随盘面，倒车方向不变，旋屏连续，重新入座立即对齐', () => {
  const seat = createCockpit(()=>null), camera = new PerspectiveCamera(65,16/9,.045,480)
  const v = {spec:VEHICLE_SPECS[gt3],wheelAngle:0,speed:-3,gear:-1}
  const update = (angle,dt=1/60) => {
    v.wheelAngle = angle
    seat.update(camera,v,dt)
    seat.root.updateMatrixWorld()
    return seat.root.getObjectByName('steering')
  }
  const wheel = update(0)
  const {position,color} = wheel.geometry.attributes
  const mark = new Vector3()
  for (let i=0;i<position.count;i++) {
    if (position.getY(i)>.35 && Math.abs(position.getX(i))<1e-6 &&
      color.getX(i)>1 && color.getY(i)>.4 && color.getZ(i)<.1) {
      mark.fromBufferAttribute(position,i)
      break
    }
  }
  assert.ok(mark.y>.35)
  const lateral = angle => {
    const rim = update(angle)
    return mark.clone().applyMatrix4(rim.matrixWorld).x-rim.getWorldPosition(new Vector3()).x
  }
  assert.ok(lateral(.02)<0)
  assert.ok(lateral(-.02)>0)
  close(lateral(0),0)
  const partial = update(.6).rotation.z
  camera.aspect = 390/844
  close(update(.6,0).rotation.z,partial)
  seat.root.visible = false
  close(update(-.6).rotation.z,-7.8)
  v.spec = VEHICLE_SPECS['city-hatch']
  close(update(.55).rotation.z,cockpitAngle(v.spec.id,.55))
  seat.dispose()
})
