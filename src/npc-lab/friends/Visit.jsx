import React,{useLayoutEffect,useRef,useState,useSyncExternalStore} from 'react'
import {activeVisit,endVisit,greetLocal,localFriend,meetResident,residentPlan} from './visit.js'
import {cardVersion,hasResidentCard,notebook} from './book.js'
import {fmtTime,getState,sz,toast,useSz} from '../../sz3/store.js'
import {markPlace} from '../../sz3/life/navigation.js'

function subscribe(change){
  window.addEventListener('sz-visit-change',change)
  return ()=>window.removeEventListener('sz-visit-change',change)
}

const resultText={
  declined:'这次不方便，下次再约吧。',
  unclear:'对方没有明确答应，本次不会赴约。',
  failed:'没收到答复。请核对服务和额度，重新邀请可能再次计费。',
  setup:'请先绑定自己的 API Key。',
  stranger:'请先向身边的街坊交换游戏名片。',
  cancelled:'邀请已取消，已发出的请求仍可能计费。',
  unavailable:'街区还未就绪。回到街上再试，本次没有发出请求。',
  unsuitable:'这里暂时无法碰面。步行到宽敞的人行道再试，本次没有发出请求。',
  occupied:'已有好友正在赴约或等你。本次没有发出新请求。',
  nearby:'好友已经在附近，本次没有发出请求。',
  offShift:'这个时段已结束，可以下次再来。',
  tooFar:'走到常去地点附近再试。',
  conflict:'同号的街坊正在附近，名片不匹配。本次没有发出请求。',
}

const weekday=day=>'周'+'一二三四五六日'[(day-1)%7]
const useGameClock=typeof document==='undefined'?getState:useSz
function timeRange({offset,start,end,until},day){
  const when=n=>['昨天','今天','明天'][n+1]??(n+' 天后（'+weekday(day+n)+'）')
  return when(offset)+' '+fmtTime(start)+'–'+(until===offset?'':when(until)+' ')+fmtTime(end)
}

function Routine({id,canMeet,busy,onClose}){
  const clock=useGameClock()
  const [version]=useState(()=>cardVersion(notebook,id))
  const [replace,setReplace]=useState(null)
  const [notice,setNotice]=useState('')
  const plan=residentPlan(id,clock,sz.pos)
  if(!plan||plan.version!==version)return null
  const {place,current,next,inRange}=plan
  const replacing=replace&&replace.pin===clock.pin&&replace.route===clock.route
  function locate(){
    const {pin,route}=getState()
    if(!hasResidentCard(notebook,id)||cardVersion(notebook,id)!==version)return
    if((pin||route)&&(!replace||replace.pin!==pin||replace.route!==route)){
      setReplace({pin,route})
      return
    }
    if(markPlace(plan.pos,place)){
      toast('已标记'+place+' · 打开地图可选择带路')
      onClose()
    }
  }
  function meet(){
    const status=meetResident({id,version,clock:getState(),position:sz.pos})
    if(status==='started')onClose()
    else setNotice(resultText[status])
  }
  return <section aria-label="常驻街坊作息">
    <p><strong>{place}</strong> · 游戏时间 {weekday(clock.day)} {fmtTime(clock.minute)}</p>
    {current&&<p>当前时段 · {timeRange(current,clock.day)}</p>}
    {next&&<p>下次时段 · {timeRange(next,clock.day)}</p>}
    <p>地图只标常去地点。{canMeet&&(current&&inRange?
      '你已到附近，可在宽敞的人行道上免费碰面。':'在作息时段走到附近，打开「约见」可免费碰面。')}</p>
    {replacing&&<p>替换地图标记会停止原来的带路。</p>}
    <div className="szd-actions">
      {replacing&&<button type="button" onClick={()=>setReplace(null)}>取消</button>}
      <button type="button" data-npc-invite="place" disabled={busy} onClick={locate}>
        {replacing?'确认替换':'标记常去地点'}
      </button>
      {canMeet&&current&&inRange&&<button type="button" className="szd-primary"
        data-npc-invite="meet" disabled={busy} onClick={meet}>在这里免费碰面</button>}
    </div>
    {notice&&<div role="status">{notice}</div>}
  </section>
}

export default function Visit({person,host,onConfirm,onSettings,onBack,onClose,busy,setBusy}){
  const [status,setStatus]=useState('')
  const visit=useSyncExternalStore(subscribe,activeVisit,()=>null)
  const here=visit?.id===person.id
  const [nearby,setNearby]=useState(()=>localFriend(person.id))
  useLayoutEffect(()=>{
    if(here||busy)return
    function check(){
      const info=localFriend(person.id)
      setNearby(last=>last?.hint===info?.hint?last:info)
    }
    check()
    const timer=setInterval(check,500)
    return ()=>clearInterval(timer)
  },[person.id,here,busy])
  const back=useRef(null)
  const active=useRef(false)
  useLayoutEffect(()=>{
    active.current=true
    // Enter cannot accidentally authorize a second, chargeable action.
    back.current?.focus({preventScroll:true})
    return ()=>{active.current=false}
  },[host,here,!!nearby])

  async function submit(){
    if(busy||!host||visit||nearby)return
    setStatus('')
    back.current?.focus({preventScroll:true})
    setBusy(true)
    try{
      const result=await onConfirm(true)
      if(active.current)setStatus(resultText[result]||'')
    }catch{
      if(active.current)setStatus(resultText.failed)
    }finally{
      if(active.current)setBusy(false)
    }
  }
  const routine=hasResidentCard(notebook,person.id)&&
    <Routine id={person.id} canMeet={!visit&&!nearby} busy={busy} onClose={onClose}/>
  if(here)return <section key="manage" className="szd-profile szd-visit" aria-label="管理约见">
    <h3>与{person.name}的约见</h3>
    <p>结束约见后，好友会离开街区。名片、聊天记录和回忆都会保留。</p>
    {routine}
    <div className="szd-actions">
      <button type="button" ref={back} onClick={onBack}>返回聊天</button>
      <button type="button" data-npc-invite="end"
        onClick={()=>{if(endVisit(visit))onBack()}}>结束约见</button>
    </div>
  </section>
  // Distinct roots prevent a pointer-down on a free greeting becoming a
  // pointer-up on paid confirmation when the resident leaves mid-tap.
  if(nearby&&!busy)return <section key="local" className="szd-profile szd-visit" aria-label="附近的好友">
    <h3>{person.name}就在这片街区</h3>
    <p>{nearby.hint}</p>
    <p>当面打招呼免费，无需 API Key。</p>
    {routine}
    <div className="szd-actions">
      <button type="button" ref={back} onClick={onBack}>返回聊天</button>
      <button type="button" className="szd-primary" data-npc-invite="local" onClick={()=>{
        if(greetLocal(person.id))onClose()
        else {setNearby(null);setStatus('好友已经离开，本次没有发出邀请。')}
      }}>{nearby.talk?'当面打招呼':'回到街上'}</button>
    </div>
  </section>
  return <section key="invite" className="szd-profile szd-visit" aria-label="邀请游戏好友">
    <h3>约{person.name}出来玩</h3>
    {routine}
    {routine&&<p><strong>AI 邀请到身边</strong></p>}
    {host?<p>确认后将向 <bdi>{host}</bdi> 发出一次 AI 请求，使用你的 API Key 和额度。对方可以婉拒。</p>:
      <p>交朋友和离线聊天无需密钥。AI 邀请需要绑定自己的 API Key，模型服务可能按用量收费。</p>}
    <p>只发送虚构角色资料与固定的游戏邀请，不发送聊天记录、共同回忆或你的位置。</p>
    {host&&<blockquote>现在愿意来我身边一起散步吗？</blockquote>}
    <div role="status">{busy?'正在等答复，退出会停止等待，已发出的请求仍可能计费。':
      visit?'请先到当前赴约好友的聊天页，点「约见」结束这次见面。':status}</div>
    <div className="szd-actions">
      <button ref={back} type="button" onClick={onBack}>{busy?'停止等待':'返回聊天'}</button>
      {host?<button type="button" className="szd-primary" data-npc-invite="confirm" disabled={busy||!!visit}
        onClick={submit}>确认邀请</button>:
        <button type="button" className="szd-primary" data-npc-invite="settings"
          onClick={onSettings}>设置 API Key</button>}
    </div>
  </section>
}
