import test from 'node:test'
import assert from 'node:assert/strict'
import {createLessons} from './lessons.js'

function ready() {
  const lessons=createLessons(null,'guide-slowdown',true)
  for(const id of ['rules','gas','brake'])lessons.learn(id)
  return (ms,speed,broken=false)=>lessons.tick(ms,{driving:true,touch:true,speed,broken})?.id
}

test('出口提示留到减速再展示，未读完前加速不会消耗提示',()=>{
  const hint=ready()
  assert.equal(hint(0,58),undefined)
  assert.equal(hint(8000,40),undefined)
  assert.equal(hint(10000,6),'exit')
  assert.equal(hint(10200,7.5),'exit')
  assert.equal(hint(10600,11),undefined)
  assert.equal(hint(11700,9),undefined)
  assert.equal(hint(12300,2),'exit')
  assert.equal(hint(21300,2),undefined)
  assert.equal(hint(32100,0),undefined)
})

test('车辆故障和初次提醒优先，倒车时同样判断速度',()=>{
  const hint=ready()
  assert.equal(hint(0,-12),undefined)
  assert.equal(hint(30,23,true),'exit')
  const first=createLessons(null,'guide-new',false)
  assert.equal(first.tick(0,{driving:true,speed:38})?.id,'rules')
})
