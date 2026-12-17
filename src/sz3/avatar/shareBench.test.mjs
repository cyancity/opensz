import test from 'node:test'
import assert from 'node:assert/strict'
import {benches,seatNear} from './seats.js'
import {separation} from './benchSpace.js'
import {createSeatArrival} from './seatArrival.js'
import {streetPose} from '../social/pose.js'
import {propPose} from '../social/visual/props.js'

const peer=(seat,id=2)=>({id,state:{scene:'street',pose:6,x:seat.x,z:seat.z,y:seat.floor}})
const door=b=>[b.x+.135*Math.sin(b.yaw),b.z+.135*Math.cos(b.yaw)]
const gap=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z)

test('每处双向长椅至少容纳三个相邻座位，满员不穿人，离座可重新选中',()=>{
  for(const b of benches){
    const from=door(b),occupants=[],places=[]
    for(let i=0;i<3;i++){
      const seat=seatNear(...from,null,occupants)
      assert.equal(seat.name,b.name)
      for(const other of places)assert.ok(gap(seat,other)>=separation-1e-5)
      occupants.push(peer(seat,i+1))
      places.push(seat)
    }
    assert.equal(seatNear(...from,null,occupants),null)
    occupants.shift()
    assert.ok(gap(seatNear(...from,null,occupants),places[0])<1e-6)
    assert.equal(seatNear(...from,()=>true,occupants),null)
  }
})

test('站立、离线、别的楼层和不可见的街坊不占用真实座面',()=>{
  const b=benches[1],from=door(b),home=seatNear(...from)
  const p=peer(home)
  const other=state=>({id:3,state:{...p.state,...state}})
  const peers=[other({scene:'roof'}),other({pose:3}),other({y:5}),other({x:NaN}),{...p,online:false}]
  assert.deepEqual(seatNear(...from,null,peers),home)
  assert.equal(seatNear(b.x-.16*Math.sin(b.yaw),b.z-.16*Math.cos(b.yaw),null,[p]),null)
})

test('两人同时落座，房间编号较小的一方保留原位，另一方平滑移到空隙。迟到的位置不搬动玩家',()=>{
  const from=door(benches[4]),home=seatNear(...from)
  const one={seat:{...home},id:'sit',time:0},two={...one,seat:{...home}}
  const adjust1=createSeatArrival(),adjust2=createSeatArrival()
  let last=0
  for(let frame=0;frame<60;frame++){
    one.time=two.time=frame/60
    adjust1(one,from,1,[peer(two.seat,2)])
    adjust2(two,from,2,[peer(one.seat,1)])
    const distance=gap(one.seat,two.seat)
    assert.ok(distance>=last-1e-6&&distance-last<.02)
    last=distance
  }
  assert.deepEqual(home,one.seat)
  assert.ok(last>=separation-1e-6)
  const before={...two.seat}
  two.time=5
  adjust2(two,from,2,[peer(two.seat,1)])
  assert.deepEqual(two.seat,before)
  const late={...one,time:8}
  createSeatArrival()(late,from,2,[peer(home,1)])
  assert.deepEqual(late.seat,home)
})

test('重叠短于一个确认窗口可忽略。落座期间若真的无位，只在本机提示一次',()=>{
  const from=door(benches[0]),seat=seatNear(...from),arrive=createSeatArrival()
  const g={id:'sit',seat,time:.14},occupied=[peer(seat,1)]
  const blocked=()=>true
  assert.equal(arrive(g,from,2,occupied,blocked),undefined)
  g.time=.3
  arrive(g,from,2,[],blocked)
  g.time=.4
  assert.equal(arrive(g,from,2,occupied,blocked),undefined)
  g.time=.69
  assert.equal(arrive(g,from,2,occupied,blocked),'full')
  assert.equal(arrive(g,from,2,occupied,blocked),undefined)
})

test('坐在街头喝茶、摇杯、吃饭沿用下半身坐姿，旁观者看见手上动作',()=>{
  for(const [action,n] of [['sip',13],['shake',14],['eat',15]]){
    const packet=streetPose({pos:[0,0]},null,{gesture:'sit',action,right:action==='eat'?null:'lemon'})
    assert.equal(packet.pose,6)
    assert.equal(packet.gesture,n)
    const view=propPose(packet,'sit',1)
    assert.equal(view.gesture,'sit')
    assert.equal(view.hands.action,action)
  }
  assert.equal(streetPose({pos:[0,0]},null,{gesture:'sit'}).gesture,10)
})
