import test from 'node:test'
import assert from 'node:assert/strict'
import {createPresence,names,label,phrases,pingOk} from './presence.js'
import {validState} from './roomRules.js'

const pose=(fields={})=>({
  scene:'street',x:0,y:.075,z:0,yaw:0,pitch:0,look:7,height:175,pose:1,
  car:0,gesture:1,left:2,right:1,...fields,
})
const player=(id,state=null,online=true)=>({id,name:id+1,state,online})
const roster=[player(1),player(2),player(3,null,false)]
function setup(){
  let time=0
  const presence=createPresence(()=>time)
  presence.roster(roster,1)
  return {p:presence,at:t=>{time=t}}
}
function frame(p,time,scene='street'){
  const view=p.list(scene,time)
  assert.equal(view.length,1)
  const state=view[0].state
  assert.deepEqual(Reflect.ownKeys(state).sort(),Object.keys(pose()).sort())
  assert.ok(validState(state))
  return state
}

test('首帧、补间与静止帧都只给渲染端 13 个公开字段，拒绝额外字段和离线成员',()=>{
  const {p}=setup()
  for(const id of [1,3,4])assert.equal(p.update(id,pose()),false)
  assert.deepEqual(p.list('street'),[])
  const initial=pose({x:1})
  assert.equal(p.update(2,initial),true)
  initial.x=23
  const first=frame(p,0)
  assert.equal(first.x,1)
  first.x=42
  assert.deepEqual(p.point(2),[1,0])
  for(const bad of [
    {profile:'private'}, {contacts:[]}, {time:0}, {name:3}, {mic:true}, {id:2},
    {y:NaN}, {x:Infinity}, {height:125}, {look:30}, {pitch:2}, {car:'1'}, {gesture:32},
  ])assert.equal(p.update(2,pose(bad)),false)
  assert.equal(p.update(2,pose({x:2}),100),true)
  assert.equal(frame(p,154).x,1.5)
  assert.deepEqual(frame(p,60000),pose({x:2}))
})

test('丢包时按时间补间，朝向跨过 ±π 走短弧，姿势、衣着、手持物不产生小数和旧帧回退',()=>{
  const {p}=setup()
  const a=pose({yaw:Math.PI-.1})
  const b=pose({x:1.5,yaw:-Math.PI+.1,pose:2,look:29,gesture:15,left:4,right:3})
  p.update(2,a,0)
  p.update(2,b,240)
  assert.equal(p.update(2,pose({x:1}),120),false)
  const mid=frame(p,224)
  assert.equal(mid.x,.75)
  assert.ok(Math.abs(Math.abs(mid.yaw)-Math.PI)<1e-6)
  for(const key of ['pose','look','height','gesture','left','right'])assert.equal(mid[key],b[key])
  assert.deepEqual(frame(p,1000),b)
  p.update(2,pose({x:1.75}),1001)
  assert.equal(frame(p,1001).x,1.75)
})

test('驾驶切换、跨区和跳点立即定位，离线、踢出、后台都不留下街景分身和标点',()=>{
  const {p}=setup()
  p.update(2,pose(),0)
  p.update(2,pose({x:50}),80)
  assert.equal(frame(p,80).x,50)
  const car=pose({car:3,pose:7,x:50.5})
  p.update(2,car,160)
  assert.deepEqual(frame(p,160),car)
  const roof=pose({scene:'roof',x:2,z:4})
  p.update(2,roof,240)
  assert.deepEqual(p.list('street',240),[])
  assert.equal(p.point(2),null)
  assert.deepEqual(frame(p,240,'roof'),roof)
  assert.deepEqual(p.relative(2,pose()),{scene:'roof'})
  assert.equal(p.relative(2,pose({scene:'roof'})).m,4)
  p.update(2,pose({scene:'away'}),320)
  assert.deepEqual(p.list('roof',320),[])
  assert.deepEqual(p.relative(2,pose()),{scene:'away'})
  assert.equal(p.point(2),null)
  p.roster([player(1),player(2,null,false)],1)
  assert.equal(p.update(2,pose()),false)
  assert.equal(p.ping(2,0),false)
  p.roster([player(1),player(2,pose({z:5}))],1)
  assert.deepEqual(p.relative(2,pose()),{scene:'street',m:25,arrow:'↑'})
  p.roster([player(1)],1)
  assert.deepEqual(p.list('street'),[])
  assert.deepEqual(p.relative(2,pose()),{scene:'away'})
})

test('短语只来自 16 条枚举，显示 3.6 秒，场景切换和离开后立即清除',()=>{
  const {p,at}=setup()
  assert.equal(new Set(phrases).size,16)
  assert.equal(new Set(names.slice(1)).size,32)
  assert.equal(label(player(2)),names[3]+' · 2')
  for(const n of [16,-1,'1',.5,NaN,null])assert.equal(pingOk(n),false)
  p.update(2,pose())
  assert.equal(p.ping(2,'say'),false)
  assert.equal(p.ping(2,15),true)
  at(3599)
  assert.equal(p.list('street')[0].ping,phrases[15])
  at(3600)
  assert.equal(p.list('street')[0].ping,'')
  p.ping(2,0)
  p.update(2,pose({scene:'roof'}))
  assert.equal(p.list('roof')[0].ping,'')
  p.clear()
  assert.equal(p.ping(2,0),false)
  assert.deepEqual(p.list('roof'),[])
})
