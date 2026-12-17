import test from 'node:test'
import assert from 'node:assert/strict'
import {quality} from '../perf/settings.js'
import {radiansForDrag} from '../perf/look.js'
import {createDriveFocus,stepDriveFocus} from './driveFocus.js'
import {createDriverLook} from './motoring/driverLook.js'

const close = (a,b) => assert.ok(Math.abs(a - b) < 1e-6, a + ' vs ' + b)
const empty = () => false
const free = () => 1

test('仅座舱减小鼠标和触摸环视增益，切回跟车沿用玩家设置',t=>{
  const saved=quality.curve
  t.after(()=>{quality.curve=saved})
  quality.curve='linear'
  let seat=true
  const driver=createDriverLook(()=>seat)
  for(const touch of [false,true])for(seat of [true,false]){
    driver.reset()
    driver.move(35,21,touch)
    const {yaw,pitch}=driver.step(0)
    close(yaw,-radiansForDrag(35,touch,seat?.58:1))
    close(pitch,-radiansForDrag(21,touch,seat?.58:1,true))
  }
})

test('右键持续多圈环视，过 ±π 无反向跳变，松手取最近环线回正', () => {
  const driver = createDriverLook()
  driver.start()
  let travel = 0, previous = 0
  for (let i = 0; i < 140; i++) {
    driver.move(50,0)
    const {yaw,pitch} = driver.step(1/60)
    const delta = Math.atan2(Math.sin(yaw - previous), Math.cos(yaw - previous))
    assert.ok(delta < 0 && delta > -.25)
    assert.equal(pitch,0)
    travel += delta
    previous = yaw
  }
  assert.ok(travel < -Math.PI * 4)
  driver.move(0,120)
  const angle = {...driver.step(1/60)}
  for (let i=0; i<300; i++) assert.deepEqual(driver.step(1/60),angle)
  driver.end()
  let distance = Math.hypot(angle.yaw,angle.pitch)
  for (let i=0; i<40; i++) {
    const {yaw,pitch} = driver.step(1/60)
    assert.ok(Math.hypot(yaw,pitch) <= distance)
    assert.ok(yaw * angle.yaw >= 0 && pitch * angle.pitch >= 0)
    distance = Math.hypot(yaw,pitch)
  }
  assert.equal(distance,0)
})

test('普通拖动延迟回正，沿用横竖及触控灵敏度，减少动态效果时缩短回正', t => {
  const saved = {...quality}
  t.after(()=>Object.assign(quality,saved))
  Object.assign(quality,{curve:'linear',sensitivity:.8,touchSensitivity:1.6,horizontal:.5,vertical:.9})
  for (const touch of [false,true]) for (const hz of [30,60,120]) {
    const driver = createDriverLook()
    driver.move(87,32,touch)
    for (let i=0; i<hz*.6; i++) {
      const {yaw,pitch} = driver.step(1/hz,true)
      close(yaw, -radiansForDrag(87,touch))
      close(pitch, -radiansForDrag(32,touch,1,true))
    }
    for (let i=0; i<hz*.30; i++) driver.step(1/hz,true)
    assert.deepEqual(driver.step(0),{yaw:0,pitch:0})
    driver.move(23,2000,touch)
    assert.equal(driver.step(0).pitch,-.72)
    driver.move(0,-2400,touch)
    assert.equal(driver.step(0).pitch,.6)
    driver.reset()
    driver.move(NaN,8)
    assert.deepEqual(driver.step(0),{yaw:0,pitch:0})
  }
})

test('近远跟车环视时探测扫掠方向与镜臂一致，绕车不改变车身，镜臂避障后恢复', () => {
  for (const far of [false,true]) {
    const v = Object.freeze({x:20,z:5,yaw:0,speed:0})
    const f = createDriveFocus()
    const step = (look,sweep = free) => stepDriveFocus(f,v,1/60,far,false,empty,sweep,look)
    const original = {...step()}
    const look = {yaw:Math.PI/2,pitch:0}
    step(look)
    close(f.x, 4 - original.arm)
    close(f.z, 1)
    close(f.lookX, 4 + original.arm * .5)
    close(f.y,original.y)
    step(look,(ax,az,bx,bz,r,y,endY) => {
      close(ax,4);close(az,1);close(bx,4 - original.arm - .085);close(bz,1)
      close(r,.105);close(y,.33)
      assert.ok(endY > original.y)
      return .34
    })
    const blocked = f.arm
    assert.ok(blocked < original.arm * .34)
    close(f.x,4-blocked)
    close(f.z,1)
    for (let i=0; i<180; i++) step()
    close(f.z,original.z)
    step({yaw:Math.PI,pitch:-.68})
    assert.ok(f.z > 1 && f.y > original.y)
    close(f.x,4)
    step({yaw:Math.PI,pitch:.58})
    assert.ok(f.z > 1 && f.y > .33 && f.y < original.y)
    step({yaw:0,pitch:0})
    close(f.x,original.x)
    close(f.z,original.z)
    close(f.y,original.y)
  }
})
