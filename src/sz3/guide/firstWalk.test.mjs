import test from 'node:test'
import assert from 'node:assert/strict'
import {createLessons,observeActions,DURATION} from './lessons.js'
import {contractById,TASK_RANGE} from '../life/contracts.js'
import {transact} from '../life/economy.js'
import {base,NOW} from '../life/economy.fixtures.mjs'
import {SPAWN} from '../locations.js'

for (const touch of [true,false]) {
  const device=touch?'触屏':'键盘'
  test(device+'首单只在现场提示恢复核卡，接单状态相同',t=>{
    const before=globalThis.window
    t.after(()=>{if(before===undefined)delete globalThis.window;else globalThis.window=before})
    globalThis.window={location:{search:touch?'?touch=1':'?touch=0'}}
    const accept=pos=>transact(base({money:200}),{type:'accept',id:'welcome'},NOW,pos)
    const here=accept(SPAWN)
    assert.ok(here.ok)
    assert.match(here.message,touch?/已到现场，点「交互」继续核卡/:/已到现场，按 E 继续核卡/)
    assert.doesNotMatch(here.message,/前往/)
    const [x,z]=contractById('welcome').steps[0].pos
    assert.equal(accept([x+TASK_RANGE-.01,z]).message,here.message)
    const away=accept([x+TASK_RANGE+.01,z])
    assert.match(away.message,/已接单 · 前往福田站/)
    assert.deepEqual(away.patch,here.patch)
  })

  test(device+'前 90 秒空等或先进店均只提示一次好友入口，已进同行或关闭引导不提示',()=>{
    for (const route of ['idle','shop','together','off']) {
      const g=createLessons(null,'walk',touch)
      const seen=[]
      let prior=null
      for (let ms=0;ms<90000;ms+=40) {
        const inside=route!=='idle' && ms>=2000 && ms<8000
        if (inside && ms===2000) observeActions(g.learn,{panel:null},
          {near:'shop_store',panel:route==='together'?'together':'shop_store'})
        const tip=g.tick(ms,{hidden:inside,onboarding:route!=='off'})
        if (tip && tip!==prior) seen.push(tip)
        prior=tip
      }
      const paths=seen.filter(tip=>/手机|Shift\+K/.test(tip.text))
      const expected={idle:['interact'],shop:['invite'],together:[],off:[]}
      assert.deepEqual(paths.map(tip=>tip.id),expected[route])
      assert.equal(g.has('together'),route==='together')
      if (route==='off') assert.equal(seen.length,0)
      if (route==='shop') {
        assert.ok(!seen.some(tip=>tip.id==='interact'))
        assert.match(paths[0].text,touch?/右上四格 → 手机·约朋友/:/Shift\+K 邀请朋友/)
        assert.ok(paths[0].text.length*13+26<=320)
      }
    }
  })
}

test('交互中已给过入口就不再补发，重进街景不重教，另一个存档仍有提示',()=>{
  const data=new Map()
  const storage={getItem:k=>data.get(k),setItem:(k,v)=>data.set(k,v)}
  const street=key=>{
    const g=createLessons(storage,key,true)
    for (const id of ['move','look','tasks','map','call','lean','slide','slideJump']) g.learn(id)
    return g
  }
  const g=street('a')
  assert.match(g.tick(0,{}).text,/交互.*手机/)
  observeActions(g.learn,{panel:null},{panel:'shop_store',near:'shop_store'})
  assert.equal(g.tick(2000,{hidden:true}),null)
  assert.equal(g.tick(8000,{}),null)
  assert.equal(g.has('together'),false)
  assert.equal(street('a').tick(0,{}),null)
  const other=street('b')
  other.learn('interact')
  observeActions(other.learn,{panel:null},{panel:'phone'})
  assert.equal(other.tick(0,{onboarding:false}),null)
  assert.equal(other.tick(1,{}).id,'invite')
  assert.equal(other.tick(DURATION,{}).id,'invite')
  assert.equal(other.tick(DURATION+1,{}),null)
  assert.equal(street('b').tick(0,{}),null)
})

test('好友提示让位给面板、消息、单车和到车，打开同行即撤下',()=>{
  const prepare=()=>{
    const g=createLessons(null,'busy',true)
    for (const id of ['move','look','tasks','map','call','interact','lean','slide','slideJump']) g.learn(id)
    return g
  }
  const g=prepare()
  assert.equal(g.tick(0,{hidden:true}),null)
  assert.equal(g.tick(100,{toast:true}),null)
  assert.equal(g.tick(200,{riding:true}),null)
  assert.equal(g.tick(300,{byBike:true}).id,'bike')
  g.arrive('试驾车已到')
  assert.equal(g.tick(400,{called:true,toast:true}).id,'arrival')
  assert.equal(g.tick(400+DURATION,{called:true}),null)
  assert.equal(g.tick(1600+DURATION,{}).id,'invite')
  assert.match(g.tick(1700+DURATION,{touch:false}).text,/Shift\+K/)
  observeActions(g.learn,{panel:'phone'},{panel:'together'})
  assert.equal(g.tick(1800+DURATION,{}),null)
  assert.equal(g.tick(90000,{}),null)
  const other=prepare()
  assert.equal(other.tick(0,{}).id,'invite')
  assert.equal(other.tick(50,{byBike:true}).id,'bike')
  assert.equal(other.tick(100,{}),null)
  assert.equal(other.tick(8000,{}),null)
})
