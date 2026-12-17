import {useEffect,useState} from 'react'
import {wantsTouch} from '../touch/input.js'
import {drive} from '../../drive/store.js'
import {sz,set,getState,atStep} from '../store.js'
import {LOC_MAP} from '../locations.js'
import {resolveInteract} from '../movement/interactTarget.js'
import WorkStageUI from '../work/WorkStageUI.jsx'

export default function HudExtras({state,menu,hidden}){
  const {near,job,delivery,toast}=state
  // 只有当前消息能清空共享提示位。引导也可通过 store 判断占用状态。
  useEffect(()=>{
    if(!toast)return
    const timer=setTimeout(()=>{
      if(getState().toast===toast)set({toast:null})
    },5000)
    return ()=>clearTimeout(timer)
  },[toast])

  // 店门口有街坊更近时，E 会给街坊。这时收起「按 E · 店名」，免得提示和按键结果对不上。
  const [talkFirst,setTalkFirst]=useState(false)
  useEffect(()=>{
    if(!near){setTalkFirst(false);return}
    const check=()=>setTalkFirst(resolveInteract({state:getState(),pos:sz.pos,atStep:atStep()})?.kind==='talk')
    check()
    const timer=setInterval(check,200)
    return ()=>clearInterval(timer)
  },[near])

  // 打工进度 / 外卖倒计时（用 performance.now 计算）
  const now = performance.now()
  let jobPct = 0, jobLeft = 0
  if (job) {
    jobLeft = Math.max(0, (job.endsAt - now) / 1000)
    jobPct = Math.max(0, Math.min(100, (1 - (job.endsAt - now) / (job.dur * 1000)) * 100))
  }
  let dlLeft = 0
  if (delivery) dlLeft = Math.max(0, Math.ceil((delivery.deadlineAt - now) / 1000))
  const dlWarn = delivery && dlLeft <= 10

  return (
    <>
      <WorkStageUI/>
      <div className="szhud-hints" hidden={hidden}>
        {near && !talkFirst && !hidden && !menu.quiet && !sz.nearVehicle && !job && !atStep() && !state.route && drive.mode!=='drive' && (
          <button type="button" className="szhud-hint szhud-card" onClick={()=>set({panel:near})}>
            {wantsTouch()?'交互':'按 E'} · {LOC_MAP[near] ? LOC_MAP[near].name : ''}
          </button>
        )}
        {job && !job.scene && (
          <div className="szhud-job szhud-card">
            <div className="szhud-job-row">
              <span>打工中 · {LOC_MAP[job.locId] ? LOC_MAP[job.locId].name.split('·')[0] : ''}</span>
              <span>剩余 {Math.ceil(jobLeft)} 秒</span>
            </div>
            <div className="szhud-job-track" role="progressbar" aria-label="打工进度" aria-valuenow={Math.round(jobPct)}>
              <div className="szhud-job-fill" style={{ width: `${jobPct}%` }} />
            </div>
          </div>
        )}
        {delivery && (
          <div className={'szhud-hint szhud-card' + (dlWarn ? ' szhud-hint-red' : '')}>
            <span>送往{delivery.name}</span> · 剩余 {dlLeft} 秒 · <b>¥{delivery.reward}</b>
          </div>
        )}
      </div>

      {!hidden && toast?.text && !(drive.mode==='drive'&&toast.text.includes('上车')) && (
        <div key={toast.id} className="szhud-toast szhud-card" data-task-accepted={toast.text.startsWith('已接单 · ')} data-arrival={!!sz.calledVehicle&&toast.text.includes('已到')} role="status" aria-atomic="true">
          {wantsTouch()?toast.text.replace('点右下角上车','点「上车」').replace(/按\s*F\s*(上车|下车)/gi,'点「$1」'):toast.text}
        </div>
      )}
    </>
  )
}
