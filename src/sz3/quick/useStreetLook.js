import {useLayoutEffect,useRef} from 'react'
import {drive,onDrive} from '../../drive/store.js'
import {getState,useSz} from '../store.js'
import {wantsTouch} from '../touch/input.js'
import {driverLook} from '../motoring/driverLook.js'
import {footLook} from '../movement/footLook.js'
import {isQuickOpen} from './input.js'
import {bindCursor} from './cursorSession.js'
import {bindOrbit} from './orbitInput.js'

function mode(){
  return drive.mode==='walk'?'walk':drive.vehicle?.kind==='car'?'car':null
}
function panel(){
  const s=getState()
  return s.panel||s.camMode==='overlook'||s.ride||drive.photoActive
}
export function useStreetLook(canvas){
  const state=useSz()
  const session=useRef(null)
  useLayoutEffect(()=>{
    let previous=mode()
    const cursor=bindCursor(window,canvas,{panel,phone:wantsTouch,paused:isQuickOpen,
      reset:()=>{driverLook.reset();footLook.reset()}})
    session.current=cursor
    const orbit=bindOrbit(window,canvas,{mode,walk:footLook,car:driverLook,
      blocked:()=>cursor.blocked()||panel()||getState().portrait})
    const off=onDrive(()=>{
      const current=mode()
      if(current!==previous){orbit.reset();previous=current}
      cursor.sync()
    })
    return ()=>{off();session.current=null;orbit.dispose();cursor.dispose()}
  },[canvas])
  useLayoutEffect(()=>session.current?.sync(),[state.panel,state.ride,state.camMode])
}
