import test from 'node:test'
import assert from 'node:assert/strict'
import {createLocalVisibility} from './localVisibility.js'

const people=[
  {id:1,name:4,online:true},
  {id:2,name:8,online:true},
  {id:3,name:8,online:true},
]
const live={mode:'room',stage:'live',id:1,people}

test('本机隐藏按房内编号区分同名玩家，不改真实人数，不把坐标带入名册',()=>{
  const local=createLocalVisibility(),other=createLocalVisibility()
  const incoming=people.map(p=>({...p,state:{x:1,z:2},hidden:true}))
  assert.deepEqual(local.roster(incoming,1),people)
  const rows=local.change(live,2,true)
  assert.notEqual(rows,people)
  assert.deepEqual(rows,[people[0],{...people[1],hidden:true},people[2]])
  assert.equal(local.has(2),true)
  assert.equal(local.has(3),false)
  assert.equal(other.has(2),false)
  assert.deepEqual(other.roster(incoming,1),people)
  assert.deepEqual(local.change({...live,people:rows},2,false),people)
})

test('只允许当场其他成员，重复设置、冒用字符串编号和非活动时段都无效',()=>{
  const local=createLocalVisibility()
  for(const id of [0,-1,1,4,null,'2',true,2.1,NaN,Infinity,2**53])assert.equal(local.change(live,id,true),null)
  for(const stage of ['idle','reconnecting','waiting'])assert.equal(local.change({...live,stage},2,true),null)
  for(const value of [0,'true',{},null,undefined,false])assert.equal(local.change(live,2,value),null)
  assert.ok(local.change({...live,mode:'direct'},2,true))
  assert.equal(local.change(live,2,true),null)
  assert.equal(local.has(2),true)
})

test('仍在名册的短断线保留选择，离开、编号重分配或退出房间均清除',()=>{
  const local=createLocalVisibility()
  local.change(live,2,true)
  local.change(live,3,true)
  const offline=local.roster(people.map(p=>({...p,online:p.id!==2})),1)
  assert.ok(offline[1].hidden)
  assert.ok(local.roster(people,1)[1].hidden)
  assert.ok(!local.roster(people.map(p=>p.id===2?{...p,name:24}:p),1)[1].hidden)
  assert.ok(local.has(3))
  local.roster(people.slice(0,2),1)
  assert.deepEqual(local.roster(people,1),people)
  local.change(live,3,true)
  local.clear()
  assert.deepEqual(local.roster(people,1),people)
})

test('双人隐藏时只接受位置，恢复后不重放忽略过的同听和翻卡邀请',()=>{
  const v=createLocalVisibility()
  const card={op:'choice',value:[1,9,320,0]}
  const song={op:'listen',value:['offer',4,'local',0]}
  v.change(live,2,true)
  assert.equal(v.discardDirect(2,{op:'state'},400),false)
  for(const item of [card,song,null,{op:'chat',value:'test'},{op:'ping',value:0}]){
    assert.equal(v.discardDirect(2,item,400),true)
  }
  v.change(live,2,false)
  assert.equal(v.discardDirect(2,card,1400),true)
  assert.equal(v.discardDirect(2,song,1400),true)
  assert.equal(v.discardDirect(2,{op:'choice',value:[1,10,1400,0]},1400),false)
  assert.equal(v.discardDirect(2,{op:'listen',value:['offer',9,'local',0]},1400),false)
  assert.equal(v.discardDirect(2,card,30500),false)
  v.change(live,2,true)
  v.discardDirect(2,song,30600)
  v.clear()
  assert.equal(v.discardDirect(2,song,30700),false)
})
