import {useLayoutEffect,useRef,useState,useSyncExternalStore} from 'react'
import {drive,onDrive} from '../../drive/store.js'
import {isRestricted} from '../order/law.js'
import {useSz} from '../store.js'
import {useRT} from '../script/runtime.js'
import {subscribeTouchMode,wantsTouch} from '../touch/input.js'
import {available,help,shortcuts} from './actions.js'
import {useQuickHints} from './useQuickHints.js'
import {bindQuickInput} from './input.js'
import {allowed,canvas,mode,menu,perform,release} from './street.js'
import QuickWheel from './QuickWheel.jsx'
import './quick.css'

const snapshot=()=>drive.photoActive?null:mode()

export default function QuickControls({enabled=true}){
  const state=useSz(),script=useRT()
  const touch=useSyncExternalStore(subscribeTouchMode,wantsTouch)
  const kind=useSyncExternalStore(onDrive,snapshot)
  if(!enabled||touch||!kind||!available(state,drive,script))return null
  return <Desktop key={kind} kind={kind} restricted={isRestricted(state)} script={script}/>
}

function Desktop({kind,script,restricted}){
  const input=useRef(null),wheel=useRef(null)
  const {nearBike,contextTips}=useQuickHints(kind)
  const [{open,locked},show]=useState({})
  const [items,refresh]=useState([])
  const entries=useRef([])
  const [aim,setAim]=useState()
  function syncMenu(){
    entries.current=menu()
    refresh(entries.current)
  }
  useLayoutEffect(()=>{
    const controls=bindQuickInput(window,{
      canvas,mode,release,wheel:()=>wheel.current,
      allowed:()=>allowed(script,kind),
      radial:{
        items:()=>entries.current,choose,
        aim(id,held,keyboard){
          setAim(prev=>id===undefined?undefined:
            prev?.id===id&&prev.held===held&&prev.keyboard===keyboard?prev:{id,held,keyboard})
        }
      },
      changed(open,_unused,locked){
        if(open)syncMenu()
        show({open,locked})
      }
    })
    input.current=controls
    return ()=>{controls.dispose();input.current=null}
  },[kind,script.open,script.report])

  useLayoutEffect(()=>{
    if(!open)return
    const timer=setInterval(()=>{
      if(input.current.ready())syncMenu()
      else if(!locked)input.current.close()
    },250)
    return ()=>clearInterval(timer)
  },[open,locked])

  function choose(id){
    if(!input.current.ready())return
    const item=menu().find(entry=>entry.id===id)
    if(!item||item.reason){syncMenu();return}
    // 只为交互界面释放指针。收音机和切歌直接派发，沿用原来的锁定状态。
    const opensUI=item.panel||['sz-help','sz-gestures','sz-npc-talk'].includes(item.event)
    input.current.close()
    if(opensUI&&document.pointerLockElement&&document.pointerLockElement===canvas()){
      document.exitPointerLock()
    }
    perform(item)
  }
  if(open){
    const item=items.find(entry=>entry.id===aim?.id)
    const hint=item?.reason?'暂不可用':aim?.keyboard?'Enter 确认':aim?.held?'松开选择':'点击选择'
    return <div className={aim?'sz-quick-projecting':'sz-quick-pinned'}>
      <QuickWheel dialog={wheel} kind={kind} items={items} aimed={aim?.id}
        choose={choose} cancel={()=>input.current.close()}/>
      {aim&&<output className="sz-quick-feedback" aria-live="polite">
        <span>{item?hint:'向外拖选'}</span>
        <strong>{item?.label||'可拖出外圈'}</strong>
        <span>{item?.reason||(aim.held?'回中 / Esc 取消':'Esc 取消')}</span>
      </output>}
    </div>
  }

  const tips='单击锁定鼠标 · 右键环视 · 中键轮盘（轻点显示鼠标，按住拖选）'
  return <aside className="sz-quick-bar" data-hud-control="quick" data-mode={kind}
    data-near-bike={nearBike||undefined} aria-label="键鼠快捷操作">
    {contextTips&&<div className="sz-quick-tips">
      {!locked&&<span><kbd>单击</kbd>锁定鼠标</span>}
      <span><kbd>右键</kbd>环视</span>
      <span><kbd>中键</kbd>轮盘</span>
      {shortcuts(kind,restricted,nearBike).map(([key,name])=>
        <span className="sz-quick-extra" key={key} data-key={key}><kbd>{key}</kbd>{name}</span>)}
    </div>}
    <div className="sz-quick-links">
      <span className="sz-quick-resume" role="status">单击街景恢复锁定</span>
      <button type="button" aria-keyshortcuts="Tab" title={contextTips?tips:'打开操作指南'}
        onClick={()=>perform(help)}>帮助 <kbd>Tab</kbd></button>
    </div>
  </aside>
}
