import {useEffect,useLayoutEffect,useState} from 'react'
import {useParkMoment} from './parkMoment/ParkMoment.jsx'
import {useStreetStill} from './social/still/StreetStill.jsx'
import {reliableTap} from './touch/reliableTap.js'
import {watchDrawer} from './hud/drawer.js'
import {set,useSz} from './store.js'
import {isRestricted} from './order/law.js'
import {rt} from './script/runtime.js'
import {wantsTouch,setHudDrawer} from './touch/input.js'
import {scopedKey} from './life/profiles.js'
import {drive} from '../drive/store.js'
import {DURATION,offerPhonePath} from './guide/lessons.js'

const key=scopedKey('opensz-hud-v1')+(wantsTouch()?'-touch':'-mouse')
const npc=new URLSearchParams(location.search).get('npc')==='1'
const icons={
  fullscreen:'M9 3H3v6m12-6h6v6M3 15v6h6m12-6v6h-6',
  menu:'M3 4h7v7H3zM14 4h7v7h-7zM3 15h7v6H3zM14 15h7v6h-7z',
  jobs:'M4 7h16v14H4zM8 7V4h8v3M4 12q8 4 16 0M12 13v3',
  tasks:'M7 4H5a2 2 0 0 0-2 2v13a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V6a2 2 0 0 0-2-2h-2M8 2h8v5H8zM8 14l3 3 5-6',
  metro:'M7 3h10a3 3 0 0 1 3 3v10a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a3 3 0 0 1 3-3M4 11h16M7 14.5h1m8 0h1M8 18l-3 3m11-3 3 3',
  garage:'M3 10l9-7 9 7v11H3zM8 21v-8h8v8M8 17h8',
  benefits:'M3 8h18v4H3zM5 12v9h14v-9M12 8v13M12 8Q2 8 6 3Q10 0 12 8Q14 0 18 3Q22 8 12 8',
  phone:'M7 2h10q2 0 2 2v16q0 2-2 2H7q-2 0-2-2V4q0-2 2-2ZM10 5h4m-3 14h2',
  profile:'M4 21a8 7 0 0 1 16 0M12 11a4 4 0 1 1 0-8a4 4 0 1 1 0 8',
  display:'M3 6h4m6 0h8M3 17h9m6 0h3M10 3a3 3 0 1 0 .01 0M15 14a3 3 0 1 0 .01 0',
  help:'M12 21a9 9 0 1 1 .01 0M9 9a3.1 3.1 0 1 1 4.6 2.6Q12 12.4 12 14M12 17h.02',
  flag:'M5 22V4q4-3 8 0t7-1v11q-3 3-7 1t-8 0',
  map:'M3 5l6-2 6 2 6-2v16l-6 2-6-2-6 2zM9 3v16m6-14v16',
  photo:'M3 7h4l2-3h6l2 3h4v13H3zM12 17a4 4 0 1 1 .01 0',
  mod:'M12 2l9 5v10l-9 5-9-5V7zM3 7l9 5 9-5M12 12v10',
  chat:'M4 20l1-5a8 8 0 1 1 4 4zM9 10h6m-6 4h3',
  code:'M7 7l-5 5 5 5m10-10 5 5-5 5M14 4l-4 16',
  sight:'M2 12q10-15 20 0-10 15-20 0M12 15a3 3 0 1 1 .01 0',
  car:'M3 16V11l3-6h12l3 6v7H3zM4 10h16M6 14h2m8 0h2M6 18v2m12-2v2',
  down:'M6 9l6 6 6-6',close:'M6 6l12 12M6 18L18 6',
  heart:'M12 21L4 13C-3 6 7-1 12 6C17-1 27 6 20 13Z'
}
export function Icon({name,size=19}){
  return <svg width={size} height={size} viewBox="0 0 24 24" fill={name==='heart'?'currentColor':'none'} stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={icons[name]}/></svg>
}

export function useHudMenu(inactive){
  const [drawer,open]=useState('')
  const [quiet,hide]=useState(()=>{try{return localStorage.getItem(key)==='1'}catch{return false}})
  function toggleQuiet(){
    try{localStorage.setItem(key,quiet?'0':'1')}catch{}
    hide(!quiet);open('')
  }
  useLayoutEffect(()=>{
    if(!drawer)return
    setHudDrawer(true)
    return ()=>setHudDrawer(false)
  },[drawer])
  useEffect(()=>{if(inactive)open('')},[inactive])
  useEffect(()=>{
    if(!drawer)return
    return watchDrawer(document,drawer,()=>open(''))
  },[drawer])
  return {drawer,quiet,touch:reliableTap,toggleQuiet,toggle:name=>open(drawer===name?'':name),close:()=>open('')}
}

const navigate=panel=>()=>set({panel})
const emit=event=>()=>window.dispatchEvent(new Event(event))
const phonePath='游戏手机 → 联系朋友 → 一起逛深圳'
let pathShown=false

// The street guide is hidden while the drawer is open. Reuse the 44px
// header row so the first hint never adds a row or moves a tap target.
function MenuTitle({walking,quiet,onPhone}){
  const [hint,show]=useState(()=>walking&&!quiet&&!pathShown&&offerPhonePath())
  const [focused,focus]=useState(false)
  useEffect(()=>{
    if(!hint)return
    pathShown=true
    const timer=setTimeout(()=>show(false),DURATION)
    return ()=>clearTimeout(timer)
  },[hint])
  if(!walking||quiet||(!hint&&!focused))return <strong>游戏菜单</strong>
  return <button type="button" aria-label="打开游戏手机" aria-description={phonePath}
    style={{padding:0,height:44,background:'transparent'}} onClick={onPhone}
    onFocus={()=>focus(true)} onBlur={()=>focus(false)}>
    <span style={{textAlign:'left',color:'var(--hud-ink)'}}>游戏手机 → 联系朋友<br/>→ 一起逛深圳</span>
  </button>
}

export default function CityDock({menu,ready,locked,garage,browse,overview,call}){
  const restricted=isRestricted(useSz())
  const still=useStreetStill({enabled:true,menu})
  const park=useParkMoment({menu,enabled:!locked&&!overview,still})
  const expanded=menu.drawer==='menu'
  const walking=!locked&&!overview&&!drive.bicycle
  const choose=action=>()=>{menu.close();action()}
  const primary=[
    ['jobs','城市委托',navigate('jobs')],['metro','出行',navigate('metro')],
    ['garage','天台 MOD',()=>garage('plot')],['benefits','福利',navigate('benefits')],
    ['profile','我的',navigate('profile')],['display','设置',navigate('display')]
  ]
  const secondary=[
    ['fullscreen','全屏',()=>window.dispatchEvent(new Event('sz-fullscreen'))],
    ['map','大地图',navigate('map')],['mod','模组工坊',navigate('mod-workshop')],
    ...(!locked||restricted?[['phone','手机',navigate('phone')]]:[]),
    ...(!locked&&!restricted?[['car','试驾跑车',call]]:[]),
    ...(!locked?[['sight',overview?'返回街面':'俯瞰街区',browse]]:[]),
    ...(npc?[['chat','遇见街坊',emit('sz-npc-meet')]]:[]),
    ['code','脚本',()=>rt.openPanel()],['photo','拍照',()=>document.getElementById('photo-btn')?.click()],
    ['help','操作指南',emit('sz-help')],['flag','上报问题',emit('sz-feedback')]
  ]
  const item=([icon,title,action])=><button key={icon} type="button" data-tool={icon}
    aria-label={icon==='phone'?title:undefined} aria-description={icon==='phone'&&walking?phonePath:undefined}
    className={icon==='benefits'&&ready?'city-new':''} onClick={choose(action)}>
    <Icon name={icon} size={16}/><span>{title}{icon==='phone'&&walking&&'·约朋友'}</span></button>
  return <>
    <nav className="city-bar lens" data-hud-control="" aria-label="快捷操作">{primary.map(item)}</nav>
    {still.restore}
    <div className="city-tools" data-hud-control="menu">
      <button type="button" ref={menu.touch} className="lens city-square" aria-label={expanded?'收起菜单':'游戏菜单'} aria-expanded={expanded} aria-controls={expanded?'city-menu-panel':undefined}
        onClick={()=>menu.toggle('menu')}><Icon name={expanded?'close':'menu'} size={16}/></button>
      {expanded&&<section id="city-menu-panel" className="city-drawer lens" aria-label="游戏菜单">
        <header><MenuTitle walking={walking} quiet={menu.quiet} onPhone={choose(navigate('phone'))}/>
          <button className="city-disclosure" onClick={menu.toggleQuiet}>
          <Icon name="sight" size={16}/>{menu.quiet?'显示小地图与提示':'收起小地图与提示'}</button></header>
        <div className="city-grid city-primary">{primary.map(item)}</div>
        <div className="city-grid">{park.entry}{secondary.map(item)}{still.entry}</div>
      </section>}
    </div>
  </>
}
