import {FieldHint} from '../stories/gate.jsx'
import {atStep,set,sz} from '../store.js'
import {contractById,stepDistance,taskStep} from '../life/contracts.js'
import {targetOf,clearPin,distanceText,navigate,stopWalking} from '../life/navigation.js'
import CityDock,{Icon} from '../CityDock.jsx'
import {wantsTouch} from '../touch/input.js'
import {garage,RideOptions} from './Travel.jsx'
import {duration} from './LifeBoard.jsx'
import {idleIncome,levelOf,offerOf} from '../life/economy.js'
import {drive} from '../../drive/store.js'
import {directionTo} from './markers.js'
import {InlineLimit,useLimit} from '../order/InlineLimit.jsx'

const open=panel=>set({panel})
export function StreetDock({s,menu,browseMapView,callPorsche}){
  const goal=targetOf(s)
  const step=goal===taskStep(s)?taskStep(s):null
  const c=step?contractById(s.task.id):null,here=!!step&&atStep()
  const locked=drive.mode==='drive', level=levelOf(s.xp)
  const ready=idleIncome(s,Date.now())>0 || (!s.offer&&s.nextOffer<=Date.now()) ||
    (s.offer&&s.closed-s.offer.base>=offerOf(s).count&&Date.now()>=s.offer.start+offerOf(s).duration)
  const distance=goal?distanceText(stepDistance(goal,sz.pos)):''
  const title=c?.title||goal?.name
  const heading=locked||sz.viewYaw==null?sz.yaw:sz.viewYaw+Math.PI
  const arrow=goal&&directionTo(sz.pos,goal.pos,heading)
  const expanded=menu.drawer==='task'
  const limit=useLimit(menu.drawer?s:null)
  return <div className="life-ui">
      <CityDock menu={menu} ready={ready} locked={locked} garage={garage} browse={browseMapView} overview={s.camMode==='overlook'} call={callPorsche}/>
      {!s.job&&menu.drawer!=='vitals'&&menu.drawer!=='menu'&&<div className="city-task" data-hud-control="task">
        <button type="button" ref={menu.touch} className="lens city-task-toggle" aria-expanded={expanded}
          aria-controls={expanded?'city-task-panel':undefined}
          aria-describedby={goal?'city-task-label':undefined}
          onClick={()=>menu.toggle('task')} aria-label={expanded?'收起任务':'展开任务'}>
          {!goal&&<Icon name="tasks" size={16}/>}
          {goal?<span className="city-task-label" id="city-task-label" title={title}>
            <span>{title}</span> · {distance} · <span aria-label={arrow.label} role="img">{arrow.glyph}</span>
          </span>:'任务'}
          <Icon name="down" size={16}/>
        </button>
        {!expanded&&<FieldHint/>}
        {expanded&&<div className="life-track" id="city-task-panel">
        {!goal&&s.closed>0&&<button className="life-intro" onClick={()=>open('jobs')}><b>城市委托</b><span>查看附近的工作 →</span></button>}
        {!goal&&s.closed===0&&<button className="life-intro" onClick={()=>open('jobs')}>
          <b>福田站迎宾　+¥84</b><span>首单解锁天台建设　→</span>
        </button>}
        {goal&&<div className="life-route">
          <div className="life-row"><small>{s.pin?'自选地点':c?c.title+' · '+(s.task.index+1)+' / '+c.steps.length:s.delivery?'外卖配送':'步行导航'}</small>
            <strong>{distance}</strong></div>
          {s.pin&&taskStep(s)&&<small className="life-pending">委托已保留 · {s.task.index+1} / {contractById(s.task.id).steps.length}　{taskStep(s).title}</small>}
          <b>{step?.title||goal.name}</b>
          {step&&<p>{goal.name}</p>}
          <InlineLimit limit={limit}/>
          {s.task?.until?<div className="life-time">正在处理　{duration(s.task.until-Date.now())}</div>:
            <div className="life-actions">
              {here&&!locked?<button className="life-primary" onClick={()=>open('step')}>现场处理{!wantsTouch()&&"　E"}</button>:
                locked?<small>{!limit&&'靠边停车后'}{wantsTouch()?"点下车":"按 F 下车"}</small>:
                <button onClick={()=>s.route?stopWalking():navigate(goal)}>{s.route?'停止带路':'步行带路'}{!wantsTouch()&&'　N'}</button>}
              {step&&!here&&!locked&&!s.route&&<RideOptions s={s} target={step}/>}
              {s.pin&&<button onClick={clearPin}>{s.task||s.delivery?'恢复任务导航':'清除标记'}</button>}
              {c&&<button onClick={()=>open('jobs')}>详情</button>}
            </div>}
        </div>}
        {!goal&&s.closed>0&&level===2&&Object.keys(s.owned).length===0&&<button className="life-intro" onClick={()=>garage('plot')}><b>已解锁 · 个人天台</b><span>去布置第一块地　↗</span></button>}
        </div>}
      </div>}
    </div>
}
