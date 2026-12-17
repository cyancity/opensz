import {validState} from '../../sz3/social/roomRules.js'

// Only on the roof, use the previously empty v1 gesture slots. Five distinct
// requests (18..22), their replies (23..27), decline (28) and release (29).
// A chat phrase, a wave, a pose, a roster entry or silence NEVER grants a shot.
const REQUEST=18,ANSWER=23,DECLINE=28,END=29
const duration=15000,settle=720
// An explicit invitation or answer is refreshed on the normal presence
// channel every 240 ms. A delayed cancellation may never extend this lease.
const lease=900
const invited=n=>Number.isInteger(n)&&n>=REQUEST&&n<ANSWER
const reserved=n=>Number.isInteger(n)&&n>=REQUEST&&n<=END
const neutral=n=>Number.isInteger(n)&&n>=0&&n<REQUEST
const reasons={
  solo:'约一位朋友到天台，就能使用双人支架。',
  crowded:'双人合影仅限房内两位在线的朋友。',
  away:'请和朋友都来到公共观景天台。',
  distant:'和朋友站到 4.5 米以内再邀请。',
  overlap:'两人位置重叠了，请先错开一步。',
  reset:'等双方放下相机信号，再发起一次。',
  wait:'正在确认同伴到场。',
}
function candidate(room,frames,walk){
  if(room?.stage!=='live'||!room.id||!Array.isArray(room.people))return 'solo'
  const {people,id}=room
  if(people.length>2)return 'crowded'
  if(people.length!==2||!people.every(p=>p?.online===true)||!people.some(p=>p.id===id))return 'solo'
  const other=people.find(p=>p.id!==id)
  if(!Number.isSafeInteger(other?.id)||other.id<1||!Array.isArray(frames)||frames.length!==1)return 'away'
  const peer=frames[0],s=peer?.state
  if(peer?.id!==other.id||peer.online===false||s?.scene!=='roof'||!validState(s)||s.car||
    !Number.isFinite(walk?.x)||!Number.isFinite(walk?.z)||Math.abs(s.y)>.24)return 'away'
  const distance=Math.hypot(s.x-walk.x,s.z-walk.z)
  if(distance<.72)return 'overlap'
  if(distance>4.5)return 'distant'
  // A fresh roster array (including reconnection with the same numeric id)
  // invalidates everything. No name, key, invitation or chat is retained.
  return {roster:people,id:other.id,state:s,received:peer.receivedAt}
}

export function makePermit(now=()=>performance.now()){
  let phase='idle',peer=null,last=null,stable=-1,ticket=0,until=0,signal=0
  let notice='',sent=false,eligible=false,why='solo',epoch=0,seen=-Infinity
  const nextUse=Array(5).fill(0)
  const listeners=new Set()
  let snapshot=Object.freeze({phase,ticket,seconds:0,eligible,notice,reason:reasons.solo})
  function notify(){
    const seconds=phase==='idle'?0:Math.max(0,Math.ceil((until-now())/1000))
    const reason=eligible?'':reasons[why]||reasons.wait
    if(phase===snapshot.phase&&seconds===snapshot.seconds&&eligible===snapshot.eligible&&
      ticket===snapshot.ticket&&notice===snapshot.notice&&reason===snapshot.reason)return
    snapshot=Object.freeze({phase,ticket,seconds,eligible,notice,reason})
    for(const cb of listeners)cb()
  }
  function begin(name,code){
    phase=name
    signal=code
    until=now()+duration
    ticket=++epoch
    eligible=sent=false
    notice=''
    stable=-1
  }
  function clear(note='',code=0){
    phase='idle'
    ticket=0
    signal=code
    until=code?now()+settle:0
    eligible=sent=false
    stable=-1
    why='wait'
    notice=note
  }
  function reset(note=''){
    clear(note)
    last=peer=null
    seen=-Infinity
    why='solo'
    notify()
  }
  function currentSignal(who){
    const received=who?.received
    return Number.isFinite(received)&&received<=now()&&now()-received<lease
  }
  function expire(){
    if(phase!=='idle'&&now()>=until){
      clear('这次合影已超时，需要重新邀请。',END)
      notify()
    }
    if((phase==='incoming'||phase==='joined'||phase==='ready')&&!currentSignal(peer)){
      clear('没有收到新的合影确认，请重新邀请。',END)
      notify()
    }
    if(phase==='idle'&&now()>=until)signal=0
  }
  function observe(room,frames,walk){
    expire()
    if(phase!=='idle'&&now()-seen>1200)clear('取景中断，请重新邀请。',END)
    const result=candidate(room,frames,walk)
    const who=typeof result==='string'?null:result
    if(!who||peer?.id!==who.id||peer?.roster!==who.roster){
      if(phase!=='idle')clear('同行或站位变了，这次合影已取消。')
      else if(peer)clear()
      peer=who
      last=null;stable=-1
    }
    seen=now()
    if(!who){why=result;eligible=false;notify();return}
    peer=who
    const current=peer.state.gesture
    const edge=neutral(last)&&!neutral(current)
    if(phase==='idle'){
      if(!signal&&edge&&invited(current)&&currentSignal(peer)&&stable>=0&&now()-stable>=130){
        begin('incoming',current)
        signal=0
      }else if(!signal&&neutral(current)){
        if(stable<0)stable=now()
        eligible=now()-stable>=130&&nextUse.some(end=>end<=now())
        why='wait'
      }else{
        stable=-1;eligible=false;why='reset'
      }
    }else if(phase==='asking'){
      if(current===DECLINE)clear('对方这次想留在镜头外。',END)
      else if(current===END)clear('这次合影已取消。')
      else if(edge&&sent&&current===signal+5&&currentSignal(peer))phase='ready'
      else if(!neutral(current))clear('请求碰在一起了，请稍后由一人发起。',END)
    }else if(phase==='ready'){
      if(current!==signal+5)clear('对方已撤回或离开，这次合影已取消。',END)
    }else if(phase==='incoming'||phase==='joined'){
      const required=phase==='incoming'?last:signal-5
      if(!invited(required)||current!==required)clear('这次邀请已结束。')
    }
    last=current
    notify()
  }
  function fresh(){
    expire()
    return !!peer&&now()-seen<=450
  }
  function invite(){
    if(!fresh()||!eligible||phase!=='idle'||!neutral(last))return false
    const index=nextUse.findIndex(t=>t<=now())
    if(index<0)return false
    nextUse[index]=now()+duration+5000
    begin('asking',REQUEST+index)
    notify()
    return true
  }
  function allow(token){
    if(!fresh()||phase!=='incoming'||ticket!==token||!invited(last))return false
    phase='joined'
    signal=last+5
    notify()
    return true
  }
  function cancel(token){
    if(!token||ticket!==token||phase==='idle')return false
    const refused=phase==='incoming'
    clear(refused?'已拒绝，这次不会入镜。':'已取消这次合影。',refused?DECLINE:END)
    notify()
    return true
  }
  function approved(token){
    if(!fresh()||phase!=='ready'||!token||ticket!==token||last!==signal+5)return null
    return peer.state
  }
  function consume(token){
    if(!approved(token))return false
    clear('已完成本次快门，再拍需重新邀请。',END)
    notify()
    return true
  }
  function outgoing(frame){
    if(frame?.scene!=='roof'||!fresh()||!reserved(signal))return frame
    sent=true
    return {...frame,gesture:signal}
  }
  return {observe,invite,allow,cancel,approved,consume,outgoing,reset,
    getState:()=>snapshot,subscribe(fn){listeners.add(fn);return ()=>listeners.delete(fn)}}
}

export const permit=makePermit()
export const signalRoof=frame=>permit.outgoing(frame)
let active=false
export const setRoofView=value=>{active=!!value}
export const hideRoofPeers=()=>active
