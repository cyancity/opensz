import test from 'node:test'
import assert from 'node:assert/strict'
import {setup,pose} from './circleFixture.mjs'
import {cardFor} from './choice/cards.js'

test('街头合影要求双方都在同一层街面步行，骑行、驾驶、隐藏或走远随时收回',async t=>{
  const {c,direct,tick}=setup(t)
  const pc=await direct()
  const set=(a,b)=>{
    tick(100)
    c.publish(pose(a))
    pc.data('state',pose(b))
  }
  const can=c.portrait.nearby
  assert.equal(can(),false)
  set({},{x:25.2})
  assert.ok(can())
  for(const edit of [{car:2,pose:7},{gesture:30},{gesture:31},{pose:8},{x:28},{y:.6},{scene:'roof',x:10}]){
    set(edit,{})
    assert.equal(can(),false)
    set({},edit)
    assert.equal(can(),false)
    assert.equal(c.portrait.ask(),false)
  }
  set({},{})
  assert.ok(c.portrait.ask())
  const [,id,born]=pc.sent.at(-1).value
  pc.data('portrait',[2,id,born,born+23000])
  const request=c.read().portrait
  assert.ok(c.portrait.allowed(request))
  set({},{gesture:30})
  assert.equal(c.portrait.expose(request),false)
  assert.equal(c.read().portrait,null)
  set({},{})
  pc.data('portrait',[1,441,Date.now(),0])
  assert.equal(c.read().portrait.mode,'incoming')
  c.setHidden(2,true)
  assert.equal(c.read().portrait,null)
  assert.equal(can(),false)
})

function reveal(c,pc,mine=2,theirs=4){
  assert.ok(c.choice.start())
  const [,ticket,born]=pc.sent.at(-1).value
  const receive=(op,id=0)=>pc.data('choice',[op,ticket,born,id])
  receive(2)
  assert.ok(c.choice.pick(mine))
  assert.equal(c.choice.keep(c.read().choice),false)
  receive(3)
  receive(4,theirs)
  receive(5)
  assert.equal(c.read().choice.mode,'reveal')
  return c.read().choice
}

test('暂留两站只保留公共编号，回合到期可再标记，不重放原投票或上传',t=>{
  const {c,host,tick,outgoing}=setup(t)
  const s=host(),pc=outgoing(s)
  const round=reveal(c,pc)
  assert.equal(c.read().stops,null)
  const wire=[pc.sent.length,s.sent.length]
  assert.equal(c.choice.keep({...round}),false)
  assert.ok(c.choice.keep(round))
  const pair=c.read().stops
  assert.deepEqual(pair,[2,4])
  assert.ok(Object.isFrozen(pair))
  tick(24000)
  assert.equal(c.read().choice,null)
  assert.ok(c.choice.isCurrent(pair))
  assert.equal(c.choice.keep(round),false)
  assert.deepEqual([pc.sent.length,s.sent.length],wire)
  assert.ok(c.choice.keep(reveal(c,pc,1,3)))
  assert.equal(c.choice.isCurrent(pair),false)
  const next=c.read().stops
  assert.deepEqual(next,[1,3])
  c.choice.clearStops()
  assert.equal(c.choice.isCurrent(next),false)
  assert.equal(c.read().stops,null)
  assert.equal(c.read().chat,'live')
})

test('两站清单不会进入下一次私聊，隐藏、后台、挂断或离开即清空',async t=>{
  const {c,direct,host,outgoing}=setup(t)
  const start=async local=>local?direct():outgoing(host())
  for(const local of [true,false])for(const stop of ['mutePeer','away','end','leave']){
    const pc=await start(local)
    assert.equal(c.choice.keep(reveal(c,pc,3,3)),false)
    c.choice.stop()
    assert.ok(c.choice.keep(reveal(c,pc)))
    const pair=c.read().stops
    if(stop==='mutePeer')c.setHidden(2,true)
    if(stop==='away')c.away()
    if(stop==='end')pc.close()
    if(stop==='leave')c.leave()
    assert.equal(c.choice.isCurrent(pair),false)
    assert.equal(c.read().stops,null)
    c.leave()
    c.foreground()
  }
})
test('两站碰面仅观察当前私聊双方，切后台、隐藏和重选时清票，不发额外数据',async t=>{
  const {c,direct,tick}=setup(t)
  const pc=await direct()
  const spot=(id,gesture=0)=>{
    const [x,z]=cardFor(id).pos
    return pose({x,z,pose:0,gesture})
  }
  const meet=id=>{
    c.publish(spot(id),true)
    pc.data('state',spot(id))
    const before=pc.sent.length
    tick(400)
    tick(1200)
    assert.equal(pc.sent.length,before)
  }
  meet(2)
  assert.equal(c.read().outing,null)
  assert.ok(c.choice.keep(reveal(c,pc)))
  c.choice.stop()
  meet(4)
  assert.equal(c.read().outing.count,1)
  meet(2)
  assert.equal(c.read().outing.count,2)
  assert.match(c.read().note,/票根/)
  c.choice.clearStops()
  assert.equal(c.read().outing,null)
  for (const reason of ['away','hide','leave']) {
    assert.ok(c.choice.keep(reveal(c,pc)))
    c.choice.stop()
    meet(4)
    assert.equal(c.read().outing.count,1)
    if(reason==='away'){c.away();c.foreground()}
    if(reason==='hide'){
      c.setHidden(2,true)
      c.setHidden(2,false)
      assert.equal(c.read().outing,null)
      assert.equal(c.choice.start(),false)
      assert.ok(c.resumeTalk())
      pc.data('syncTalk',-pc.sent.at(-1).value)
      assert.equal(c.read().outing,null)
    }
    if(reason==='leave')c.leave()
    tick(1300)
    assert.equal(c.read().outing,null)
  }
})
