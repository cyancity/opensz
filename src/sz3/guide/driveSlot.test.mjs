import test from 'node:test'
import assert from 'node:assert/strict'
import {driveSlot} from './paint.js'

const safe={top:0,left:16,right:16}
const rect=(left,right,top=10,bottom=52)=>({left,right,top,bottom})

test('横屏新手提示停在天空区域，避开小地图和全屏按钮',()=>{
  for(const width of [568,640,740,844,932]){
    const right=width-156
    const hud=[rect(right,width-18,12,88),rect(18,143),rect(150,173),
      rect(20,200,106,166),rect(180,520,147,201)]
    const slot=driveSlot(width,390,safe,hud)
    assert.ok(slot)
    assert.ok(slot.top+53<390*.22)
    assert.ok(slot.left-slot.span/2>=181)
    assert.ok(slot.left+slot.span/2<=right-8)
    assert.ok(slot.span>=185)
  }
})
test('有同行通话条时仍保留横屏有效宽度，空间不足使用原测量路线',()=>{
  const hud=[rect(17,173),rect(205,306),rect(656,822)]
  assert.equal(driveSlot(375,812,safe,hud),null)
  assert.equal(driveSlot(1366,768,safe,hud),null)
  assert.equal(driveSlot(536,300,safe,[...hud,rect(392,490)]),null)
  assert.deepEqual(driveSlot(844,390,safe,hud),{top:10,left:481,span:334})
})
