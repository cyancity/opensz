// Canvas 宿主：场景模块若导出 World，就在玩家开工处摆出 3D 道具或人物。
import {lazy,Suspense,useMemo,useSyncExternalStore} from 'react'
import {onStage,stageScene} from './stage.js'
import {sceneLoaders} from './registry.js'

const cache=new Map()
const lazyWorld=key=>{
  if(!cache.has(key))cache.set(key,lazy(()=>sceneLoaders[key]().then(m=>({default:m.World||(()=>null)}))))
  return cache.get(key)
}
export default function WorkStage3D(){
  const scene=useSyncExternalStore(onStage,stageScene)
  const World=useMemo(()=>scene?lazyWorld(scene.key):null,[scene?.key])
  if(!scene||!World)return null
  return <Suspense fallback={null}><World scene={scene}/></Suspense>
}
