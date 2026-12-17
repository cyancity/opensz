import test from 'node:test'
import assert from 'node:assert/strict'
import {advanceWalker} from '../../collision/move.js'
import {registerBox} from '../../collision/world.js'
import {streetFloorAt} from '../../geo/streetFloor.js'
import {SPAWN, LOC_MAP, nearestLocation} from '../../locations.js'
import {routeBetween, nextPoint} from '../../life/navigation.js'
import {getState, set, sz} from '../../store.js'
import {drive} from '../../../drive/store.js'
import {motion} from '../../contact.js'
import {counter, atCounter, spot} from './route.js'

const [x,z]=counter.pos
const f=counter.front
const offset=(forward,side=0)=>[x+f.nx*forward+f.nz*side,z+f.nz*forward-f.nx*side]

test('原有茶店正面可用，拒绝旧店、旁店、墙后、离地或隔物操作',()=>{
  assert.equal(counter,LOC_MAP.shop_milktea)
  assert.ok(counter.goods.some(item=>item.id==='lemon'))
  assert.equal(atCounter(counter.pos),true)
  assert.equal(spot(counter.pos,0).ready,true)
  assert.equal(spot(counter.pos,0,'请站稳').ready,false)
  assert.match(spot(SPAWN,0).label,/公里/)
  for(const pos of [[-112,-80.9],LOC_MAP.shop_mcdonalds.pos,[NaN,z],[x,NaN],offset(-.93),offset(1.5),offset(0,1.3)])
    assert.equal(atCounter(pos),false)
  const [a,b]=offset(-.42)
  const release=registerBox({x:a,z:b,w:.19,d:.19,height:.5})
  try{assert.equal(atCounter(counter.pos),false)}finally{release()}
  assert.ok(atCounter(counter.pos))
})

test('从福田站和原商店引导到达，当场能开档，无需再贴墙',()=>{
  for(const start of [SPAWN,LOC_MAP.shop_mcdonalds.pos,LOC_MAP.home_apt.pos]){
    const pos=[...start]
    const route={target:counter,path:routeBetween(pos,counter.pos),index:0}
    assert.deepEqual(route.path.at(-1),counter.pos)
    let point, budget=8000
    while((point=nextPoint(route,pos)) && --budget>0){
      const dx=point[0]-pos[0], dz=point[1]-pos[1]
      const k=Math.min(1,2.2/30/Math.hypot(dx,dz))
      advanceWalker(pos,dx*k,dz*k,1/30)
    }
    assert.ok(budget>0)
    assert.equal(nearestLocation(...pos,3.5**2),counter.id)
    assert.ok(atCounter(pos))
  }
  const pos=offset(1.95)
  assert.equal(atCounter(pos),false)
  for(let n=0;n<42;n++) advanceWalker(pos,-f.nx/30,-f.nz/30,1/30)
  assert.ok(atCounter(pos))
})

test('手机在手才响应，起跳、骑车、过场、进行中的带路不交杯。同行只读，钱物保持原值',async t=>{
  const storage=Object.getOwnPropertyDescriptor(globalThis,'localStorage')
  const disk=new Map()
  Object.defineProperty(globalThis,'localStorage',{configurable:true,value:{
    getItem:k=>disk.get(k)??null,setItem:(k,v)=>disk.set(k,v),removeItem:k=>disk.delete(k),
  }})
  t.after(()=>{
    if(storage)Object.defineProperty(globalThis,'localStorage',storage)
    else delete globalThis.localStorage
  })
  const {readScene,teaClose}=await import('./runtime.js')
  const old=getState(), origin=[...sz.pos]
  const previous={bicycle:drive.bicycle, air:motion.air}
  const values=s=>[s.money,s.xp,s.spent,s.earned,s.ledger,s.pin,s.task,s.ride]
  const baseline=values(old)
  try{
    sz.pos[0]=x;sz.pos[1]=z
    set({panel:'phone'})
    const peer={scene:'street',x:x+.12,y:streetFloorAt(x,z),z:z-.13,gesture:'wave',pose:0,car:0}
    assert.equal(readScene(()=>[{state:peer}]).peer,'wave')
    assert.equal(readScene(()=>[{online:false,state:peer}]).peer,null)
    assert.equal(readScene(()=>[{state:{...peer,scene:'roof'}}]).peer,null)
    assert.equal(readScene(()=>{throw Error('offline')}).peer,null)
    assert.ok(teaClose.start())
    const act=(k,v)=>teaClose.act(teaClose.getState().draft,k,v)
    assert.ok(act('ice','few') && act('sugar','half') && act('sleeve','bus'))
    const draft=teaClose.getState().draft
    const clap=()=>[{state:{...peer,gesture:'clap'}}]
    assert.equal(readScene(clap).peer,'clap')
    assert.equal(teaClose.getState().draft,draft)
    drive.bicycle=true
    assert.equal(act('serve'),false)
    drive.bicycle=false
    motion.air=true
    assert.equal(act('serve'),false)
    motion.air=false
    for(const patch of [{route:{}},{ride:{}},{job:{}},{portrait:true},{camMode:'overlook'},{panel:null}]){
      set(patch)
      assert.equal(act('serve'),false)
      set(Object.fromEntries(Object.keys(patch).map(k=>[k,k==='panel'?'phone':old[k]])))
    }
    assert.ok(act('serve'))
    assert.equal(teaClose.getState().draft.served.length,1)
    assert.deepEqual(values(getState()),baseline)
    assert.deepEqual([...disk.keys()],['opensz-futian-teaclose-v1'])
    assert.doesNotMatch([...disk.values()][0],/peer|wave|clap|gesture|online|street|money/)
  }finally{
    teaClose.pause()
    drive.bicycle=previous.bicycle
    motion.air=previous.air
    sz.pos[0]=origin[0];sz.pos[1]=origin[1]
    set({panel:old.panel,camMode:old.camMode,job:old.job,ride:old.ride,route:old.route,portrait:old.portrait})
  }
})
