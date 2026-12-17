import test from 'node:test'
import assert from 'node:assert/strict'
import {newPortrait,adjustPortrait,turnPortrait,framePortrait,wheelDelta} from './portrait.js'

test('特写完全拉近时限制头部绕看区域，反向滚轮退回普通视角',()=>{
  const p=newPortrait()
  assert.equal(adjustPortrait(p,wheelDelta(100,0),.3),false)
  for(let i=0;i<7;i++)adjustPortrait(p,wheelDelta(-100,0),.3)
  assert.equal(p.level,1)
  assert.ok(Math.abs(p.azimuth-.42)<1e-6)
  turnPortrait(p,.31,10)
  assert.equal(p.pitch,.37)
  turnPortrait(p,.31,-10)
  assert.equal(p.pitch,-.28)
  assert.equal(framePortrait(p,1),.168)
  assert.ok(framePortrait(p,1,.46)>.19)
  for(let i=0;i<5;i++)adjustPortrait(p,wheelDelta(100,0),.5)
  assert.equal(p.level,0)
  assert.equal(adjustPortrait(p,wheelDelta(-3,1),.5),true)
  assert.equal(p.azimuth,.62)
})
test('不同帧率下的特写镜头定时一致',()=>{
  const distances=[]
  for(const hz of [20,30,60,120,400]){
    const p=newPortrait()
    adjustPortrait(p,.8,.2)
    for(let i=0;i<hz/10;i++)framePortrait(p,1/hz)
    distances.push(p.zoom)
  }
  assert.ok(Math.max(...distances)-Math.min(...distances)<1e-8)
})
