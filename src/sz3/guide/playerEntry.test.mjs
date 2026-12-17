import test from 'node:test'
import assert from 'node:assert/strict'
import {PerspectiveCamera} from 'three'
import {createLessons,DURATION,observeActions,offerPhonePath} from './lessons.js'
import {scopedKey} from '../life/profiles.js'
import {view} from './camera.js'
import {sz} from '../store.js'
import {connectPeers} from '../stories/bridge.js'
import {bindPedestrians} from '../avatar/crowdMotion.js'
import {nearbyActions,playerInView} from '../touch/nearby.js'

function encounter(t){
  const before=view.camera,[x,z]=sz.pos
  const camera=new PerspectiveCamera(75,375/812,.01,500)
  camera.position.set(x,.38,z)
  camera.updateMatrixWorld()
  view.camera=camera
  t.after(()=>{view.camera=before})
  const friend={state:{scene:'street',x,z:z-.3,y:.075,height:170,car:0}}
  t.after(connectPeers(()=>[friend]))
  return friend
}

test('只有看得见的街头玩家触发提示，玩家不会代替街坊成为对话对象',t=>{
  const friend=encounter(t)
  const [x,z]=sz.pos,state={pos:sz.pos}
  const walker={placed:true,x:x+.6,z}
  t.after(bindPedestrians({active:1,walkers:[walker]}))
  const both=nearbyActions(state,false)
  assert.equal(both.person,true)
  assert.equal(both.talkPlace,'街坊对话')
  assert.equal(nearbyActions(state,false,both),both)
  friend.hidden=true
  const alone=nearbyActions(state,false,both)
  assert.equal(alone.person,true)
  assert.equal(alone.talkPlace,undefined)
  friend.hidden=false
  walker.down=true
  const playerOnly=nearbyActions(state,false,alone)
  assert.equal(playerOnly.person,false)
  assert.equal(playerOnly.talkPlace,undefined)
  assert.equal(playerInView(sz.pos),true)
  for(const patch of [{scene:'roof'},{scene:'away'},{z:z+.3},{z:z-1.61},{car:1},{x:x+1}]){
    const original=friend.state
    friend.state={...original,...patch}
    assert.equal(playerInView(sz.pos),false)
    friend.state=original
  }
  friend.online=false
  assert.equal(playerInView(sz.pos),false)
})

test('新手先学地点与街坊，再用游戏手机约玩家，打开同行才算学会',()=>{
  const tips=createLessons(null,'slot',true)
  tips.learn('move')
  tips.learn('look')
  const touch=tips.tick(0,{})
  assert.match(touch.text,/「交互」.*街坊.*「对话」.*菜单→手机.*玩家/)
  assert.ok(touch.text.length*13+26<=351)
  assert.match(tips.tick(100,{touch:false}).text,/E 交互\/交谈.*Shift\+K.*玩家/)
  observeActions(tips.learn,{panel:null},{panel:'phone'})
  assert.ok(!tips.has('together'))
  observeActions(tips.learn,{panel:'phone'},{panel:'together'})
  assert.ok(tips.has('together')&&!tips.has('greet'))
  assert.doesNotMatch(tips.tick(200,{touch:true}).text,/玩家|游戏手机/)
})

test('已打开同行的存档和无法写入存档的当前会话均不再提示菜单路径',t=>{
  const before=globalThis.window
  t.after(()=>{if(before===undefined)delete globalThis.window;else globalThis.window=before})
  const key=scopedKey('opensz-guide-v1')
  globalThis.window={localStorage:{getItem:k=>k===key?'["together"]':null}}
  assert.equal(offerPhonePath(),false)
  globalThis.window={get localStorage(){throw Error('unavailable')}}
  assert.equal(offerPhonePath(),true)
  const tips=createLessons(null,key,true)
  observeActions(tips.learn,{panel:null},{panel:'together'})
  assert.equal(offerPhonePath(),false)
  assert.ok(createLessons(null,key,true).has('together'))
})

test('邀请与街头打招呼分开记忆，跟随设备、档位与面板状态',t=>{
  encounter(t)
  const db=new Map(),storage={getItem:k=>db.get(k),setItem:(k,v)=>db.set(k,v)}
  const tips=createLessons(storage,'a',true)
  tips.learn('together')
  assert.equal(tips.tick(0,{onboarding:false}),null)
  assert.equal(tips.tick(1,{hidden:true}),null)
  assert.equal(tips.tick(2,{toast:true}),null)
  const prompt=tips.tick(3,{})
  assert.match(prompt.text,/同行.*双人图标.*玩家.*对话.*街坊/)
  assert.ok(prompt.text.length*13+26<=351)
  assert.match(tips.tick(4,{touch:false}).text,/Enter.*同行.*E.*街坊/)
  observeActions(tips.learn,{panel:null},{panel:'together'})
  assert.equal(tips.tick(5,{hidden:true}),null)
  assert.equal(createLessons(storage,'a',true).tick(0,{}).id,'move')
  const other=createLessons(storage,'b',true)
  assert.equal(other.tick(0,{}).id,'greet')
  assert.equal(other.tick(DURATION,{}),null)
  assert.equal(other.tick(DURATION+1200,{}).id,'move')
})

test('成员消失后撤下提示，不盖过试驾车或单车提示',t=>{
  const friend=encounter(t)
  const tips=createLessons(null,'a',true)
  assert.equal(tips.tick(0,{}).id,'greet')
  friend.hidden=true
  assert.equal(tips.tick(200,{}),null)
  friend.hidden=false
  assert.equal(tips.tick(550,{}).id,'move')
  const other=createLessons(null,'b',true)
  assert.equal(other.tick(0,{byBike:true}).id,'bike')
  other.arrive('车到了')
  assert.equal(other.tick(50,{called:true}).id,'arrival')
})
