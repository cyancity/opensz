import test from 'node:test'
import assert from 'node:assert/strict'
import {pose,setup,self,peer} from './circleFixture.mjs'
import {saveKey} from '../life/profiles.js'

// No browser profile, real storage or socket. Use the same small stretch of
// pavement as the relative-direction tests, with a recognisable decimal x.
const x=-88.8319,z=-195.51
const spot=pose({x,z,pose:0})
const who=(circle,id=2)=>circle.read().people.find(p=>p.id===id)
const task={id:'stock',index:0,started:0,until:0}
function replace(t,key,value){
  const original=Object.getOwnPropertyDescriptor(globalThis,key)
  Object.defineProperty(globalThis,key,{configurable:true,value})
  t.after(()=>{
    if(original)Object.defineProperty(globalThis,key,original)
    else delete globalThis[key]
  })
}
function memory(t){
  const records=new Map(),writes=[]
  const storage={
    getItem:key=>records.get(key)??null,
    setItem(key,value){writes.push(value);records.set(key,value)},
  }
  replace(t,'localStorage',storage)
  return {storage,records,writes,saved:()=>JSON.parse(records.get(saveKey))}
}
async function fixture(t,room=false){
  const disk=memory(t)
  const store=await import('../store.js')
  const {markCompanion}=await import('./meetingPin.js')
  const navigation=await import('../life/navigation.js')
  const {meetingPath}=await import('./meetingPath.js')
  const {taskStep}=await import('../life/contracts.js')
  const {c,direct,host}=setup(t)
  const pc=room?host():await direct()
  store.set({task,route:null,ride:null,pin:null,panel:null,saveError:false})
  c.publish(pose({x:store.sz.pos[0],z,pose:0}))
  if(room)pc.emit({op:'state',id:2,state:spot})
  else pc.data('state',spot)
  assert.ok(c.relative(2,{heading:0}).checkWalk)
  assert.ok(meetingPath(store.sz.pos,c.position(2)).mark)
  const mark=(id=2)=>markCompanion(c,who(c,id))
  return {c,pc,mark,markCompanion,taskStep,...store,...navigation,...disk}
}

test('实际碰面点可带路，任务和钱包保持，任何存档写入与重载都没有精确标记',async t=>{
  const f=await fixture(t)
  const {c,pc,mark,getState,navigate,saveNow,set,saved,writes}=f
  const before=pc.sent.length,initial=getState()
  const pin=mark()
  assert.equal(getState().pin,pin)
  assert.equal(pin.scope,'companion')
  assert.equal(Object.hasOwn(pin,'raw'),false)
  assert.deepEqual(pin.pos,[x,z])
  assert.equal(pc.sent.length,before)
  pc.data('state',pose({...spot,x:x+1}))
  assert.deepEqual(pin.pos,[x,z])
  navigate()
  assert.equal(getState().route.target,pin)
  set({minute:720})
  saveNow()
  assert.equal(saved().pin,null)
  assert.deepEqual(saved().task,task)
  assert.ok(!writes.some(json=>json.includes(String(x))||json.includes('碰面地点')))
  const reload=await import('../store.js?temporary-active')
  assert.equal(reload.getState().pin,null)
  assert.equal(reload.getState().route,null)
  assert.deepEqual(reload.getState().task,task)
  assert.ok(c.setHidden(2,true))
  assert.equal(getState().pin,null)
  assert.equal(getState().route,null)
  assert.equal(f.targetOf(getState()),f.taskStep(getState()))
  assert.equal(getState().task,initial.task)
  assert.equal(getState().money,initial.money)
  assert.ok(c.setHidden(2,false))
  navigate(pin)
  assert.equal(getState().route,null)
  c.leave()
  assert.equal((await import('../store.js?temporary-ended')).getState().pin,null)
})

test('同行离开、断连、切后台和关闭页面均回收临时标记及其订阅',async t=>{
  for(const event of ['leave','disconnect','visibilitychange','pagehide']){
    await t.test(event,async t=>{
      const f=await fixture(t)
      const doc=new EventTarget(),win=new EventTarget()
      replace(t,'document',doc)
      replace(t,'window',win)
      const subscribe=f.c.subscribe
      let active=0
      f.c.subscribe=fn=>{
        const release=subscribe(fn)
        active++
        return ()=>{active--;release()}
      }
      for(let n=0;n<4;n++)assert.ok(f.mark())
      assert.equal(active,1)
      if(event==='leave')f.c.leave()
      if(event==='disconnect')f.pc.close()
      if(event==='visibilitychange'){
        doc.hidden=true
        doc.dispatchEvent(new Event(event))
        assert.equal(f.mark(),null)
      }
      if(event==='pagehide')win.dispatchEvent(new Event(event))
      assert.equal(active,0)
      assert.equal(f.getState().pin,null)
      assert.equal(f.saved().pin,null)
      assert.equal(f.getState().task,task)
    })
  }
})

test('后来手动选同名同坐标仍是本人的标记与带路，原会话不能清它',async t=>{
  const f=await fixture(t)
  const temporary=f.mark()
  const manual=f.markPlace([...temporary.pos],temporary.name)
  assert.equal(manual.scope,'map')
  f.navigate(manual)
  const route=f.getState().route
  f.c.setHidden(2,true)
  f.c.leave()
  assert.equal(f.getState().pin,manual)
  assert.equal(f.getState().route,route)
  assert.equal(route.target,manual)
  assert.deepEqual(f.saved().pin,manual)
  const reloaded=await import('../store.js?manual-same-label')
  assert.deepEqual(reloaded.getState().pin,manual)
  reloaded.saveNow()
  assert.deepEqual((await import('../store.js?manual-again')).getState().pin,manual)
})

test('同名成员独立，切换所选人后，旧成员离开不影响新标记，换人不继承位置',async t=>{
  const f=await fixture(t,true)
  const other={...peer,id:3,state:pose({...spot,x:x+.6})}
  const roster=people=>f.pc.emit({op:'roster',host:1,people:[self,...people]})
  roster([{...peer,state:spot},other])
  const stale=who(f.c,3)
  assert.ok(f.mark(2))
  const selected=f.mark(3)
  assert.deepEqual(selected.pos,[x+.6,z])
  f.c.setHidden(2,true)
  assert.equal(f.getState().pin,selected)
  roster([other])
  assert.equal(f.getState().pin,selected)
  assert.equal(f.markCompanion(f.c,stale),null)
  // The room protocol rejects an in-place rename. Only a real roster
  // departure can free that member number for another user.
  roster([{...other,name:9}])
  assert.equal(who(f.c,3).name,other.name)
  assert.equal(f.getState().pin,selected)
  roster([{...other,online:false,state:null}])
  assert.equal(f.getState().pin,null)
  assert.equal(f.mark(3),null)
  roster([])
  roster([{...other,name:9}])
  assert.equal(who(f.c,3).name,9)
  assert.equal(f.getState().pin,null)
  assert.ok(f.mark(3))
  roster([])
  assert.equal(f.getState().pin,null)
  roster([other])
  assert.equal(f.getState().pin,null)
})

test('过期只取消对应的步行终点，同样名为 pin 的独立目标不受影响',async t=>{
  const f=await fixture(t)
  const pin=f.mark()
  const route={target:{kind:'pin',scope:'map',pos:[...pin.pos],name:pin.name},path:[]}
  f.set({route})
  f.c.leave()
  assert.equal(f.getState().pin,null)
  assert.equal(f.getState().route,route)
})

test('旧接驳失效不扣费，不复活步行路线，无关的委托路线保留',async t=>{
  const f=await fixture(t)
  const {boardRide,arrive}=await import('../life/travel.js')
  const cash=f.getState().money
  const pin=f.mark()
  boardRide(pin,'taxi')
  const ride=f.getState().ride
  assert.equal(ride.target,pin)
  f.c.setHidden(2,true)
  assert.equal(f.getState().ride,null)
  assert.equal(f.getState().panel,null)
  arrive(ride)
  assert.equal(f.getState().money,cash)
  assert.equal(f.getState().route,null)
  f.c.setHidden(2,false)
  assert.ok(f.mark())
  const route={target:f.taskStep(f.getState()),path:[]}
  f.set({route})
  f.c.leave()
  assert.equal(f.getState().route,route)
  assert.equal(f.getState().task,task)
})

test('只迁移可识别的旧同行标记，原档其余字段和其他角色完全保留',async t=>{
  const {storage,records,saved}=memory(t)
  const pin={kind:'pin',name:'碰面地点',pos:[x,z],raw:[x,z]}
  const old={pin,money:537,task,unknown:['原档扩展']}
  records.set(saveKey,JSON.stringify(old))
  records.set('other',JSON.stringify(old))
  const migrated=await import('../store.js?legacy-companion')
  assert.equal(migrated.getState().pin,null)
  assert.deepEqual(saved(),{...old,pin:null})
  assert.deepEqual(JSON.parse(records.get('other')),old)
  for(const [n,p] of [{...pin,name:'地铁出口'},{...pin,scope:'map'},{kind:'pin',name:pin.name,pos:pin.pos}].entries()){
    records.set(saveKey,JSON.stringify({...old,pin:p}))
    const page=await import('../store.js?legacy-manual-'+n)
    assert.equal(page.getState().pin.name,p.name)
    assert.deepEqual(saved().pin,p)
  }
  records.set(saveKey,JSON.stringify(old))
  storage.setItem=()=>{throw Error('read only')}
  const readonly=await import('../store.js?legacy-companion-readonly')
  assert.equal(readonly.getState().pin,null)
  assert.equal(readonly.getState().money,old.money)
})
