import React,{useState,useSyncExternalStore} from 'react'
import {getState,toast} from '../../../sz3/store.js'
import {markPlace} from '../../../sz3/life/navigation.js'
import {keepsakes} from './shelf.js'
import {where} from './places.js'
import './portrait.css'

export default function Remembered({id}){
  useSyncExternalStore(keepsakes.subscribe,keepsakes.revision,keepsakes.revision)
  const [intent,ask]=useState(null)
  const saved=keepsakes.read(id)
  if(!saved)return null
  const {place,temporary}=saved
  const pending=intent?.record===saved?intent.kind:''
  function locate(){
    if(keepsakes.read(id)!==saved||!place.pos)return
    const s=getState()
    if((s.route||s.pin)&&pending!=='mark'){ask({record:saved,kind:'mark'});return}
    const pin=markPlace([...place.pos],place.label)
    ask(null)
    if(pin)toast('已标记'+place.label+' · 这是上次合影附近的地标')
  }
  async function clear(){
    if(pending!=='forget'){ask({record:saved,kind:'forget'});return}
    const gone=await keepsakes.forget(id,saved)
    ask(null)
    if(!gone)toast('地点有变或无法清除，请重新查看。')
  }
  return <section className="friend-keepsake" aria-label="上次合影">
    <p>上回我们在{where(place)}一起拍过照。</p>
    <small>{pending==='mark'?'标记附近地标会替换原标记并停止带路。':
      pending==='forget'?'只清除这条地点记忆，名片和聊天保留。':
        temporary?'本页暂记 · 没有保存照片':'只在本机记下了地标。'}</small>
    <div>
      {pending&&<button type="button" onClick={()=>ask(null)}>取消</button>}
      {place.pos&&pending!=='forget'&&<button type="button" data-portrait="place" onClick={locate}>
        {pending==='mark'?'确认替换':'标记上次的地标'}
      </button>}
      {pending!=='mark'&&<button type="button" data-portrait="forget" onClick={clear}>
        {pending==='forget'?'确认清除':'忘掉地点'}
      </button>}
    </div>
  </section>
}
