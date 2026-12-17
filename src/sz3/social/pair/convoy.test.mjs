import test from 'node:test'
import assert from 'node:assert/strict'
import { packVehicle, unpackVehicle, readConvoy, REACH, LIMIT, REPEAT } from './convoyWire.js'
import { createConvoy } from './convoy.js'
import { trafficNetwork } from '../../avenue/trafficNetwork.js'
import { trafficPose } from '../../avenue/trafficFlow.js'
import { phaseSeconds } from '../../avenue/signalTiming.js'
import { roadView, signalTime } from '../../avenue/trafficView.js'
import { sendPacket } from '../call/wire.js'

const sample={shift:-.84,turn:.083,brake:.456,door:.31,v:3.6}
const f={id:125,born:1797500000123,nonce:18052,seq:2,ms:167,x:0,z:0}
const payload=p=>[1,3,p.id,p.born,p.nonce,p.seq,p.ms,1,p.x,.05,p.z,0]
const close=(a,b,eps)=>assert.ok(Math.abs(a-b)<=eps,`${a} / ${b}`)
const packed=packVehicle(0,.5,sample)
const msg=(...data)=>({op:'convoy',value:[1,f.id,f.born,f.nonce,f.seq,f.ms,0,...data]})

test('each lane and slot survives JSON exactly, preserving road precision',()=>{
  for(let i=0;i<4096;i++){
    const car={...sample,shift:i%2?.825:-.826}
    const dx=i%27===0?REACH:i%2?-17.9999:i%16*.981
    const n=packVehicle(i,dx,car)
    assert.ok(Number.isSafeInteger(n))
    const p=unpackVehicle(JSON.parse(JSON.stringify(n)))
    assert.equal(p.id,i)
    close(p.delta,dx,.00126)
    close(p.shift,car.shift,.00313)
    close(p.turn,car.turn,.00101)
    for(const k of ['door','brake'])close(p[k],car[k],.072)
    close(p.v,car.v,.084)
  }
  for(const data of [[-1,0,sample],[4096,0,sample],[2,19,sample],
    [4,NaN,sample],[1,0,{...sample,v:Infinity}],[1,0,{...sample,shift:4}]]){
    assert.equal(packVehicle(...data),null)
  }
})

test('accept only exact numeric arrays for the latest accepted camera ticket',()=>{
  const ok=msg(packed)
  assert.equal(readConvoy(ok,f).cars.size,1)
  let touches=0
  const fake=msg(packed)
  Object.defineProperty(fake.value,7,{get(){touches++}})
  const hook=msg(packed)
  Object.defineProperty(hook,'value',{get(){touches++}})
  for(const m of [null,[],{},fake,hook,{...ok,extra:1},msg(packed,packed),
    msg(-1),msg(2.5),msg(2**53),msg({}),msg('0'),msg(0),msg(...Array(LIMIT+1).fill(packed)),
    {...ok,value:ok.value.with(6,-1)},{...ok,value:ok.value.with(6,REPEAT)},
    {...ok,value:ok.value.slice(0,6)},Object.assign(Object.create({}),ok)]){
    assert.equal(readConvoy(m,f),null)
  }
  assert.equal(touches,0)
  for(const key of ['id','born','nonce','seq','ms']){
    assert.equal(readConvoy(ok,{...f,[key]:f[key]+1}),null)
  }
  assert.equal(readConvoy(ok,null),null)
})

test('the guest sees the host lanes in all three corridors without moving a local body',()=>{
  const driver=trafficNetwork(),guest=trafficNetwork()
  const view={current:null}
  const tx=createConvoy(()=>driver.lanes),rx=createConvoy(()=>guest.lanes,view)
  const roads=new Set()
  for(const [j,lane] of driver.lanes.entries()){
    const index=Math.floor(lane.cars.length/2),car=lane.cars[index]
    roads.add(car.road.id)
    const counterpart=guest.lanes[j].cars[index]
    counterpart.x+=5
    Object.freeze(counterpart)
    Object.assign(car,sample)
    const pose=trafficPose(car,lane.dir,lane.lane,{})
    const frame={...f,seq:2*j+2,ms:200*j,x:pose.x,z:pose.z}
    const packet=tx.capture(payload(frame),951.560)
    assert.ok(JSON.stringify(packet).length<=1536)
    assert.ok(rx.receive(packet,frame))
    assert.equal(rx.receive(packet,frame),false)
    rx.advance(frame)
    assert.equal(rx.read(),view.current)
    const rendered=view.current.positions.get(counterpart)
    assert.ok(rendered)
    for(const k of ['x','z','yaw'])close(rendered[k],pose[k],.004)
    close(rendered.brake,sample.brake,.072)
    assert.equal(counterpart.x,car.x+5)
    assert.equal(rx.read().time,195.56)
    assert.equal(view.current.positions.has(car),false)
  }
  assert.deepEqual([...roads],['shennan','fuhua','fuhua-road'])
  rx.clear()
  assert.equal(view.current,null)
})

function fixture(){
  const lane=trafficNetwork().lanes[0]
  const body=lane.cars[32]
  lane.cars=[body]
  const lanes=()=>[lane]
  const pose=trafficPose(body,lane.dir,lane.lane,{})
  const frame={...f,x:pose.x,z:pose.z}
  return {body,frame,lane,tx:createConvoy(lanes),rx:createConvoy(lanes)}
}

test('interpolate between two valid snapshots, reuse output objects, release on loss or exit',()=>{
  const {body,frame,tx,rx}=fixture()
  const next={...frame,seq:4,ms:frame.ms+170}
  assert.ok(rx.receive(tx.capture(payload(frame),10),frame))
  body.x-=.51
  assert.ok(rx.receive(tx.capture(payload(next),10.17),next))
  rx.advance({...frame,ms:frame.ms+85})
  const pose=rx.read().positions.get(body)
  close(pose.x,frame.x-.255,.002)
  rx.advance({...frame,ms:frame.ms+100})
  assert.equal(rx.read().positions.get(body),pose)
  rx.advance({...next,ms:next.ms+351})
  assert.equal(rx.read(),null)
  rx.clear()
  assert.ok(rx.receive(tx.capture(payload(frame),11),frame))
  rx.advance(frame)
  assert.ok(rx.read())
  rx.clear()
  assert.equal(rx.read(),null)
})

test('empty roads clear local cars, align both phase cycles and restore the local clock',()=>{
  const {frame,tx}=fixture()
  const rx=createConvoy(()=>[],roadView)
  const empty={...frame,z:frame.z+100}
  try{
    assert.equal(signalTime(7),7)
    assert.ok(rx.receive(tx.capture(payload(empty),503.96),empty))
    rx.advance({...empty,ms:empty.ms+80})
    close(signalTime(7),.04,.0011)
    assert.equal(rx.read().positions.size,0)
    for(const period of [36,42])close(phaseSeconds({offset:6},signalTime(7),period),6.04,.0011)
  }finally{rx.clear()}
  assert.equal(signalTime(7),7)
})

test('reject nonexistent lanes, distant poses and bad samples atomically',()=>{
  const {frame,tx,rx}=fixture()
  const ok=tx.capture(payload(frame),46)
  assert.equal(rx.receive(msg(packed,packVehicle(256,.5,sample)),frame),false)
  assert.equal(rx.receive(ok,{...frame,z:frame.z+120}),false)
  assert.equal(tx.capture(payload(frame),NaN),null)
  assert.ok(rx.receive(ok,frame))
  rx.advance(frame)
  assert.equal(rx.read().positions.size,1)
})

test('dense traffic fits the channel; drop optional traffic first under pressure',()=>{
  const {frame,body,lane,tx}=fixture()
  lane.cars=Array.from({length:120},(_,i)=>({...body,x:body.x+i*.065}))
  const packet=tx.capture(payload(frame),0)
  assert.equal(packet.value.length,LIMIT+7)
  assert.ok(packet.value.slice(7).every(n=>unpackVehicle(n).id<LIMIT))
  const sent=[]
  const channel={readyState:'open',bufferedAmount:0,send:s=>sent.push(s)}
  assert.ok(sendPacket(channel,packet))
  channel.bufferedAmount=3072
  assert.equal(sendPacket(channel,packet),false)
  assert.ok(sendPacket(channel,{op:'pair',value:[1,5,frame.id,frame.born]}))
  assert.equal(sent.length,2)
})
