import test from 'node:test'
import assert from 'node:assert/strict'
import {terraceSpawn,cafeAccess} from '../terrace.js'
import {createHands} from '../../sz3/hand/state.js'
import {publicPose} from '../../sz3/hand/publicPose.js'
import {gestureNames,rightNames,roofPose} from '../../sz3/social/pose.js'
import {propPose} from '../../sz3/social/visual/props.js'
import {vacantSeat} from './places.js'
import {createMeeting} from './meeting.js'
import {roofDrinks,withReunionGesture} from './gestures.js'

const free=Object.freeze({paid:false})
const tea={id:'coldbrew',name:'荔枝冷萃茶',price:19}
function setup(pass=free){
  const hands=createHands(), walk=terraceSpawn(), pending=new Map(), events=[]
  const meeting=createMeeting(id=>events.push(id),{
    setTimeout(fn,ms){pending.set(ms,fn);return ms},
    clearTimeout(id){pending.delete(id)},
  })
  const input={controls:{current:{walk}},peers:[{id:2,name:'小雨',state:{scene:'roof',x:13,z:3.033}}],
    member:1,pass,cups:roofDrinks(hands)}
  const visit=(action,now=5)=>meeting.sample(input,typeof action==='string'?{action}:action,now)
  const frame=()=>withReunionGesture(roofPose(walk,{},publicPose(hands.pose,null)),events.at(-1),pass)
  return {hands,walk,events,visit,frame,input,pending}
}

test('收起的茶、柠檬茶和手冲咖啡先由本人取出，举杯只公开粗粒度杯型',()=>{
  for(const [good,variant] of [[tea,'tea'],[{id:'lemon',name:'柠檬茶'},'lemon'],[{id:'coffee',name:'手冲咖啡'},'coffee']]){
    const {hands,walk,events,visit,frame,input,pending}=setup()
    hands.receive(good,{title:'测试订单'},0)
    hands.stow()
    const receipt=hands.receipt, drink=hands.drink
    const prompt=visit()
    assert.equal(prompt.toastLabel,'拿出举杯')
    assert.equal(visit(null,3000).toastLabel,'拿出举杯')
    assert.equal(hands.display,false)
    assert.equal(rightNames[frame().right],null)
    assert.deepEqual(events,[])
    const after=visit(prompt.toastAction,3100)
    assert.match(after.hint,/举杯/)
    assert.equal(after.toastLabel,'举杯')
    assert.equal(hands.display,true)
    assert.equal(hands.receipt,receipt)
    assert.equal(hands.drink,drink)
    assert.equal(input.pass,free)
    assert.ok(cafeAccess(13,3,input.pass))
    assert.equal(vacantSeat(walk,input.peers,input.pass).cafe,false)
    const visual=frame()
    assert.equal(rightNames[visual.right],variant)
    assert.equal(gestureNames[visual.gesture],'sip')
    assert.ok(!JSON.stringify(visual).includes(good.name))
    assert.deepEqual(events,['sip'])
    pending.get(1740)()
    assert.equal(events.at(-1),null)
  }
})

test('有咖啡资格也优先用自己的茶；坐下举杯保持坐姿和左手袋内物品',()=>{
  const {hands,visit,input,walk,frame}=setup(Object.freeze({paid:true}))
  hands.receive(tea,{},0)
  hands.receive({id:'paper',name:'纸袋'}, {},0)
  const packed=hands.bags
  hands.stow()
  Object.assign(walk,vacantSeat(walk,input.peers,free).point)
  visit(visit())
  assert.ok(walk.seat)
  const seat=structuredClone(walk)
  const prompt=visit()
  assert.equal(prompt.toastAction,'take')
  visit('take')
  const s=frame(), model=propPose(s,'sit',50)
  assert.equal(model.hands.action,'sip')
  assert.equal(model.hands.variant,'tea')
  assert.equal(model.gesture,'sit')
  assert.equal(hands.bags,packed)
  assert.deepEqual(walk,seat)
})

test('手机、隐藏、无饮品或过期按键均不得挤占右手或获得免费杯子',()=>{
  const {hands,events,visit}=setup()
  assert.equal(visit().toastAction,'toast')
  visit('take')
  assert.equal(hands.display,false)
  hands.receive(tea,{},0)
  hands.stow()
  const prompt=visit()
  assert.equal(prompt.toastAction,'take')
  hands.use('phone')
  visit(prompt.toastAction)
  assert.equal(hands.pose.item,'phone')
  hands.closePhone()
  hands.hide(true)
  visit('take')
  assert.equal(hands.display,false)
  hands.hide(false)
  visit('toast')
  assert.equal(hands.display,false)
  assert.deepEqual(events,[])
  hands.take()
  visit('toast')
  assert.deepEqual(events,['sip'])
})
