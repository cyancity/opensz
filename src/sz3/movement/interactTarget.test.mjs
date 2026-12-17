import test from 'node:test'
import assert from 'node:assert/strict'
import {resolveInteract,pickNearest,placeTarget,talkTarget,canStartTalk,TALK_RANGE} from './interactTarget.js'
import {LOC_MAP} from '../locations.js'
import {bindPedestrians} from '../avatar/crowdMotion.js'
import {drive} from '../../drive/store.js'

const walk={mode:'walk',vehicle:null}
const person=(x,z)=>({x,z,y:0,id:'0',generation:1})

test('E 只给一个目标：只有街坊时开聊，地点和街坊比距离',()=>{
  const pos=[0,0]
  // 只有街坊：E 就是交谈。
  const only=resolveInteract({state:{...walk},pos,person:person(.4,0)})
  assert.equal(only.kind,'talk')
  assert.equal(only.person.x,.4)

  // 玩家站在店门口南侧 1 个单位处，店在自己身后 1 单位。
  const shop=LOC_MAP.shop_rail.pos
  const at=[shop[0],shop[1]+1]
  const state={...walk,near:'shop_rail'}
  // 街坊更近：E 给交谈。
  const closer=resolveInteract({state,pos:at,person:person(shop[0],shop[1]+1.1)})
  assert.equal(closer.kind,'talk')
  // 街坊更远：E 给地点。
  const farther=resolveInteract({state,pos:at,person:person(shop[0],shop[1]+3)})
  assert.equal(farther.kind,'place')
  assert.equal(farther.near,'shop_rail')
  // 一样近：地点有 HUD 提示，E 给地点。
  const tie=resolveInteract({state,pos:at,person:person(shop[0],shop[1]+2)})
  assert.equal(tie.kind,'place')
})

test('站在委托环节上时 E 先给任务，附近的人和店都不抢',()=>{
  const pos=[0,0]
  const step=resolveInteract({state:{...walk,near:'shop_rail'},pos,atStep:true,person:person(.1,0)})
  assert.equal(step.kind,'step')
})

test('附近没有地点时，活动打卡优先于交谈',()=>{
  const pos=[0,0]
  const stamp=resolveInteract({state:{...walk},pos,fieldCanInteract:true,person:person(.3,0)})
  assert.equal(stamp.kind,'stamp')
  // 有地点时地点压过打卡。
  const shop=LOC_MAP.shop_store.pos
  const place=resolveInteract({state:{...walk,near:'shop_store'},pos:shop,fieldCanInteract:true})
  assert.equal(place.kind,'place')
})

test('没有地点也没有人时，E 不触发任何事',()=>{
  assert.equal(resolveInteract({state:{...walk},pos:[0,0],person:null}),null)
  assert.equal(resolveInteract({state:{...walk},pos:[0,0],person:person(9,9)}),null)
})

test('街坊超出交谈半径就不算目标',()=>{
  const pos=[0,0]
  assert.equal(talkTarget(pos,person(TALK_RANGE+.1,0)),null)
  assert.equal(talkTarget(pos,person(TALK_RANGE-.01,0)).kind,'talk')
})

test('开车、骑行、打工或有面板时 E 不开聊',()=>{
  const pos=[0,0],near=person(.2,0)
  const mode=drive.mode,bicycle=drive.bicycle
  try{
    assert.equal(resolveInteract({state:{...walk},pos,person:near}).kind,'talk')
    drive.mode='drive'
    assert.equal(resolveInteract({state:{...walk},pos,person:near}),null)
    drive.mode='walk';drive.bicycle=true
    assert.equal(resolveInteract({state:{...walk},pos,person:near}),null)
    drive.bicycle=false
    assert.equal(resolveInteract({state:{...walk,job:{}},pos,person:near}),null)
    assert.equal(resolveInteract({state:{...walk,panel:'phone'},pos,person:near}),null)
    assert.equal(resolveInteract({state:{...walk,task:{until:1}},pos,person:near}),null)
    assert.equal(canStartTalk({...walk,panel:'phone'}),false)
  }finally{
    drive.mode=mode;drive.bicycle=bicycle
  }
})

test('不指定街坊时由人群模拟给出身边最近的一位',()=>{
  const pos=[3,4]
  const release=bindPedestrians({active:2,walkers:[{placed:true,x:pos[0]+.5,z:pos[1]},{placed:true,x:pos[0]+.2,z:pos[1]}]})
  try{
    const target=resolveInteract({state:{...walk},pos})
    assert.equal(target.kind,'talk')
    assert.equal(target.person.x,pos[0]+.2)
  }finally{
    release()
  }
})

test('同距离时按固定次序裁决，不看传入顺序',()=>{
  const place={kind:'place',distance:1}
  const talk={kind:'talk',distance:1}
  assert.equal(pickNearest([talk,place]).kind,'place')
  assert.equal(pickNearest([place,talk]).kind,'place')
  assert.equal(pickNearest([{kind:'talk',distance:2},place]).kind,'place')
  assert.equal(pickNearest([{kind:'talk',distance:.5},place]).kind,'talk')
})

test('没有地点时 E 不被空的 near 挡住',()=>{
  const pos=[0,0]
  const target=resolveInteract({state:{...walk,near:'不存在的地点'},pos,person:person(.3,0)})
  assert.equal(target.kind,'talk')
  assert.equal(placeTarget('不存在的地点',pos),null)
})
