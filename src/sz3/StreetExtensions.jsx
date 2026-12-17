import {lazy,Suspense,useLayoutEffect,useSyncExternalStore} from 'react'
import {subscribe,snapshot} from './stories/bridge.js'
import {openWalk} from './stories/gate.jsx'
import {streetPulse} from './social/streetPulse.js'
import {FriendsScene} from './social/Bridge.jsx'
import {usePreview} from '../mods/session.js'
import {useSz} from './store.js'
import WorkStage3D from './work/WorkStage3D.jsx'

const Workshop=lazy(()=>import('../mods/Workshop.jsx'))
const StageSet=lazy(()=>import('./stories/cardstage/StageSet.jsx'))
const Preview=lazy(()=>import('../mods/Preview.jsx'))
export function StreetPresence(){
  useLayoutEffect(streetPulse.enter,[])
  return <WorkStage3D/>
}
function ModPanel(){
  const {panel}=useSz()
  const active=usePreview()
  return (panel==='mod-workshop'||active)?<Suspense fallback={null}><Workshop onOpenWalk={id=>openWalk('walk',id)}/></Suspense>:null
}
export function ModObjects(){
  const active=usePreview()
  const story=useSyncExternalStore(subscribe,snapshot)
  return <><FriendsScene/>
    {story?.id==='cardstage'&&<Suspense fallback={null}><StageSet/></Suspense>}
    {active&&<Suspense fallback={null}><Preview/></Suspense>}</>
}
const Lab=new URLSearchParams(location.search).get('npc')==='1'?lazy(()=>import('../npc-lab/Lab.jsx')):null

export function ExtensionPanels(){
  return <>
    <ModPanel/>
    {Lab&&<Suspense fallback={null}><Lab/></Suspense>}
  </>
}
