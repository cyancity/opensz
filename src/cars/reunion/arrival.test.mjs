import test from 'node:test'
import assert from 'node:assert/strict'
import {terraceSpawn,terraceMove,terraceAction,cafeAccess} from '../terrace.js'
import {distance,walkable,vacantSeat} from './places.js'
import {approach,barPoint,breathingRoom,clearPath,stepAside} from './wayfinding.js'
import {createMeeting} from './meeting.js'

const free=Object.freeze({paid:false}), paid=Object.freeze({paid:true})
const peer=(id,{x,z},name='小雨')=>({id,name,state:{scene:'roof',x,z}})
const cafe=peer(2,{x:13,z:3.033})
function context(walk,peers=[cafe],member=1){
  const meeting=createMeeting(assert.fail)
  const input={controls:{current:{walk}},peers,member,pass:free}
  return {input,read:(command,now)=>meeting.sample(input,command,now)}
}

test('同时上楼只提示，手动错开一步后各自转向对方',()=>{
  const a=terraceSpawn(),b=terraceSpawn()
  const left=context(a,[peer(2,b)],1), right=context(b,[peer(1,a)],2)
  const before=structuredClone([a,b])
  const va=left.read(), vb=right.read()
  assert.match(va.hint,/1\.2 米.*站在一起.*挪一步/)
  assert.notEqual(va.hint[0],vb.hint[0])
  assert.equal(va.friendLabel,'错开一步')
  assert.deepEqual([a,b],before)
  left.read({action:va.friendAction})
  right.read({action:vb.friendAction})
  assert.ok(distance(a,b)>2.3)
  for(const [p,q] of [[a,b],[b,a]]){
    assert.ok(walkable(p,free))
    assert.ok(distance(p,terraceSpawn())<1.21)
    const towards=((q.x-p.x)*Math.sin(p.yaw)-(q.z-p.z)*Math.cos(p.yaw))/distance(p,q)
    assert.ok(towards>.99)
  }
  // One player stays put and the other steps behind their right shoulder.
  const waiting=context(terraceSpawn(),[peer(2,b)],1)
  assert.match(waiting.read().hint,/米.*转向.*打个招呼/)
})

test('同点八人也各有一步；按键移动、已离开和已入座时不抢控制',()=>{
  const positions=[]
  for(let member=1;member<=8;member++){
    const walk=terraceSpawn()
    const peers=Array.from({length:8},(_,i)=>peer(i+1,walk)).filter(f=>f.id!==member)
    assert.ok(stepAside(walk,peers,free,member))
    assert.ok(positions.every(p=>distance(p,walk)>=.8))
    positions.push(walk)
  }
  const p=terraceSpawn(),friends=[peer(2,p)]
  p.keys.add('KeyD')
  assert.equal(stepAside(p,friends,free,1),false)
  assert.deepEqual(p.keys,new Set(['KeyD']))
  p.keys.clear()
  assert.equal(stepAside(p,[cafe],free,1),false)
  assert.deepEqual(p,terraceSpawn())
  p.seat={...terraceSpawn()}
  assert.equal(stepAside(p,friends,free,1),false)
})

test('墙角、收费界线及第三人堵住方向时，短移重新核验，不穿栏或抢座',()=>{
  for(const point of [{x:21.4,z:-15.44},{x:9.75,z:4.1},{x:2,z:1.7},{x:-2.5,z:4.8}]){
    const walk=Object.assign(terraceSpawn(),point), friends=[peer(2,point)]
    assert.ok(walkable(walk,free))
    const {point:first}=breathingRoom(walk,friends,free,1)
    friends.push(peer(3,first))
    assert.ok(stepAside(walk,friends,free,1))
    assert.ok(distance(walk,first)>=.8&&distance(walk,point)>=.8)
    assert.ok(clearPath(point,walk,free)&&walkable(walk,free))
    assert.equal(cafeAccess(walk.x,walk.z,free),'')
  }
})

function follow(walk,read,arrived){
  let steps=0
  while(!arrived()&&steps++<230){
    const view=read()
    const index='↑↗→↘↓↙←↖'.indexOf(view.hint[0])
    assert.ok(index>=0,view.hint)
    const yaw=walk.yaw+index*Math.PI/4
    terraceMove(walk,.21*Math.sin(yaw),-.21*Math.cos(yaw),free)
    assert.ok(walkable(walk,free))
  }
  assert.ok(arrived(),'must arrive by following the displayed directions')
}

test('从真实出生点与受阻通道按八向提示走到点单侧；不隐式付费，原通行证可恢复找人',()=>{
  for(const [x,z] of [[-2.5,4.8],[-15,9],[3,-14],[10.55,-5],[3,-5.3],[-18,-13.2]]){
    const walk=Object.assign(terraceSpawn(),{x,z})
    const {read,input}=context(walk)
    const before=structuredClone(walk)
    const started=read({action:'friend'})
    assert.ok(started.hint.includes('吧台点单 ¥38'))
    assert.equal(started.seatLabel,'免费长椅')
    assert.deepEqual(walk,before)
    const arrived=()=>terraceAction(walk,free).type==='coffee'
    follow(walk,read,arrived)
    assert.equal(input.pass,free)
    assert.match(read().hint,/到吧台.*¥38/)
    input.pass=paid
    assert.match(read().hint,/小雨.*空位/)
    assert.equal(read().friendLabel,'结束指引')
  }
})

test('吧台多人占位时仍指向可点单处；点击举杯仅指路，可改选免费长椅',()=>{
  const walk=terraceSpawn(), friends=[cafe]
  for(let i=0;i<7;i++){
    const next=barPoint(walk,friends)
    assert.equal(terraceAction(next,free).type,'coffee')
    assert.ok(friends.every(f=>distance(f.state,next)>=.8))
    const route=approach(walk,next,free)
    assert.ok(route.every((p,k)=>clearPath(k?route[k-1]:walk,p,free)))
    friends.push(peer(3+i,next))
  }
  const {read}=context(walk)
  const hint=read({action:'toast'})
  assert.match(hint.hint,/米.*点杯咖啡.*¥38/)
  assert.equal(hint.seatLabel,'免费长椅')
  const guide=read(hint)
  assert.match(guide.hint,/免费花坛长椅/)
  follow(walk,read,()=>read().action==='sit')
  const place=read()
  assert.equal(terraceAction(walk,free).type,'sit')
  assert.ok(place.seat.x<10)
})

test('座位已被抢先占用就改指免费长椅，收费区外不给座位通行',()=>{
  const walk=terraceSpawn()
  const {read,input}=context(walk)
  const chair=vacantSeat(walk,input.peers,free)
  Object.assign(walk,chair.point)
  const shown=read()
  assert.equal(shown.action,'sit')
  input.peers.push(peer(3,chair.seat))
  const failed=read(shown,100)
  assert.match(failed.hint,/坐不了.*免费花坛长椅/)
  const alternate=read({action:'blocked'},200)
  assert.match(alternate.hint,/坐不了.*免费花坛长椅/)
  assert.match(read(null,2700).hint,/米.*免费花坛长椅/)
  assert.equal(walk.seat,null)
  assert.equal(approach(walk,{x:15,z:2.5},free),null)
  assert.ok(approach(walk,{x:15,z:2.5},paid))
})

test('免费与已点单两档，从出生点到每个座位的路径分段都经真实步行碰撞校验',()=>{
  for(const pass of [free,paid]){
    const walk=terraceSpawn()
    const occupied=[]
    while(occupied.length<23){
      const chair=vacantSeat(walk,occupied,pass)
      if(!chair)break
      const steps=approach(walk,chair.point,pass)
      assert.ok(steps)
      const sample={...walk}
      for(const p of steps){
        assert.equal(terraceMove(sample,p.x-sample.x,p.z-sample.z,pass),'')
        assert.ok(distance(sample,p)<.00001)
      }
      assert.deepEqual(terraceAction(sample,pass).seat,chair.seat)
      occupied.push(peer(occupied.length,chair.seat))
    }
    assert.equal(occupied.length,pass.paid?22:14)
  }
})
