import {Component,lazy,Suspense,useSyncExternalStore} from 'react'
import {getState,set} from '../store.js'
import {PostcardHint,postcards} from '../postcard/Postcard.jsx'
export {postcards,PostcardBook,PostcardResult} from '../postcard/Postcard.jsx'

import {subscribe,snapshot} from './bridge.js'
const Hub=lazy(()=>import('./Hub.jsx'))
let target=null,cardId=null
export function resumePage(){return target?'stroll':'start'}
export function clearPage(){target=null;cardId=null}
export function openWalk(id,selected=null){
  if(getState().panel&&getState().panel!=='phone')return
  target=id
  cardId=selected
  set({panel:'phone'})
}
export function FieldHint(){
  const item=useSyncExternalStore(subscribe,snapshot)
  const photos=useSyncExternalStore(postcards.subscribe,postcards.getState)
  if(!item||photos.active)return <PostcardHint/>
  const Hint=item.Hint
  return <Hint onOpen={()=>openWalk(item.id)}/>
}
class Cover extends Component{
  state={error:false}
  static getDerivedStateFromError(){return {error:true}}
  render(){
    return this.state.error?<div className="stroll-note" role="alert">
      这段漫游暂时打不开。已存的作品还在本机。
      <button type="button" onClick={this.props.exit}>回到手机</button>
    </div>:this.props.children
  }
}
export function Stroll({exit,onClose}){
  return <Cover exit={exit}>
    <Suspense fallback={<div className="stroll-note" role="status">
      正在展开漫游册… <button type="button" onClick={exit}>返回</button></div>}>
      <Hub initial={target} chosen={cardId} onClose={onClose} exit={exit}/>
    </Suspense>
  </Cover>
}
