import {test,after} from 'node:test'
import assert from 'node:assert/strict'
import {assessOffense,isRestricted} from '../order/law.js'
import {idleIncome} from '../life/economy.js'
import {LOC_MAP} from '../locations.js'

const win=new EventTarget(),doc=new EventTarget()
function install(key,value){
  const was=Object.getOwnPropertyDescriptor(globalThis,key)
  Object.defineProperty(globalThis,key,{configurable:true,value})
  after(()=>{
    if(was)Object.defineProperty(globalThis,key,was)
    else delete globalThis[key]
  })
}
install('window',win)
install('document',doc)
const page=type=>win.dispatchEvent(new Event(type))
function hide(hidden){
  doc.hidden=hidden
  doc.dispatchEvent(new Event('visibilitychange'))
}
const {afterPlayTime,isPaused}=await import('./pause.js')
const {bindPauseFrames}=await import('./pauseFrames.js')
const {touch,lockRun}=await import('../touch/input.js')
const {bindDriveInput,keys,wasPressed}=await import('../../drive/input.js')

test('页面隐藏与 BFCache 交错只暂停一次，恢复原帧循环、镜头时间与干净的输入',t=>{
  let now=5000
  t.mock.method(performance,'now',()=>now)
  const changes=[]
  const state={
    frameloop:'demand',internal:{frames:2},clock:{elapsedTime:83.25,oldTime:now},
    setFrameloop(mode){
      changes.push(mode)
      state.frameloop=mode
      state.clock.elapsedTime=0
      if(mode!=='never')state.clock.oldTime=performance.now()
    },
    invalidate(){state.internal.frames=1},
  }
  const cleanup=bindPauseFrames(()=>state)
  const unbind=bindDriveInput(win)
  const down=code=>win.dispatchEvent(Object.assign(new Event('keydown'),{code}))
  page('blur')
  assert.equal(isPaused(),false)
  down('KeyW')
  down('KeyF')
  lockRun(true)
  assert.ok(keys.throttle&&touch.y)
  hide(true)
  assert.equal(state.internal.frames,0)
  assert.equal(state.clock.elapsedTime,83.25)
  assert.ok(!keys.throttle&&!touch.y&&!wasPressed('KeyF'))
  now+=60000
  page('pagehide')
  hide(false)
  page('focus')
  down('KeyD')
  assert.deepEqual(changes,['never'])
  now+=60000
  page('pageshow')
  page('pageshow')
  assert.equal(keys.right,false)
  assert.equal(state.clock.elapsedTime,83.25)
  assert.equal(state.internal.frames,1)
  now+=16
  assert.equal(now-state.clock.oldTime,16)
  assert.deepEqual(changes,['never','demand'])
  cleanup()
  hide(true)
  assert.equal(state.frameloop,'demand')
  state.frameloop='always'
  const dispose=bindPauseFrames(()=>state)
  assert.equal(state.frameloop,'never')
  dispose()
  assert.equal(state.frameloop,'always')
  assert.equal(state.clock.elapsedTime,83.25)
  hide(false)
  unbind()
})

test('乘车与练习按前台毫秒结算一次，可在后台创建、取消和多次挂起',t=>{
  let now=0
  t.mock.method(performance,'now',()=>now)
  t.mock.timers.enable({apis:['setTimeout']})
  function tick(ms){now+=ms;t.mock.timers.tick(ms)}
  const fired=[]
  afterPlayTime(()=>fired.push('ride'),4200)
  tick(3500)
  page('pagehide')
  tick(60000)
  const cancel=afterPlayTime(()=>fired.push('stale'),1)
  afterPlayTime(()=>fired.push('work'),700)
  cancel()
  hide(true)
  page('pageshow')
  tick(60000)
  hide(false)
  tick(400)
  hide(true)
  hide(true)
  tick(80000)
  hide(false)
  tick(299)
  assert.deepEqual(fired,[])
  tick(1)
  page('pagehide')
  page('pageshow')
  tick(80000)
  assert.deepEqual(fired.sort(),['ride','work'])
})

test('长时间后台不跳日、不成交，处罚和离线托管仍按真实时间计算',async t=>{
  let now=0,wall=1_800_000_000_000
  t.mock.method(performance,'now',()=>now)
  t.mock.method(Date,'now',()=>wall)
  t.mock.timers.enable({apis:['setTimeout']})
  const data=new Map()
  install('localStorage',{getItem:k=>data.get(k),setItem:(k,v)=>data.set(k,v)})
  const {set,sz,act,getState:s,update,startJob,takeDelivery,saveNow}=await import('../store.js')
  assert.ok(act({type:'idle'}))
  assert.ok(act({type:'accept',id:'welcome'}))
  assert.ok(act({type:'answer',id:'welcome',index:0,choice:1}))
  for(let i=0;i<3;i++)set({law:assessOffense(s(),'pedestrian').law})
  assert.ok(isRestricted(s()))
  const {money,minute,day,idle}=s()
  const remaining=s().task.until-wall-1000
  wall+=1000
  now+=1000
  hide(true)
  now+=40000
  wall+=7200000
  update(7200)
  assert.equal(act({type:'finishStep'}),false)
  assert.equal(s().task.index,0)
  assert.equal(isRestricted(s()),false)
  assert.equal(idleIncome(s(),wall),24)
  hide(false)
  update(7200)
  assert.deepEqual([s().money,s().minute,s().day,s().idle],[money,minute,day,idle])
  assert.equal(s().task.until-wall,remaining)
  wall+=remaining
  update(.016)
  assert.equal(s().task.index,1)
  set({task:null})
  startJob('job_expo')
  now+=2500
  const work=s().job.endsAt-now
  page('pagehide')
  now+=86400000
  wall+=86400000
  update(86400)
  page('pageshow')
  update(86400)
  assert.equal(s().money,money)
  assert.equal(s().job.endsAt-now,work)
  now+=work
  update(.016)
  update(.016)
  assert.equal(s().money,money+LOC_MAP.job_expo.pay)
  takeDelivery()
  const order=s().delivery,balance=s().money
  sz.pos=[order.pos[0]+10,order.pos[1]]
  const left=order.deadlineAt-now
  hide(true)
  now+=left+10000
  update(60)
  hide(false)
  update(60)
  assert.equal(s().delivery.deadlineAt-now,left)
  assert.equal(s().money,balance)
  sz.pos=[...order.pos]
  update(.016)
  assert.equal(s().money,balance+order.reward)
  assert.equal(s().day,day)
  // 另一页已推进到下一环节，不能把冻结时的未完成步骤写回来。
  set({task:{id:'welcome',index:0,started:wall,until:wall+4000}})
  hide(true)
  wall+=60000
  const next={id:'welcome',index:1,started:wall,until:0}
  set({task:next})
  hide(false)
  update(60)
  assert.equal(s().task,next)
  assert.equal(s().money,balance+order.reward)
  saveNow()
})
