import {useLayoutEffect,useRef,useState,useSyncExternalStore} from 'react'
import {catalog} from './catalog.js'
import {getPeers} from './bridge.js'
import {useOutingStory} from '../social/choice/AfterOuting.jsx'
import {postcards} from '../postcard/runtime.js'
import CoverArt from './CoverArt.jsx'
import {getState} from '../store.js'
import {firstDay} from './soundwalk/firstDay.js'
import './stroll.css'

function Ticket({item,choose,suggestion}){
  const {active,draft,kept}=useSyncExternalStore(item.store.subscribe,item.store.getState)
  const arrival=!suggestion&&item.id==='soundwalk'&&getState().day===1
  const word=active?'继续':draft?'接着上次':kept?'看作品':'翻开'
  return <button type="button" data-stroll={item.id} data-current={active} onClick={()=>choose(item.id)}>
    <CoverArt kind={item.id}/>
    <span>
      <small>{arrival?firstDay:item.place}　·　约 {item.minutes} 分钟</small>
      <strong>{item.name}</strong>
      <span>{item.detail}</span>
      {suggestion&&!active&&<small data-after={item.id}>
        {kept&&!draft?'你们在这儿碰过面，自己的作品还能回看。':suggestion.solo}
      </small>}
    </span>
    <b>{word} <span aria-hidden="true">›</span></b>
  </button>
}

export default function Hub({initial,chosen,exit,onClose}){
  const [id,go]=useState(initial),panel=useRef(null),last=useRef(null)
  const suggestion=useOutingStory()
  const item=catalog.get(id)
  const photo=useSyncExternalStore(postcards.subscribe,postcards.getState)
  useLayoutEffect(()=>{
    const el=panel.current
    if(item){last.current=id;el?.focus({preventScroll:true})}
    else (el.querySelector('[data-stroll="'+last.current+'"]')||el.querySelector('[data-stroll]'))?.focus({preventScroll:true})
  },[id,item])
  if(item){
    const Page=item.Page
    return <div className="stroll-leaf" tabIndex={-1} ref={panel}>
      <Page chosen={chosen} onBack={()=>go(null)} onClose={onClose} getPeers={getPeers}/>
    </div>
  }
  return <section className="stroll-hub" ref={panel} aria-label="城市漫游">
    <header>
      <button type="button" onClick={exit} aria-label="返回手机首页">‹</button>
      <div><small>福田手记</small><h2>城市漫游</h2></div>
      <button type="button" onClick={onClose} aria-label="回到街头">×</button>
    </header>
    <div className="stroll-covers">{catalog.items.map(item=>
      <Ticket item={item} key={item.id} choose={go} suggestion={!photo.active&&suggestion?.id===item.id?suggestion:null}/>)}</div>
    <p>{photo.active?'取景散步进行中，结束后将显示漫游提示。':'随时可以离开，进度留在这台设备的当前角色里。'}</p>
  </section>
}
