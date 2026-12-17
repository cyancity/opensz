import test from 'node:test'
import assert from 'node:assert/strict'
import {createOuting} from './outing.js'
import {cardFor} from './cards.js'
import {setup,pose,self,peer} from '../circleFixture.mjs'
import {roofPose} from '../pose.js'
import {terraceSpawn,terraceAction} from '../../../cars/terrace.js'
import {stepAside} from '../../../cars/reunion/wayfinding.js'
import {withReunionGesture} from '../../../cars/reunion/gestures.js'
import {setRoofView} from '../../../cars/memento/permit.js'

function route(ids=[1,3]){
  const observer=createOuting()
  observer.reset(ids)
  return observer
}
function gate(id=1){
  const [x,z]=cardFor(id).pos
  return pose({x,z,pose:0,gesture:0})
}
const deck=(x=0,fields={})=>roofPose({...terraceSpawn(),x,z:0,...fields},{})
const wave=p=>withReunionGesture(p,'wave',{})
const wait=(observer,a,b,start=0)=>{
  const first=observer.sample(a,b,start)
  const end=observer.sample(a,b,start+1200)
  return (end||first)?.view
}

test('真实公共天台入口同点不能碰面，显式错开一步后，停满 1.2 秒可只完成天台一站',()=>{
  const x=route(),a=terraceSpawn(),b=terraceSpawn()
  const me=roofPose(a,{})
  const same=wait(x,me,roofPose(b,{}))
  assert.equal(same.count,0)
  assert.equal(same.items[0].status,'overlap')
  assert.ok(stepAside(b,[{id:1,state:me}],{paid:false},2))
  const friend=roofPose(b,{})
  assert.ok(Math.abs(Math.hypot(a.x-b.x,a.z-b.z)-1.2)<1e-6)
  const start=x.sample(me,friend,2000)
  assert.equal(start.view.items[0].status,'both')
  assert.equal(x.sample(me,friend,3199),null)
  const met=x.sample(me,friend,3200)
  assert.equal(met.view.count,1)
  assert.equal(met.view.items[1].met,false)
  assert.match(met.line,/天台吹风/)
  assert.equal(x.sample(me,friend,4800),null)
  assert.equal(x.sample(me,wave(friend),5100).view.items[0].wave,2)
  assert.equal(x.sample(wave(me),friend,6300).view.items[0].greeted,true)
  // The same card cannot pay out twice across the two legitimate locations.
  x.sample(gate(),gate(),7200)
  assert.equal(x.sample(gate(),gate(),8400),null)
  assert.equal(wait(x,gate(3),gate(3),9400).count,2)
})

test('街头电梯口依旧有效，两人分处楼上和楼下不能相遇，先后抵达不可拼接停留与挥手',()=>{
  const me=deck(),peer=deck(1.1)
  assert.equal(wait(route(),gate(),gate()).count,1)
  const split=wait(route(),me,gate())
  assert.equal(split.count,0)
  assert.equal(split.items[0].status,'split')
  const x=route()
  x.sample(wave(gate()),gate(),0)
  assert.equal(x.sample(me,wave(peer),1400).view.count,0)
  const event=x.sample(me,peer,2600)
  assert.equal(event.view.count,1)
  assert.equal(event.view.items[0].greeted,false)
  const y=route()
  y.sample(me,peer,0)
  y.sample(gate(),gate(),900)
  assert.equal(y.sample(gate(),gate(),1200),null)
  assert.equal(y.sample(gate(),gate(),2100).view.count,1)
  assert.equal(wait(route([2,4]),me,peer).count,0)
})

test('取景隐藏、缺席、已离场、非公共区域、移动、驾驶、重叠、隔层和远距不得计入',t=>{
  const me=deck(),friend=deck(1.5)
  for(const peer of [
    null,{...friend,scene:'away'},{...friend,scene:'garage'},{...friend,scene:'private'},
    {...friend,scene:'roof2'},{...friend,car:1},{...friend,pose:7},{...friend,pose:1},
    {...friend,pose:2},{...friend,pose:3},{...friend,pose:8},{...friend,gesture:18},
    {...friend,gesture:30},{...friend,x:.799},{...friend,x:4.501},{...friend,y:.241},
    {...friend,y:NaN},{...friend,z:NaN},{...friend,x:Infinity},
  ]){
    assert.equal(wait(route(),me,peer).count,0)
    assert.equal(wait(route(),peer,me).count,0)
  }
  for(const distance of [.8,4.5])assert.equal(wait(route(),me,deck(distance)).count,1)
  assert.equal(wait(route(),deck(0,{y:.16}),deck(1,{y:-.15})).count,0)
  assert.equal(wait(route(),deck(21),deck(21.9)).count,0)
  assert.equal(wait(route(),deck(1,{z:15.6}),deck(2,{z:15})).count,0)
  const x=route()
  t.after(()=>setRoofView(false))
  x.sample(me,friend,0)
  setRoofView(true)
  assert.equal(x.sample(me,friend,1100).view.count,0)
  setRoofView(false)
  assert.equal(x.sample(me,friend,1400).view.count,0)
  assert.equal(x.sample(me,friend,2600).view.count,1)
})

test('公共长椅相邻两席可以碰面，街头的其他地点不被点亮',()=>{
  const seats=[-3.618,-5.382].map(x=>{
    const entrance={x,z:.72}
    const seat=terraceAction(entrance,{paid:false}).seat
    assert.ok(seat)
    const frame=roofPose({...seat,seat:entrance},{})
    assert.equal(frame.pose,6)
    return frame
  })
  const items=wait(route([4,1]),...seats).items
  assert.deepEqual(items.map(s=>s.met),[false,true])
})

function keep(c,pc){
  assert.ok(c.choice.start())
  const [,ticket,born]=pc.sent.at(-1).value
  const reply=(op,card=0)=>pc.data('choice',[op,ticket,born,card])
  reply(2)
  assert.ok(c.choice.pick(1))
  reply(3)
  reply(4,3)
  reply(5)
  assert.ok(c.choice.keep(c.read().choice))
  c.choice.stop()
}

for(const reason of ['away','hide','close','leave']){
  test('仅当前私聊的有效同行可在公共天台相遇，不新增网络消息，当次记录清除 '+reason,async t=>{
    const {c,direct,tick}=setup(t)
    const pc=await direct()
    keep(c,pc)
    c.publish(deck(),true)
    pc.data('state',deck(1.2))
    const messages=pc.sent.length
    tick(400)
    tick(1200)
    assert.equal(c.read().outing.count,1)
    assert.equal(pc.sent.length,messages)
    if(reason==='away'){c.away();c.foreground()}
    if(reason==='hide')c.setHidden(2,true)
    if(reason==='close')pc.close()
    if(reason==='leave')c.leave()
    tick(2000)
    assert.equal(c.read().outing,null)
    assert.equal(c.read().stops,null)
    c.leave()
  })
}

test('好友房只识别当前私聊对象，另一人先上楼或离场后继续来包都不能完成',t=>{
  const {c,host,outgoing,tick}=setup(t)
  const room=host(),pc=outgoing(room)
  const third={...peer,id:3,name:5}
  room.emit({op:'roster',host:1,people:[self,peer,third]})
  keep(c,pc)
  const send=(id,state)=>room.emit({op:'state',id,state})
  c.publish(deck(),true)
  send(3,deck(1.1))
  send(2,{...deck(1.1),scene:'away'})
  tick(400)
  tick(1500)
  assert.equal(c.read().outing.count,0)
  send(2,deck(1.1))
  tick(400)
  tick(700)
  send(2,{...deck(1.1),scene:'away'})
  tick(800)
  assert.equal(c.read().outing.count,0)
  send(2,deck(1.1))
  tick(400)
  tick(1200)
  assert.equal(c.read().outing.count,1)
  room.emit({op:'roster',host:1,people:[self,third]})
  send(2,deck(1.1))
  tick(1800)
  assert.equal(c.read().outing,null)
  assert.equal(c.read().stops,null)
})
