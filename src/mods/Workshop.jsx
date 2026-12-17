import {useState,useEffect,useRef} from 'react'
import {boardingHint,InlineLimit,isRestricted,useLimit} from '../sz3/order/InlineLimit.jsx'
import {drive} from '../drive/store.js'
import {getState,sz,set,toast,useSz} from '../sz3/store.js'
import {blockedByTraffic} from '../sz3/avenue/mobileCollision.js'
import {parkingNear} from '../sz3/avenue/parking.js'
import {getPreview,preview,usePreview,project} from './session.js'
import {browserStorage,exportWork,installWork,installedCopy,libraryEvent,readLibrary,
  readWorkFile,removeWork} from './library.js'
import {prepareTrial,watchLibraryPreview} from './trial.js'
import WorkPlan from './WorkPlan.jsx'
import {examples,exampleLicense} from './exampleCatalog.js'
import {WorkshopTabs,WalkCards} from './activities/shelf/WorkshopTabs.jsx'

const close=()=>set({panel:null})
const copy={vehicles:'试驾车辆',scene:'摆放场景',missions:'本地任务'}
const labels={install:'安装到本机',replace:'替换安装',remove:'移除'}
const approve={install:'同意并安装',replace:'同意并替换',remove:'确认移除'}
const parkFirst='请先停车并下车。'
const inCar=()=>!!drive.vehicle||drive.mode!=='walk'

function startChoice(active,items){
  if(!active||active.ending)return items.length?{source:'library',work:items[0]}:{source:'examples',work:examples[0]}
  return {work:active.mod,source:active.source??'file'}
}

function stopsPreview(review,active){
  return !!review&&review.action!=='install'&&active?.source==='library'&&active.mod.id===review.work.id
}

function saveFile(id,text){
  const a=document.createElement('a')
  a.download=id+'.json'
  a.href=URL.createObjectURL(new Blob([text],{type:'application/json;charset=utf-8'}))
  document.body.appendChild(a)
  try{a.click()}finally{
    a.remove()
    setTimeout(()=>URL.revokeObjectURL(a.href),30000)
  }
}

function Permissions({work}){
  const count={vehicles:work.vehicles.length,missions:work.missions.length,scene:work.objects.length}
  return <ul className="mod-grants" aria-label="请求权限">
    {work.permissions.map(p=><li key={p}>{copy[p]} <b>{count[p]}</b></li>)}
  </ul>
}

function Review({request,stops}){
  const {action,work,previous}=request,remove=action==='remove'
  return <section className="mod-review">
    <small>{labels[action]} · {work.id}</small>
    <h3>{work.title}</h3>
    {remove?<p>从此浏览器移除这份作品。下载的文件和正式游戏存档都会保留。</p>:<>
      <Permissions work={work}/>
      {action==='replace'&&<p>将覆盖同一编号的《{previous.title}》。原作品权限为{previous.permissions.map(p=>copy[p]).join('、')}。</p>}
      <p>仅在此浏览器保存作品 JSON，使用同一浏览器的角色均可查看。安装不授予试玩权限，重新进入游戏也不会自动运行。</p>
    </>}
    {stops&&<p>这会同时停用当前作品的预览。</p>}
  </section>
}

function Editor({active,state,onOpenWalk}){
  const limit=useLimit(state)
  const dialog=useRef(null),pending=useRef(0),body=useRef(null)
  const [storage]=useState(browserStorage)
  const [library,refresh]=useState(()=>readLibrary(storage))
  const [choice,select]=useState(()=>startChoice(active,library.items))
  const [car,chooseCar]=useState(0),[mission,chooseMission]=useState(0)
  const [error,explain]=useState(''),[note,report]=useState('')
  const [review,confirm]=useState(null),[loading,wait]=useState(false)
  const [walk,showWalk]=useState(false)
  const {source,work}=choice
  const trialBlocked=!!limit&&!!work?.vehicles.length
  const sceneOnly=trialBlocked&&!!(work.objects.length||work.missions.length)
  const license=source==='examples'&&exampleLicense(work?.id)
  const choices=source==='library'?library.items:source==='examples'?examples:[]
  const previous=work&&library.items.find(m=>m.id===work.id)
  const installed=!!installedCopy(library.items,work)
  const action=installed?'remove':previous?'replace':'install'
  const stops=stopsPreview(review,active)

  function change(source,work,message=''){
    pending.current++
    showWalk(false)
    wait(false);confirm(null);explain('');report(message)
    chooseCar(0);chooseMission(0);select({source,work})
    if(body.current)body.current.scrollTop=0
  }
  function openCards(){
    pending.current++
    wait(false);showWalk(true)
  }
  useEffect(()=>{
    const d=dialog.current
    d.showModal()
    function sync(e){
      if(!libraryEvent(e,storage))return
      const next=readLibrary(storage)
      refresh(next);confirm(null)
      select(choice=>choice.source==='library'?
        {source:'library',work:next.items.find(item=>item.id===choice.work?.id)||next.items[0]}:choice)
      chooseCar(0);chooseMission(0);explain('');report('本机作品列表已更新，请核对后操作。')
    }
    window.addEventListener('storage',sync)
    return ()=>{pending.current++;window.removeEventListener('storage',sync);d.close()}
  },[storage])
  async function pick(e){
    const file=e.target.files?.[0]
    if(!file)return
    e.target.value=''
    change('file',null)
    wait(true)
    const key=pending.current
    try{
      const imported=await readWorkFile(file)
      if(key===pending.current)change('file',imported,'已校验文件，尚未运行。')
    }catch(e){
      if(key===pending.current){wait(false);explain(e.message)}
    }
  }
  function apply(withoutCar){
    if(!withoutCar&&work.vehicles.length&&isRestricted(getState()))return
    if(inCar()||active?.ending)return
    try{
      if(source==='library'&&!installedCopy(readLibrary(storage).items,work)){
        throw Error('本机列表已更改，请重新打开工坊。')
      }
      const anchor={x:sz.pos[0],z:sz.pos[1],yaw:sz.viewYaw??0}
      const findSpace=()=>parkingNear(sz.pos,anchor.yaw,(x,z)=>blockedByTraffic(x,z,.28)||
        drive.vehicles.some(v=>!v.id.startsWith('mod-')&&Math.hypot(v.x/5-x,v.z/5-z)<1))
      // 混合作品可单独授权非车辆内容。保留原作品用于安装状态比对。
      const input=withoutCar?{...work,vehicles:[],permissions:work.permissions.filter(p=>p!=='vehicles')}:work
      const trial=prepareTrial(input,{source,consent:true,anchor,car:withoutCar?0:car,mission,findSpace})
      preview(withoutCar?{...trial,mod:work}:trial)
      close()
      toast(trial.vehicle?'模组试驾车已到附近，'+boardingHint():'已在身边开启模组预览')
    }catch(e){explain(e.message)}
  }
  function stop(){
    if(inCar()||active!==getPreview())return
    preview(null);close()
  }
  function ask(){
    explain('');report('')
    confirm({action,work,previous})
    if(body.current)body.current.scrollTop=0
  }
  function commit(){
    if(stops&&(inCar()||active!==getPreview()))return
    try{
      const remove=review.action==='remove'
      const next=remove?removeWork(storage,review.work,{consent:true}):
        installWork(storage,review.work,{consent:true,replace:review.previous})
      if(stops)preview(null)
      refresh(next)
      const selected=remove?next.items[0]:installedCopy(next.items,review.work)
      change('library',selected,remove?'已从本机移除作品。':'已保存到本机。试玩时再单独授权。')
    }catch(e){explain(e.message)}
  }
  function download(){
    try{saveFile(work.id,exportWork(work));explain('');report('已请求下载 JSON，请查看浏览器的下载列表。')}
    catch{explain('无法下载，请检查浏览器的文件保存权限。')}
  }
  return <dialog ref={dialog} className="mod-lab" aria-label="模组工坊" onCancel={e=>{
    e.preventDefault()
    if(review){confirm(null);explain('')}else close()
  }}>
    <header><div><h2>模组工坊</h2><small>{walk?'本机角色 · API 2':'本机作品 · API 1'}</small></div>
      <button type="button" aria-label="关闭" onClick={close}>×</button></header>
    {!review&&<WorkshopTabs source={walk?'walk':source} count={library.items.length}
      onExamples={()=>change('examples',examples[0])} onLibrary={()=>change('library',library.items[0])}
      onPick={pick} onWalk={openCards}/>}
    {walk?<WalkCards saveFile={saveFile} active={!!active}
      onOpenWalk={onOpenWalk&&((id)=>{close();onOpenWalk(id)})}/>:<>
    <div className="mod-body" ref={body}>
      {review?<Review request={review} stops={stops}/>:work?
        <div className="mod-content">
          <section className="mod-source">
            <WorkPlan mod={work} mission={mission}/>
            <div className="mod-picker">
              {choices.length?<label>
                <small>{source==='examples'?'选择示例':'本机作品'}</small>
                <select aria-label="作品" value={work.id} onChange={e=>change(source,choices.find(m=>m.id===e.target.value))}>
                  {choices.map(m=><option value={m.id} key={m.id}>{m.title}</option>)}
                </select>
              </label>:<small>导入的作品</small>}
              <button onClick={download}>{source==='examples'?'下载示例':'下载作品'}</button>
            </div>
          </section>
          <section className="mod-detail">
            <div className="mod-title"><h3>{work.title}</h3><small>{work.id}{installed?' · 已安装':''}</small></div>
            <Permissions work={work}/>
            <div className="mod-options">
              {work.vehicles.length>0&&<label>试驾<select disabled={trialBlocked} value={car} onChange={e=>chooseCar(+e.target.value)}>
                {work.vehicles.map((v,i)=><option key={v.id} value={i}>{v.title}</option>)}</select></label>}
              {work.missions.length>0&&<label>路线<select value={mission} onChange={e=>chooseMission(+e.target.value)}>
                {work.missions.map((m,i)=><option key={i} value={i}>{m.title} · {m.steps.length} 站</option>)}</select></label>}
            </div>
            <p>仅本次授权。以脚下为起点，箭头朝前。模组不能联网、执行脚本或读写正式存档。</p>
            {license&&<small>原创开源示例 · {license}</small>}
          </section>
        </div>:<section className="mod-empty">
          <h3>{loading?'正在校验作品…':source==='file'?'文件未导入':'还没有安装作品'}</h3>
          <p>{source==='file'?'请选择不超过 128 KiB 的 UTF-8 JSON 文件。':'选取示例或导入 JSON，再点“安装到本机”。也可以直接单次试玩。'}</p>
        </section>}
    </div>
    <div className="mod-bottom">
      {active&&!review&&<small className="mod-current">{active.ending?active.ending+' · 请安全停车下车':'正在试玩 · '+active.mod.title}</small>}
      {library.warning&&<p className="mod-notice">{library.warning}</p>}
      {limit&&(drive.vehicle||(!review&&trialBlocked))&&<p className="mod-notice">
        <InlineLimit limit={limit}>{drive.vehicle?'可下车步行':'暂停车辆试驾'}</InlineLimit>
        {sceneOnly&&!review&&!drive.vehicle&&<button onClick={()=>apply(true)}>仅试玩非车辆内容</button>}
      </p>}
      {(library.error||error||note||(!limit&&drive.vehicle))&&<p className="mod-notice" role={error||library.error?'alert':'status'}>
        {error||library.error||note||parkFirst}
      </p>}
      <footer>
        {review?<>
          <button onClick={()=>{confirm(null);explain('')}}>取消</button>
          <button className={'mod-start'+(review.action==='remove'?' mod-remove':'')} disabled={stops&&inCar()} onClick={commit}>{approve[review.action]}</button>
        </>:<>
          {active&&<button disabled={inCar()} onClick={stop}>停用预览</button>}
          {work&&<button disabled={!!library.error} onClick={ask}>{labels[action]}</button>}
          {work&&<button className="mod-start" disabled={inCar()||trialBlocked}
            onClick={()=>apply(false)}>允许并试玩</button>}
        </>}
      </footer>
    </div>
    </>}
  </dialog>
}

function Tracking({session}){
  const {mission,anchor}=session
  const [label,update]=useState('')
  useEffect(()=>{
    function tick(){
      if(getPreview()!==session)return
      const step=mission.steps[session.step]
      if(!step)return update('体验完成 · '+mission.title)
      const p=project(step,anchor)
      const d=5*Math.hypot(sz.pos[0]-p.x,sz.pos[1]-p.z)
      if(d<2.8){session.step++;return tick()}
      update((session.step+1)+' / '+mission.steps.length+'　'+step.text+'　'+Math.round(d)+' m')
    }
    tick()
    const timer=setInterval(tick,200)
    return ()=>clearInterval(timer)
  },[session,anchor,mission])
  return <span>{label}</span>
}

// The host unmounts Workshop when the last preview ends. Keep this brief
// notice local to the page: the city toast setter marks the character save dirty.
function notifyStopped(text){
  const host=document.querySelector('dialog.mod-lab[open]')||document.body
  host.querySelector('.mod-status[role="status"]')?.remove()
  const notice=document.createElement('div')
  notice.className='mod-status'
  notice.setAttribute('role','status')
  notice.style.pointerEvents='none'
  notice.textContent=text
  host.appendChild(notice)
  setTimeout(()=>notice.remove(),3600)
}

function TrialStatus({active}){
  return <button type="button" className="mod-status" onClick={()=>set({panel:'mod-workshop'})}>
    {active.ending?<span role="status">{active.ending}<br/>请安全停车并下车</span>:<>
      <strong>试玩 · {active.mod.title}</strong>
      {active.mission&&<Tracking session={active}/>}
    </>}
  </button>
}

export default function Workshop({onOpenWalk}={}){
  const state=useSz(),{panel}=state,active=usePreview()
  useEffect(()=>watchLibraryPreview(active,{notify:notifyStopped}),[active])
  return <>
    {panel==='mod-workshop'&&<Editor active={active} state={state} onOpenWalk={onOpenWalk}/>}
    {!panel&&active&&<TrialStatus active={active}/>}
  </>
}
