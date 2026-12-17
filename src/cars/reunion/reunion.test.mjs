import test from 'node:test'
import assert from 'node:assert/strict'
import {cafeTables,gardens,guide,terraceAction,terraceSpawn} from '../terrace.js'
import {gestureNames,poseNames,roofPose} from '../../sz3/social/pose.js'
import {propPose} from '../../sz3/social/visual/props.js'
import {bearing,beside,distance,roofFriends,sitDown,standUp,vacantSeat,walkable} from './places.js'
import {gestureTimer,withReunionGesture} from './gestures.js'
import {createMeeting} from './meeting.js'

const free = {paid:false}, paid = {paid:true}
const peer = (id,p) => ({id,name:'小雨',state:{scene:'roof',y:0,yaw:0,pose:0,x:p.x,z:p.z}})
const start = () => Object.assign(terraceSpawn(),{x:0,z:0,yaw:0})

test('只看同层公开同伴，过滤重复、离场和无效坐标',()=>{
  const a = peer(0,start())
  assert.deepEqual(roofFriends([null,a,a,peer(1,{x:NaN,z:0}),peer(2,{x:1,z:18}),
    {id:3,state:{...a.state,scene:'street'}}]),[a])
  assert.deepEqual(roofFriends(null),[])
})

test('可走范围包含栏杆、花坛、导览牌、桌椅和咖啡门槛',()=>{
  assert.equal(walkable(start()),true)
  for (const point of [guide,{x:-21.46,z:0},{x:0,z:15.49},{x:13,z:4},
    ...gardens.map(([x,z])=>({x,z}))]) assert.equal(walkable(point,paid),false)
  assert.equal(walkable({x:15,z:5},free),false)
  assert.equal(walkable({x:15,z:5},paid),true)
})

test('八人靠近栏杆仍有净空，指引不改变任何人的位置和按键',()=>{
  const walk = start()
  walk.keys.add('KeyW')
  const friends = Array.from({length:7},(_,i)=>peer(i,{x:-21.4+i*.85,z:-15.45}))
  const before = structuredClone({walk,friends})
  const point = beside(walk,friends[0],friends,free)
  assert.ok(walkable(point,free))
  assert.ok(distance(point,friends[0].state)<=2.01)
  assert.ok(friends.every(p=>distance(point,p.state)>=.8))
  assert.deepEqual({walk,friends},before)
  const coffee = peer(7,{x:13,z:3})
  assert.equal(beside(walk,coffee,[coffee],free),null)
  assert.ok(walkable(beside(walk,coffee,[coffee],paid),paid))
})

test('朝向按天台相机计算，转身时同步更新',()=>{
  const walk = start()
  assert.equal(bearing(walk,{x:0,z:-1}),'↑ 1.0 米')
  assert.equal(bearing(walk,{x:1,z:0}),'→ 1.0 米')
  walk.yaw = 2.5*Math.PI
  assert.equal(bearing(walk,{x:1,z:0}),'↑ 1.0 米')
})

test('所有真实座位均有可走落脚点，免费区不会推荐或坐入咖啡座',()=>{
  for (const pass of [free,paid]) {
    const occupied = []
    const walk = start()
    for (let i=0;i<30;i++) {
      const next = vacantSeat(walk,occupied,pass)
      if (!next) break
      assert.ok(walkable(next.point,pass))
      assert.deepEqual(terraceAction(next.point,pass).seat,next.seat)
      if (!pass.paid) assert.equal(next.cafe,false)
      occupied.push(peer(i,next.seat))
    }
    assert.equal(occupied.length,2*(gardens.length+(pass.paid ? cafeTables.length : 0)))
    assert.equal(vacantSeat(walk,occupied,pass),null)
  }
  const walk = Object.assign(start(),{x:13,z:2.1})
  const chair = vacantSeat(walk,[],paid)
  assert.ok(chair.cafe && chair.ready)
  assert.equal(sitDown(walk,[],free,chair.seat),false)
  assert.equal(sitDown(walk,[],paid,chair.seat),true)
  assert.equal(standUp(walk,[],free),false)
  assert.equal(standUp(walk,[],paid),true)
})

test('只在交互距离内坐下，点击时避开刚被占用的位置，起身绕开同伴',()=>{
  const walk = start(), chair = vacantSeat(walk,[],free)
  assert.equal(sitDown(walk,[],free,chair.seat),false)
  Object.assign(walk,chair.point)
  const other = peer(1,chair.seat)
  assert.equal(sitDown(walk,[other],free,chair.seat),false)
  assert.notDeepEqual(vacantSeat(walk,[other],free,chair.seat).seat,chair.seat)
  walk.keys.add('KeyW')
  const {x,z,yaw,pitch} = walk
  assert.ok(sitDown(walk,[],free,chair.seat))
  assert.deepEqual(walk.seat,{x,z,yaw,pitch})
  assert.equal(walk.keys.size,0)
  assert.equal(distance(walk,chair.seat),0)
  const crowd = [-1,0,1].map(dx=>peer(dx,{x:x+dx,z}))
  assert.equal(standUp(walk,crowd,free),false)
  assert.ok(walk.seat)
  assert.ok(standUp(walk,[crowd[1]],free))
  assert.ok(distance(walk,chair.point)>=.8)
  assert.ok(walkable(walk,free))
  assert.equal(walk.seat,null)
})

test('公开帧能渲染挥手、坐下、坐着举杯和起身伸展，不发放免费咖啡',()=>{
  const walk = start()
  function show(id,pass,hand) {
    const base = Object.freeze(roofPose(walk,{},hand))
    const frame = withReunionGesture(base,id,pass)
    assert.deepEqual(Object.keys(frame),Object.keys(base))
    assert.equal(gestureNames[frame.gesture],id)
    return propPose(frame,poseNames[frame.pose],100)
  }
  const frame = roofPose(walk,{})
  assert.equal(withReunionGesture(frame,'sip',free),frame)
  assert.equal(show('wave',free).gesture,'wave')
  assert.equal(show('sip',free,{right:'tea'}).hands.variant,'tea')
  const chair = vacantSeat(walk,[],free)
  Object.assign(walk,chair.point)
  assert.ok(sitDown(walk,[],free,chair.seat))
  assert.equal(show('sit',free).gesture,'sit')
  const toast = show('sip',paid)
  assert.equal(toast.hands.action,'sip')
  assert.equal(toast.hands.variant,'coffee')
  assert.equal(toast.gesture,'sit')
  assert.ok(standUp(walk,[],free))
  assert.equal(show('stretch',free).gesture,'stretch')
})

test('切换动作撤销旧计时，过期和离场只清空一次',()=>{
  const events = [], pending = new Map()
  const timer = gestureTimer(id=>events.push(id),{
    setTimeout(fn,ms){pending.set(ms,fn);return ms},
    clearTimeout(key){pending.delete(key)},
  })
  assert.ok(timer.play('wave'))
  assert.equal(timer.play('wave'),false)
  timer.play('sip')
  assert.equal(pending.size,1)
  pending.get(1740)()
  timer.play('sit')
  timer.clear()
  timer.clear()
  assert.deepEqual(events,['wave','sip',null,'sit',null])
  assert.equal(pending.size,0)
})

test('小聚只在天台有同伴时出现，先找最近的朋友，可换人和单独找座',()=>{
  const walk = start()
  const input = {controls:{current:{walk}},peers:[],pass:free}
  const meeting = createMeeting(assert.fail)
  assert.equal(meeting.sample(input),null)
  const outside = peer(0,start())
  outside.state.scene = 'street'
  input.peers.push(outside)
  assert.equal(meeting.sample(input),null)
  const near = {...peer(2,{x:4,z:0}),name:'阿海'}
  input.peers.push(peer(1,{x:13,z:3}),near)
  assert.equal(meeting.sample(input).count,3)
  assert.match(meeting.sample(input,{action:'friend'}).hint,/→ .*阿海.*空位/)
  assert.match(meeting.sample(input,{action:'friend'}).hint,/小雨.*点单/)
  assert.match(meeting.sample(input,{action:'seat'}).hint,/花坛长椅/)
  assert.deepEqual(walk,start())
  input.peers.length = 0
  assert.equal(meeting.sample(input),null)
})

test('座位被抢先占用时旧按钮失效，离场和天台复位都收回短动作',()=>{
  const events = []
  const meeting = createMeeting(id=>events.push(id))
  const walk = start()
  const input = {controls:{current:{walk}},peers:[peer(1,{x:4,z:1})],pass:free}
  const run = cmd=>meeting.sample(input,cmd)
  assert.match(run({action:'toast'}).hint,/点杯咖啡/)
  assert.deepEqual(events,[])
  const chair = vacantSeat(walk,input.peers,free)
  Object.assign(walk,chair.point)
  const view = run()
  assert.equal(view.action,'sit')
  input.peers.push(peer(2,view.seat))
  assert.match(run(view).hint,/坐不了/)
  assert.equal(walk.seat,null)
  input.peers.pop()
  run({action:'seat'})
  assert.equal(run(run()).action,'stand')
  run({action:'wave'})
  input.pass = paid
  run({action:'toast'})
  run({action:'stand'})
  assert.deepEqual(events,['sit','sip','stretch'])
  input.controls.current.walk = start()
  run()
  run({action:'wave'})
  input.peers = []
  assert.equal(run(),null)
  assert.deepEqual(events,['sit','sip','stretch',null,'wave',null])
})
