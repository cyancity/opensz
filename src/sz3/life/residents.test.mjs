import test from 'node:test'
import assert from 'node:assert/strict'
import {createRoster,onShift,residentById,residents} from './residents.js'
import {citizen,localReply,streetReply} from '../../npc-lab/identity.js'
import {createNotebook} from '../../npc-lab/contacts.js'
import {createEncounters,forget,hasCard,hasResidentCard,roster} from '../../npc-lab/friends/book.js'
import {outfitById} from '../avatar/lookbook.js'
import {bindPedestrians,getPedestrians,residentStyle} from '../avatar/crowdMotion.js'
import {arrivalStyle} from '../avatar/arrivalScene.js'
import {canSpawn,resetPedestrian} from '../avatar/crowdSteering.js'
import {sampleAlong,SPAWN_POINT,SPAWN_YAW} from '../streetData.js'
import {pedestrianPaths} from '../avenue/walkSafety.js'
import {safety} from '../avatar/crowdGround.js'

function setup(t){
  const data=new Map()
  const previous=Object.getOwnPropertyDescriptor(globalThis,'localStorage')
  const value={get length(){return data.size},key:i=>[...data.keys()][i],
    getItem:key=>data.get(key)??null,setItem:(k,v)=>data.set(k,v),removeItem:k=>data.delete(k)}
  Object.defineProperty(globalThis,'localStorage',{configurable:true,value})
  t.after(()=>previous?Object.defineProperty(globalThis,'localStorage',previous):delete globalThis.localStorage)
  return data
}
const sample=p=>({day:p.days==='周末'?6:1,minute:p.times[0][0]+15,x:p.x,z:p.z})
const subject=(p,generation=1)=>({id:'0',generation,residentId:p.id,look:p.look,x:p.x,z:p.z})

test('20 位街坊各有稳定姓名、成年职业设定、服装与轮班短对白',()=>{
  assert.equal(residents.length,20)
  for(const key of ['name','role','id','look','greeting','route','story'])
    assert.equal(new Set(residents.map(p=>p[key])).size,20,key)
  for(const p of residents){
    const person=citizen(p.id),now=sample(p)
    assert.match(p.id,/^[1-9]\d{6}$/)
    assert.ok(p.age>=18&&outfitById(p.look),p.name)
    assert.equal(person.name,p.name)
    assert.equal(person.role,p.role)
    assert.equal(person.place,p.place)
    assert.equal(person.shift,p.shift)
    assert.ok(localReply(person,'你叫什么名字').includes(p.name))
    assert.ok(localReply(person,'你几点上班？').includes(p.shift))
    assert.ok(!localReply(person,'场馆几点营业？').includes(p.shift))
    assert.ok(streetReply(person,'hello',now).includes(p.greeting))
    assert.ok(streetReply(person,'hello',{...now,x:now.x+200}).includes(p.place))
    assert.equal(streetReply(person,'chat',now),p.story)
    assert.ok(streetReply(person,'chat',{...now,turn:1}).includes(p.shift))
    assert.equal(streetReply(person,'route',{...now,route:'换乘地点'}),p.route+'换乘地点')
    assert.equal(streetReply(person,'scan',now),'')
  }
})

test('以游戏时钟处理周一至周日、两段工作时段、跨午夜与偏移边界',()=>{
  const volunteer=residentById('8573008'),tourist=residentById('8573007'),night=residentById('8573019')
  assert.equal(onShift(volunteer,1,450),true)
  assert.equal(onShift(volunteer,5,600),false)
  assert.equal(onShift(volunteer,5,990),true)
  assert.equal(onShift(volunteer,6,990),false)
  assert.equal(onShift(tourist,6,600),true)
  assert.equal(onShift(tourist,7,600),true)
  assert.equal(onShift(tourist,8,600),false)
  assert.equal(onShift(night,5,21*60),true)
  assert.equal(onShift(night,6,1),true)
  assert.equal(onShift(night,6,330),false)
  assert.equal(onShift({...night,days:'工作日'},6,1),true)
  assert.equal(onShift({...night,days:'工作日'},1,1),false)
  assert.equal(onShift(night,1,NaN),false)
  assert.match(streetReply(tourist,'hello',{day:1,minute:780}),/中午好.*休息/)
})

test('所有出没区在实际街景路径上均有通过候选、落脚与出生点过滤的位置',()=>{
  const reached=new Set()
  for(const path of pedestrianPaths){
    for(const m of sampleAlong(path.pts,4)){
      if(!safety.candidate(m.x,m.z))continue
      const close=residents.filter(p=>!reached.has(p.id)&&(p.x-m.x)**2+(p.z-m.z)**2<p.radius**2)
      if(!close.length)continue
      const s=path.cum[m.seg]+m.t*(path.cum[m.seg+1]-path.cum[m.seg])
      const n={s,dir:1,lat:.15}
      if(!safety.place(n,path,true))continue
      for(const p of close){
        if(!canSpawn(n,0,[],0,p.x,p.z,SPAWN_POINT,false,SPAWN_YAW))continue
        if((p.x-n.x)**2+(p.z-n.z)**2>p.radius**2)continue
        const {day,minute}=sample(p)
        const list=createRoster()
        list.begin([],0,day,minute)
        if(list.assign(n)?.id===p.id)reached.add(p.id)
      }
    }
  }
  assert.deepEqual(residents.filter(p=>!reached.has(p.id)).map(p=>p.name),[])
})

test('只在新行人进场时分配身份，换班不移除旧行人，不复制现有访客',t=>{
  const state={active:1,walkers:[{x:-91.55,z:-195.51,y:.1,lat:0,yaw:0}]}
  const n=state.walkers[0],list=createRoster()
  list.begin([],0,1,480)
  n.style=residentStyle(n,list)
  resetPedestrian(n)
  t.after(bindPedestrians(state))
  const original=getPedestrians()[0]
  assert.equal(original.residentId,'8573003')
  assert.equal(original.look,'north')
  assert.deepEqual(n.style,arrivalStyle({id:original.residentId,look:original.look}))
  n.chat=.8
  list.begin(state.walkers,1,6,1439)
  assert.deepEqual(getPedestrians()[0],{...original,status:'talking'})
  assert.equal(n.chat,.8)
  const night=list.assign({x:n.x,z:n.z})
  assert.equal(night.id,'8573019')
  assert.equal(list.assign({x:n.x,z:n.z}),null)
  list.begin([{placed:true,friendId:night.id}],1,7,1)
  assert.equal(list.assign({x:n.x,z:n.z}),null)
  const far={residentId:night.id,x:-200,z:-500}
  assert.equal(list.assign(far),null)
  assert.equal(far.residentId,undefined)
})

test('20 人自然出场、换卡、再遇与召集同名同造型，移除后只能重新交换',t=>{
  setup(t)
  const book=createNotebook('resident'),encounters=createEncounters(book,()=>0)
  for(const p of residents){
    const now=sample(p),list=createRoster(),n={x:p.x,z:p.z}
    list.begin([],0,now.day,now.minute)
    n.style=residentStyle(n,list)
    assert.equal(n.residentId,p.id,p.name)
    const person=encounters.identify(subject(p))
    assert.equal(person.friend,false)
    assert.equal(person.name,p.name)
    const {person:saved}=encounters.exchange(person)
    assert.equal(hasResidentCard(book,p.id),true)
    assert.deepEqual(n.style,arrivalStyle(saved))
    book.update(p.id,{memory:'这张卡独有的回忆'})
    const other=createNotebook('resident')
    const reopened=createEncounters(other)
    assert.deepEqual(reopened.identify(subject(p,2)),saved)
    assert.deepEqual(reopened.identify({id:'7',generation:3,friendId:p.id,look:p.look}),saved)
    assert.equal(roster(other).find(w=>w.id===p.id).name,p.name)
    assert.equal(forget(other,p.id),true)
    assert.equal(encounters.current(saved),false)
    assert.equal(book.read(p.id).memory,'')
    const again=encounters.identify(subject(p,4))
    assert.deepEqual(again,person)
  }
})

test('普通街坊避开常驻编号，重叠的旧名片不能成为同号常驻本人的聊天凭据',t=>{
  const data=setup(t)
  const p=residents[0]
  const book=createNotebook('resident')
  const random=createEncounters(book,()=>(Number(p.id)-1_000_000+.5)/9_000_000)
  const passing=random.identify({id:'2',generation:1,look:'gallery'})
  assert.notEqual(passing.id,p.id)
  assert.ok(!residentById(passing.id))
  data.set('resident/'+p.id,JSON.stringify({friend:true,look:p.look,memory:'另一张旧卡',messages:[],relation:'老友'}))
  assert.equal(hasCard(book,p.id),true)
  assert.equal(hasResidentCard(book,p.id),false)
  const walking=random.identify(subject(p))
  assert.equal(walking.friend,false)
  assert.notEqual(walking.id,p.id)
  assert.equal(book.read(walking.id).memory,'')
})

test('只有主动打招呼、问路或聊天才发送本地字幕，事件不含存档与原始坐标',t=>{
  setup(t)
  const p=residents[0],book=createNotebook('voice')
  const street=createEncounters(book),target=new EventTarget(),events=[]
  target.addEventListener('sz-citizen-line',e=>events.push(e.detail))
  const guest=street.identify(subject(p))
  const {person}=street.exchange(guest)
  book.update(person.id,{memory:'私人回忆',messages:[{role:'user',content:'只给你说'}]})
  assert.equal(events.length,0)
  const options={...sample(p),route:'最近的换乘地标是福田站。'}
  for(const action of ['scan','friend','open','close'])assert.equal(street.speak(person,action,options,target),'')
  assert.equal(events.length,0)
  for(const action of ['hello','route','chat']){
    const text=street.speak(person,action,options,target)
    assert.deepEqual(events.at(-1),{text,name:p.name,role:p.role,id:p.id})
  }
  assert.doesNotMatch(JSON.stringify(events),/私人回忆|只给你说|memory|card|messages/)
  assert.equal(events.length,3)
  assert.equal(forget(book,p.id),true)
  assert.equal(street.speak(person,'chat',options,target),'')
  assert.equal(events.length,3)
})
