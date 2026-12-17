import test from 'node:test'
import assert from 'node:assert/strict'
import {createPlayhead} from './playhead.js'

test('弱网同听在取得媒体信息前不碰旧曲，缓冲结束按本机耗时补到拍点',()=>{
  let time=100
  const p=createPlayhead(()=>time)
  const element={readyState:0,currentTime:0,duration:NaN}
  assert.ok(p.cue(element,2100,true))
  assert.equal(element.currentTime,0)
  time+=700
  element.duration=132
  element.readyState=1
  assert.ok(p.apply(element,false))
  assert.equal(element.currentTime,2.8)
  time+=4200
  element.readyState=4
  assert.ok(p.apply(element,true))
  assert.equal(element.currentTime,7)
  time+=800
  assert.ok(p.apply(element,true))
  assert.equal(element.currentTime,7)
})
test('还原自己的旧歌不计等待耗时，暂停或换歌后迟到的事件无权定位',()=>{
  let time=800
  const p=createPlayhead(()=>time)
  const e={readyState:0,currentTime:0,duration:NaN}
  p.cue(e,1000)
  time+=3500
  assert.ok(p.apply(e,true))
  assert.equal(e.currentTime,1)
  p.cue(e,2000,true)
  p.clear()
  time+=3500
  assert.ok(p.apply(e,true))
  assert.equal(e.currentTime,1)
})
test('时钟只认有限整毫秒。已到末尾、设备拒播或大于上限不循环跳转',()=>{
  let t=0
  const e={readyState:0,currentTime:0,duration:NaN}
  const p=createPlayhead(()=>t)
  for(const bad of [-1,1.89,NaN,Infinity,'4',600001])assert.equal(p.cue(e,bad),false)
  p.cue(e,3000,true)
  e.duration=5
  t=2100
  assert.equal(p.apply(e,true),false)
  assert.equal(e.currentTime,0)
  e.readyState=4
  assert.equal(p.cue(e,4500),false)
  assert.equal(p.cue(Object.freeze(e),500),false)
  assert.ok(p.cue(e,100))
})
