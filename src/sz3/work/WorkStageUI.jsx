// HUD 宿主：盯住打工 / 委托 / 外卖状态，有登记场景就接管，结束后把结果交回经济系统。
import {lazy,Suspense,useEffect,useMemo,useSyncExternalStore} from 'react'
import {act,cancelDelivery,finishDelivery,finishJob,getState,quitJob,set,sz,useSz} from '../store.js'
import {closeStage,hasScene,onStage,openStage,stageScene} from './stage.js'
import {sceneLoaders} from './registry.js'
import Shell from './Shell.jsx'
import './work.css'

// 开工处的地面坐标 [x,z]（1u=5m），3D 道具按它摆放。
const anchor=()=>[sz.pos[0],sz.pos[1]]
const cache=new Map()
const lazyScene=key=>{
  if(!cache.has(key))cache.set(key,lazy(()=>sceneLoaders[key]().then(m=>({default:props=><Shell mod={m} {...props}/>}))))
  return cache.get(key)
}

export default function WorkStageUI(){
  const s=useSz()
  const scene=useSyncExternalStore(onStage,stageScene)
  const {job,delivery,panel}=s

  // 打工：有场景就停掉原地倒计时，改由场景结算。
  useEffect(()=>{
    if(!job||job.scene||!hasScene('job:'+job.locId))return
    set({job:{...job,endsAt:Infinity,scene:true}})
    openStage({kind:'job',key:'job:'+job.locId,locId:job.locId,anchor:anchor(),yaw:sz.yaw})
  },[job])
  // 外卖：接单先上取餐场景；到达后由 store 标 arrived，再上送达场景。
  useEffect(()=>{
    if(!delivery)return
    if(!delivery.scene&&hasScene('delivery:dropoff'))set({delivery:{...delivery,scene:true}})
    if(!delivery.picked&&hasScene('delivery:pickup')){
      set({delivery:{...getState().delivery,picked:true}})
      openStage({kind:'delivery',key:'delivery:pickup',order:delivery,anchor:anchor(),yaw:sz.yaw})
    }else if(delivery.arrived&&!delivery.handed&&hasScene('delivery:dropoff')){
      set({delivery:{...getState().delivery,handed:true}})
      openStage({kind:'delivery',key:'delivery:dropoff',order:delivery,anchor:anchor(),yaw:sz.yaw})
    }
  },[delivery])
  // 场景开着就占住 panel，键盘移动和 E 都会停；被别处关掉面板等于中途退出。
  useEffect(()=>{
    if(!scene)return
    if(panel==null){set({panel:'work'});return}
    if(panel!=='work')quit()
  },[scene,panel])

  const done=result=>{
    const sc=stageScene()
    closeStage()
    if(getState().panel==='work')set({panel:null})
    if(!sc)return
    if(sc.kind==='job')finishJob(result)
    else if(sc.kind==='step')act({type:'answer',choice:sc.step.correct,index:sc.index,id:sc.id,scene:true})
    else if(sc.key==='delivery:dropoff')finishDelivery(result)
  }
  const quit=()=>{
    const sc=stageScene()
    closeStage()
    if(getState().panel==='work')set({panel:null})
    if(sc?.kind==='job')quitJob()
    else if(sc?.kind==='delivery'&&sc.key==='delivery:pickup')cancelDelivery()
    else if(sc?.key==='delivery:dropoff')finishDelivery({})
  }
  const View=useMemo(()=>scene?lazyScene(scene.key):null,[scene?.key])
  if(!scene||!View)return null
  return <Suspense fallback={<div className="work-stage work-loading">布置现场…</div>}>
    <View key={scene.openedAt} scene={scene} onDone={done} onQuit={quit}/>
  </Suspense>
}
