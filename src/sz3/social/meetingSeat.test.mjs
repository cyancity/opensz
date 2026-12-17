import test from 'node:test'
import assert from 'node:assert/strict'
import {benches,endSeats,seatNear} from '../avatar/seats.js'
import {registerBox,routeClear,solidAt} from '../collision/world.js'
import {pedestrianGround} from '../avenue/walkSafety.js'
import {safeSpot} from '../collision/move.js'
import {SPAWN} from '../locations.js'
import {drive} from '../../drive/store.js'
import {bearing} from './bearing.js'
import {companionTarget,meetingPath} from './meetingPath.js'
import {pose,setup} from './circleFixture.mjs'
import {markCompanion} from './meetingPin.js'
import {navigate} from '../life/navigation.js'
import {getState,set,sz} from '../store.js'

const bench=benches.find(s=>s.name==='福田站')
const inFront=(s,d=.217)=>[s.x+d*Math.sin(s.yaw),s.z+d*Math.cos(s.yaw)]
const here=pose({x:SPAWN[0],z:SPAWN[1],y:bench.floor,pose:0,gesture:0})
const guest=s=>pose({x:s.x,z:s.z,y:s.floor,pose:6,yaw:s.yaw,gesture:0})
const seated=guest(bench)
function target(peer=seated,me=here,from=[me.x,me.z]){
  return companionTarget({
    relative:(id,v)=>bearing(me,peer,v),
    position:()=>[peer.x,peer.z],
  },2,from)
}
const same=(a,b)=>assert.ok(a&&Math.hypot(a[0]-b[0],a[1]-b[1])<1e-8)

test('站台两侧长椅与端座均标在本人座前步道，不把座面或上传朝向当落点',()=>{
  for(const plank of [...benches,...endSeats]){
    const seat=seatNear(...inFront(plank),solidAt)
    assert.equal(seat.kind,plank.kind)
    assert.equal(seat.name,plank.name)
    const peer=guest(seat)
    const hint=bearing(here,peer,{})
    assert.equal(hint.checkWalk,false)
    assert.equal(hint.checkSeat,true)
    assert.equal('point' in hint||'x' in hint||'z' in hint,false)
    assert.ok(!meetingPath(SPAWN,[seat.x,seat.z]).mark)
    const {point,note}=target({...peer,yaw:0})
    same(point,inFront(seat))
    assert.match(note,/座前/)
    assert.ok(pedestrianGround(...point))
    assert.ok(routeClear(...point,...point,.092))
    same(safeSpot(...point),point)
    const check=seatNear(...point,solidAt)
    same([check.x,check.z],[seat.x,seat.z])
  }
})

test('沿每个座面横向取九个坐姿，碰到侧挡板的座前窄缝不改标到相邻位置',()=>{
  for(const s of [...benches,...endSeats]){
    const [x,z]=inFront(s)
    for(let i=-4;i<=4;i++){
      const side=(s.width/2-.074)*i/4
      const seat=seatNear(x+side*Math.cos(s.yaw),z-side*Math.sin(s.yaw),solidAt)
      assert.ok(seat)
      const front=inFront(seat)
      const {point}=target(guest(seat))
      if(pedestrianGround(...front)&&routeClear(...front,...front,.092))same(point,front)
      else assert.ok(!point)
    }
  }
})

test('座面与座前落点都须离玩家至少六米，不凭四舍五入、滞后的本机坐标或假坐姿开标记',()=>{
  const [x,z]=inFront(bench)
  for(const d of [-1.19,1.3]){
    const [x,z]=inFront(bench,d)
    assert.ok(!target(seated,{...here,x,z}).point)
    assert.ok(!target(seated,here,[x,z]).point)
  }
  for(const p of [{x,z},{y:bench.floor+.06},{scene:'roof'},{scene:'away'},{pose:7,car:1},
    {pose:3},{pose:8},{gesture:30},{gesture:31},{x:0,z:0}]){
    assert.ok(!target({...seated,...p}).point)
  }
  for(const p of [{pose:3},{pose:6},{pose:8},{car:2},{gesture:31},{scene:'roof'},{y:here.y-.3}]){
    assert.ok(!target(seated,{...here,...p}).point)
  }
  assert.ok(!target(seated,here,null).point)
  same(target({...seated,x,z,pose:0}).point,[x,z])
})

for(const room of [false,true])test((room?'房间':'直连')+' · 福田站朋友坐等可标座前，点按复核阻挡与可见性，带路不改任务',async t=>{
  const {c,direct,host}=setup(t)
  const peer=room?host():await direct()
  const task={id:'stock',index:0,started:0,until:0}
  const saved=sz.pos
  sz.pos=[...SPAWN]
  t.after(()=>{sz.pos=saved})
  set({task,route:null,ride:null,pin:null,panel:null})
  const money=getState().money
  c.publish(here)
  const send=state=>room?peer.emit({op:'state',id:2,state}):peer.data('state',state)
  send(seated)
  const who=()=>c.read().people.find(p=>p.id===2)
  const mark=()=>markCompanion(c,who())
  const count=peer.sent.length
  const [x,z]=inFront(bench)
  same(companionTarget(c,2,sz.pos).point,[x,z])
  const release=registerBox({x,z,w:.25,d:.25})
  try{
    assert.equal(mark(),null)
    assert.equal(getState().pin,null)
  }finally{release()}
  const v={x:x*5,z:z*5,yaw:bench.yaw}
  drive.vehicles.push(v)
  try{
    assert.ok(!companionTarget(c,2,sz.pos).point)
    assert.equal(mark(),null)
  }finally{drive.vehicles.pop()}
  const pin=mark()
  assert.equal(pin.scope,'companion')
  same(pin.pos,[x,z])
  assert.equal('raw' in pin,false)
  navigate(pin)
  const {route}=getState()
  assert.equal(route.target,pin)
  same(route.path.at(-1),[x,z])
  assert.equal(peer.sent.length,count)
  send({...seated,pose:3})
  assert.equal(mark(),null)
  assert.equal(getState().pin,pin)
  assert.equal(getState().route,route)
  assert.ok(c.setHidden(2,true))
  assert.equal(mark(),null)
  assert.equal(getState().route,null)
  assert.equal(getState().pin,null)
  assert.equal(getState().task,task)
  assert.equal(getState().money,money)
})
