// 福田与天台共用一份角色档。实时位置不触发 React 重绘。
import { useSyncExternalStore } from 'react'
import { LOC_MAP, DELIVERY_DESTS, SPAWN } from './locations.js'
import {normalizeAppearance} from './avatar/appearance.js'
import {validPin} from './geo/mapView.js'
import {SCENE_BOUNDS} from './geo/scale.js'
import { saveKey } from './life/profiles.js'
import { stopById, taskStep, stepDistance, TASK_RANGE } from './life/contracts.js'
import { initialLife, restoreLife, transact, levelOf, moneyChange, reward } from './life/economy.js'
import { streetTerrain as walkable, XMIN, XMAX, ZMIN, ZMAX } from '../maps/streetGrid.js'
import { drive } from '../drive/store.js'
import { restoreLaw,isRestricted,mergeLaw } from './order/law.js'
import { isPaused,onPauseChange,afterPlayTime } from './screen/pause.js'

export { isPaused,onPauseChange,afterPlayTime }

const clamp=(v,a,b)=>Math.max(a,Math.min(b,v))
const query=new URLSearchParams(globalThis.location?.search)
const landing=stopById(query.get('stop'))
export const sz={
  pos:[...SPAWN], yaw:0, running:false, startYaw:null, viewYaw:null, travelYaw:null,
}
const fresh=()=>({
  ...initialLife(), law:restoreLaw(null), money:200,hp:100,satiety:90,stamina:100,mood:80,cloth:'#4fd2d9',minute:480,day:1,
  cafePassDay:0,job:null,delivery:null,panel:null,near:null,receipt:null,toast:null,
  appearance:normalizeAppearance(),camMode:'third',portrait:false,saveError:false,route:null,ride:null,pin:null,
})

// The old companion button was the only source of this exact four-field
// shape and fixed label. Do not infer ownership from a coordinate or a name
// alone. New ordinary map pins have an explicit scope, even with this label.
function expiredPin(pin){
  return pin?.scope==='companion'||(pin?.name==='碰面地点'&&
    Object.keys(pin).sort().join()==='kind,name,pos,raw'&&validPin(pin,SCENE_BOUNDS)&&
    validPin({kind:'pin',pos:pin.raw},SCENE_BOUNDS))
}

function load(){
  const s=fresh()
  try {
    const saved=localStorage.getItem(saveKey)
    const raw=JSON.parse(saved||'null')
    if(raw){
      Object.assign(s,restoreLife(raw))
      s.law=restoreLaw(raw)
      s.appearance=normalizeAppearance(raw.appearance)
      if(expiredPin(raw.pin)){
        // Scrub only this field, and only in the version we actually read.
        try{
          if(localStorage.getItem(saveKey)===saved)localStorage.setItem(saveKey,JSON.stringify({...raw,pin:null}))
        }catch{ /* Read-only storage must never restore the old point either. */ }
      }else if(validPin(raw.pin,SCENE_BOUNDS)){
        const pinned=raw.pin
        s.pin={kind:'pin',scope:'map',pos:pinned.pos, name:String(pinned.name||'我的标记').slice(0,36)}
        if(validPin({kind:'pin',pos:pinned.raw},SCENE_BOUNDS))s.pin.raw=pinned.raw
      }
      for(const k of ['hp','satiety','stamina','mood'])if(Number.isFinite(raw[k]))s[k]=clamp(raw[k],0,100)
      // 保留午夜前最后一帧的合法小数，仅对越界的旧档使用原兜底值。
      if(Number.isFinite(raw.minute))s.minute=raw.minute<1440?Math.max(0,raw.minute):1439.99
      for(const k of ['money','day','cafePassDay'])if(Number.isSafeInteger(raw[k])&&raw[k]>=0)s[k]=raw[k]
      if(/^#[\da-f]{6}$/i.test(raw.cloth))s.cloth=raw.cloth
      if(raw.spawnV===3 && Array.isArray(raw.pos)){
        const [x,z]=raw.pos
        if(Number.isFinite(x)&&Number.isFinite(z)&&x>XMIN&&x<XMAX&&z>ZMIN&&z<ZMAX&&walkable(x,z))sz.pos=[x,z]
        if(Number.isFinite(raw.viewYaw))sz.startYaw=raw.viewYaw
      }
    }
  }catch{ /* 损坏或不可用的旧档不影响进入游戏 */ }
  if(landing && query.get('map')==='sz'){
    const url=new URL(location.href)
    url.searchParams.delete('stop')
    url.searchParams.delete('view')
    history.replaceState(null,'',url)
    s.pin=null;sz.pos=[...landing.pos];sz.startYaw=landing.yaw;sz.startPitch=landing.pitch
    if(query.get('view')==='first'||landing.id==='wongtee')s.camMode='first'
    if(query.get('view')==='overlook')s.camMode='overlook'
  }
  if(query.get('perf')==='1' && query.has('lookshot'))s.camMode='first'
  sz.yaw=(sz.startYaw??-1.05)+Math.PI
  return s
}
let state=load(), timer=null, dirty=false, lastWrite=null
let savedBalance=state.money,savedLedger=state.ledger
const listeners=new Set()
const notify=()=>listeners.forEach(f=>f())
export const getState=()=>state
const subscribe=f=>{listeners.add(f);return ()=>listeners.delete(f)}
export function useSz(){return useSyncExternalStore(subscribe,getState)}
export function onPinReplaced(pin,release){
  if(state.pin!==pin){release();return}
  const stop=subscribe(()=>{
    if(state.pin===pin)return
    stop()
    release()
  })
}
let toastId=0
const message=text=>({id:++toastId,text})
const transient=new Set(['job','delivery','near','toast','panel','camMode','portrait','route','ride','receipt','saveError'])
// storage 异步送达。后台页可能在收到事件前就结账、再次记分或自动保存。
export function syncLaw(){
  let other
  try{
    const stored=localStorage.getItem(saveKey)
    if(stored&&stored!==lastWrite)other=JSON.parse(stored)
  }catch{ /* 存储不可用或旧档损坏时，继续使用本页记录 */ }
  const law=mergeLaw(state.law,other)
  // 同步尚未送达的罚款，防止旧页自动保存把扣款前的余额写回。
  // 本页刚刚结算、尚未落盘的交易不能被上一份余额覆盖。
  if(other?.law&&other.law.lockedUntil>=law.lockedUntil&&Number.isSafeInteger(other.money)&&other.money>=0&&
    state.ledger===savedLedger&&state.money===savedBalance&&
    (law!==state.law||isRestricted(state))&&other.money!==state.money){
    const {spent,earned,ledger}=restoreLife(other)
    state={...state,law,money:other.money,spent,earned,ledger}
    savedBalance=state.money;savedLedger=ledger
    notify()
  }else if(law!==state.law){state={...state,law};notify()}
}
export function saveNow(){
  clearTimeout(timer);timer=null
  try{
    syncLaw()
    const snapshot={spawnV:3,pos:sz.pos,viewYaw:sz.viewYaw??sz.startYaw}
    for(const key of Object.keys(state))if(!transient.has(key))snapshot[key]=state[key]
    if(snapshot.pin?.scope==='companion')snapshot.pin=null
    const json=JSON.stringify(snapshot)
    localStorage.setItem(saveKey,json)
    lastWrite=json
    savedBalance=state.money;savedLedger=state.ledger
    dirty=false
  }catch{
    if(!state.saveError){state={...state,saveError:true};notify()}
  }
}
let clockSeconds=0,activitySeconds=0
export function set(patch){
  // 睡眠、回家休息或重新定位时钟时，旧时间点未结算的帧不能带到新时间点。
  if(('minute' in patch&&patch.minute!==state.minute)||('day' in patch&&patch.day!==state.day)){
    clockSeconds=activitySeconds=0
  }
  const old=state.pin
  if(old?.scope==='companion'&&'pin' in patch&&patch.pin!==old){
    // Retire only journeys that still belong to this point. A pending ride
    // checks object identity before charging or starting its final walk.
    if(state.route?.target===old)patch={route:null,...patch}
    if(state.ride?.target===old)patch={ride:null,...(state.panel==='ride'?{panel:null}:{}),...patch}
  }
  state={...state,...patch}
  dirty=true
  // 持续推进游戏时钟也要落盘。重要交易立即写入，跨场景和关闭时再兜底。
  if('pin' in patch||'appearance' in patch || 'hp' in patch || 'money' in patch || 'task' in patch || 'layout' in patch || 'idle' in patch || 'offer' in patch || 'licensed' in patch || 'carId' in patch)saveNow()
  else if(!timer)timer=setTimeout(saveNow,1000)
  notify()
}
let resumedAt=null
if(typeof window!=='undefined'){
  // HUD 和交易校验继续使用原有的两套时间戳。只顺延本页仍在处理的工作，
  // 不能复活其他页面已结束的委托，也不移动驾驶限制、托管或项目福利的时间。
  let frozen
  onPauseChange(stop=>{
    const now=performance.now(),wall=Date.now()
    const {job,delivery,task}=state
    if(stop){
      frozen={now,wall,job,delivery,task}
      sz.running=false
      return
    }
    resumedAt=now
    const patch={}
    if(job&&job===frozen.job)patch.job={...job,endsAt:job.endsAt+(now-frozen.now)}
    if(delivery&&delivery===frozen.delivery)patch.delivery={...delivery,deadlineAt:delivery.deadlineAt+(now-frozen.now)}
    if(task?.until&&task===frozen.task)patch.task={...task,until:task.until+(wall-frozen.wall)}
    frozen=null
    if(Object.keys(patch).length){
      state={...state,...patch}
      notify()
    }
  })
  const flush=()=>{if(dirty)saveNow()}
  window.addEventListener('pagehide',flush)
  window.addEventListener('pageshow',syncLaw)
  document.addEventListener('visibilitychange',()=>{if(document.hidden)flush();else syncLaw()})
  // 另一个窗口有新交易或处罚时，同步同一角色的记录，保留本窗口的镜头与交互。
  window.addEventListener('storage',e=>{
    if(e.key!==saveKey||!e.newValue)return
    try{
      if(e.storageArea&&e.storageArea!==localStorage)return
      const delivered=JSON.parse(e.newValue)
      const current=localStorage.getItem(saveKey)
      // 较早的事件可能在本页下一笔交易之后才到。钱包只接受同槽的当前版本。
      const raw=current&&current!==e.newValue?JSON.parse(current):delivered
      const law=mergeLaw(mergeLaw(state.law,delivered),raw)
      // 两页同时读后写，旧页可能最后落盘。只修复仍是当前版本的短禁令；
      // 对方收到相同截止时间后不再回写。已过期和其他角色不在这里处理。
      if(law.lockedUntil>(raw?.law?.lockedUntil??0)&&law.lockedUntil>0&&current===e.newValue){
        if(law!==state.law){state={...state,law};notify()}
        saveNow()
        return
      }
      if(!Number.isSafeInteger(raw.money)||raw.money<0){
        if(law!==state.law){state={...state,law};notify()}
        return
      }
      const life=restoreLife(raw)
      if(state.task?.id===life.task?.id && state.task?.index===life.task?.index && state.task?.until)life.task=state.task
      state={...state,...life,law,money:raw.money,cafePassDay:raw.cafePassDay,cloth:raw.cloth,appearance:normalizeAppearance(raw.appearance)}
      savedBalance=state.money;savedLedger=state.ledger
      notify()
    }catch{ /* 无效外部存档 */ }
  })
}
export function toast(text){set({toast:message(text)})}

export function act(action){
  if(isPaused()&&(action.type==='answer'||action.type==='finishStep'))return false
  syncLaw()
  if(action.type==='answer' && drive.mode==='drive'){toast('请先靠边停车，安全下车后再回答');return false}
  const result=transact(state,action,Date.now(),sz.pos)
  const next=result.patch?.xp
  const gained=next && levelOf(next)>levelOf(state.xp)
  if(result.ok && result.patch && 'task' in result.patch)result.patch.route=null
  const suffix=gained?' · 升至 Lv.'+levelOf(next):''
  set({...result.patch,toast:message(result.message+suffix)})
  return result.ok
}
export function atStep(){
  const step=taskStep(state)
  return step && stepDistance(step,sz.pos)<TASK_RANGE
}
export function addMoney(n,label='脚本结算'){
  set(moneyChange(state,Math.max(-state.money,Math.round(n)),label))
}
export function foodHealing(good,hp){
  return good.satiety>0 ? Math.max(0,Math.min(100-hp,Math.ceil(good.satiety*.5))) : 0
}
export function buy(locId,item,takeaway=false){
  syncLaw()
  const good=LOC_MAP[locId]?.goods?.find(g=>g.id===item.id)
  if(!good)return false
  if(state.money<good.price){toast('余额不足');return false}
  const patch=moneyChange(state,-good.price,good.name)
  for(const k of ['satiety','stamina','mood'])if(good[k])patch[k]=clamp(state[k]+good[k],0,100)
  const healed=foodHealing(good,state.hp)
  if(healed)patch.hp=state.hp+healed
  if(good.cloth)patch.cloth=good.cloth
  set({...patch,toast:takeaway?null:message((good.satiety>0?'已食用':'已购买')+good.name+' · −¥'+good.price+(healed?' · 生命 +'+healed:''))})
  return true
}
const busy=()=>state.task||state.job||state.delivery
export function startJob(locId){
  if(isPaused())return
  const loc=LOC_MAP[locId]
  if(!loc?.pay)return
  if(busy()){toast('请先完成当前工作');return}
  if(state.stamina<loc.staminaCost){toast('体力不足，先吃饭或睡一觉');return}
  const dur=loc.duration
  set({job:{locId,endsAt:performance.now()+dur*1000,dur},panel:null,route:null})
}
export function takeDelivery(){
  if(isPaused())return
  if(busy()){toast('请先完成当前工作');return}
  const dest=DELIVERY_DESTS[Math.floor(Math.random()*DELIVERY_DESTS.length)]
  const dist=stepDistance(dest,sz.pos)
  const price=6+Math.ceil(dist/65)
  const limitSec=Math.round(dist*1.45+60)
  set({delivery:{...dest,reward:price,deadlineAt:performance.now()+limitSec*1000,limitSec},panel:null,route:null})
  toast('已取餐 · 送往'+dest.name)
}
export function cancelDelivery(){set({delivery:null,route:null})}
// 任务场景收工：沿用原结算，场景表现好可带少量奖励。
export function finishJob(result={}){
  const job=state.job,loc=job&&LOC_MAP[job.locId]
  if(!loc)return
  const bonus=Math.max(0,Math.min(Math.round(loc.pay*.5),Math.round(result.bonus||0)))
  set({...reward(state,loc.pay+bonus,20,loc.name),job:null,
    stamina:clamp(state.stamina-loc.staminaCost,0,100),mood:clamp(state.mood-loc.moodCost+(bonus?3:0),0,100),
    toast:message('下班 · 工资 +¥'+loc.pay+(bonus?' · 表现奖 +¥'+bonus:'')+' · +20 XP')})
}
export function quitJob(){
  if(state.job)set({job:null,toast:message('已离开工位 · 本次不结算')})
}
export function finishDelivery(result={}){
  const d=state.delivery
  if(!d)return
  const tip=Math.max(0,Math.min(5,Math.round(result.bonus||0)))
  set({...reward(state,d.reward+tip,28,'配送 · '+d.name),delivery:null,route:null,
    toast:message('送达 · +¥'+d.reward+(tip?' · 小费 +¥'+tip:'')+' · +28 XP')})
}

export function sleep(){
  syncLaw()
  const loc=LOC_MAP.home_apt
  if(state.money<loc.rent){toast('余额不足，先到便民店补给');return}
  set({...moneyChange(state,-loc.rent,'青年公寓 · 一晚'),minute:480,day:state.day+1,stamina:100,hp:100,
    satiety:clamp(state.satiety-25,0,100),mood:clamp(state.mood+15,0,100),panel:null})
  toast('早上 8 点 · 体力已恢复')
}
export function hasCafePass(){return state.cafePassDay===state.day}
export function buyCafeCoffee(takeaway=false){
  syncLaw()
  const coffee=LOC_MAP.cafe.coffee
  if(state.money<coffee.price){toast('余额不足');return false}
  set({...moneyChange(state,-coffee.price,'天台手冲咖啡'),mood:clamp(state.mood+coffee.mood,0,100),
    satiety:clamp(state.satiety+coffee.satiety,0,100),cafePassDay:state.day})
  if(!takeaway)toast('手冲咖啡已出杯 · 今日可入座')
  return true
}

// 06:00–18:00 和 18:00–次日 06:00 各 30 分钟，订单、维修用独立计时。
export const CITY_MINUTES_PER_SECOND=1440/3600
const clockEpsilon=1e-9
export function update(dt,elapsed=dt){
  if(isPaused())return
  const now=performance.now()
  if(resumedAt!=null){
    const visible=Math.max(0,now-resumedAt)/1000
    dt=Math.min(dt,visible)
    elapsed=Math.min(elapsed,visible)
    resumedAt=null
  }
  if(Number.isFinite(elapsed)&&elapsed>0){
    clockSeconds+=elapsed
    if(Number.isFinite(dt)&&dt>0)activitySeconds+=dt
  }
  // 通常每半秒发布一次。帧长不整除半秒时，跨整分钟的这一帧也要及时发布。
  const next=state.minute+clockSeconds*CITY_MINUTES_PER_SECOND
  if(clockSeconds>=.5-clockEpsilon||(clockSeconds>0&&next+clockEpsilon>=Math.floor(state.minute)+1)){
    const t=activitySeconds
    clockSeconds=activitySeconds=0
    // 只消除加法累积在整数边界的浮点误差，跨午夜前保留真实的分钟小数。
    const whole=Math.round(next)
    const time=Math.abs(next-whole)<=clockEpsilon?whole:next
    const hungry=state.satiety<=0
    // 通勤步行可恢复，跑步只缓慢消耗，保留基础接单体力。
    const change=sz.running?(state.stamina>22?-.23:0):hungry?.18:1.35
    set({minute:time%1440,day:state.day+Math.floor(time/1440),
      stamina:clamp(state.stamina+change*t,0,100),satiety:clamp(state.satiety-.11*t,0,100),
      mood:clamp(state.mood-.012*t,0,100)})
  }
  if(state.task?.until && Date.now()>=state.task.until)act({type:'finishStep'})
  if(state.job&&now>=state.job.endsAt){
    const loc=LOC_MAP[state.job.locId]
    set({...reward(state,loc.pay,20,loc.name),job:null,
      stamina:clamp(state.stamina-loc.staminaCost,0,100),mood:clamp(state.mood-loc.moodCost,0,100),
      toast:message('下班 · 工资 +¥'+loc.pay+' · +20 XP')})
  }
  const d=state.delivery
  if(d){
    if(now>=d.deadlineAt&&!d.arrived){
      set({delivery:null,route:null,mood:clamp(state.mood-8,0,100),toast:message('配送超时 · 订单已取消')})
    }else if(stepDistance(d,sz.pos)<3.5){
      // 有送达场景时只标记到达，交接由场景完成后 finishDelivery 结算。
      if(d.scene){if(!d.arrived)set({delivery:{...d,arrived:true}})}
      else set({...reward(state,d.reward,28,'配送 · '+d.name),delivery:null,route:null,toast:message('送达 · +¥'+d.reward+' · +28 XP')})
    }
  }
}
export function fmtTime(minute){
  const h=Math.floor(minute/60),m=Math.floor(minute%60)
  return String(h).padStart(2,'0')+':'+String(m).padStart(2,'0')
}
