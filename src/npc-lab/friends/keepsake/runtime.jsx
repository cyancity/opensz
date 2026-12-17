import React from 'react'
import {getState,set,sz} from '../../../sz3/store.js'
import {phoneLens} from '../../../sz3/hand/state.js'
import {view} from '../../../sz3/guide/camera.js'
import {responsiveFov} from '../../../sz3/touch/fov.js'
import {cardVersion,notebook} from '../book.js'
import {canTalk,faceLens,greet,photoPartner,releaseSpeaker,safeStanding,selfOffset,streetPair} from './subjects.js'
import {compose,findFrame,framing,pairInFrame} from './frame.js'
import {createPortraitSession} from './session.js'
import {greeting,nearLandmark} from './places.js'
import {keepsakes} from './shelf.js'
import {PairFrame,PairResult} from './PortraitPhoto.jsx'

export {canTalk,photoPartner}
let active=null
export function watchPortrait(){
  const unwatch=keepsakes.watch()
  return ()=>{active?.cancel();unwatch()}
}
export function welcome(person){
  const saved=person.friend&&keepsakes.read(person.id)
  return saved?greeting(saved.place):person.friend?'又见面啦，今天去哪儿逛？':'你好，有什么想问的吗？'
}

export function beginPortrait(current,encounters,handoff,followUp){
  const camera=view.camera
  if(active||phoneLens.guest||phoneLens.active||document.hidden||getState().panel||!camera?.isPerspectiveCamera)
    return '等相机准备好，再拍一张吧。'
  let pair=streetPair(current,encounters,sz,getState())
  if(!pair)return '等我们都站稳，再一起拍吧。'
  const {a,b}=pair
  const issue=safeStanding(a,b,camera)
  if(issue)return issue
  const probe=camera.clone()
  probe.fov=responsiveFov(48,probe.aspect)
  probe.updateProjectionMatrix()
  const base=findFrame(probe,a,b,sz.yaw,pair.clear)
  if(!base)return '这里拍不全两个人，试试走近一点，或换到开阔处。'
  const {id}=current.identity,card=cardVersion(notebook,id)
  if(!card||!greet(pair))return '等我们再见面时拍吧。'

  const controller=new AbortController()
  const place=nearLandmark(base.x,base.z)
  let layout=base
  let last=null,blocked=false,off,timer
  // Only the guest stays anchored. faceLens renews the same speaker
  // within conversation range while the player adjusts their position.
  function live(){
    const s=getState()
    if(phoneLens.guest!==guest||s.panel!=='phone'||view.camera!==camera||document.hidden)return false
    const page=document.querySelector?.('.hand-phone')?.dataset.page
    if(page&&page!=='view'&&page!=='camera')return false
    const next=streetPair(current,encounters,sz,s)
    if(!next||Math.hypot(next.b.x-b.x,next.b.z-b.z)>=.048||Math.abs(next.b.y-b.y)>=.024||
      next.b.status==='walking')return false
    pair=next
    return faceLens(next,phoneLens.active&&phoneLens.selfie&&last?camera.position:null)
  }
  function inspect(){
    if(!phoneLens.active||!phoneLens.selfie)return '切回自拍，我们就能一起入镜。'
    if(blocked)return '镜头被挡住了，向另一边转一点。'
    if(!last?.model.visible||performance.now()-last.at>420||
      last.yaw!==phoneLens.yaw||last.pitch!==phoneLens.pitch||
      last.ax!==pair.a.x||last.az!==pair.a.z)return '稍等，镜头正在对准我们。'
    return safeStanding(pair.a,pair.b,camera)||pairInFrame(camera,pair.a,pair.b,pair.clear)
  }
  function release(){
    clearInterval(timer)
    controller.abort()
    off?.()
    last=null
    if(active===guest)active=null
    if(phoneLens.guest!==guest)return
    delete phoneLens.guest
    releaseSpeaker(b)
    if(session.read().stage==='saved'&&!document.hidden&&!getState().panel&&encounters.current(current.identity)){
      followUp?.({person:b,identity:current.identity,at:performance.now(),x:pair.a.x,z:pair.a.z})
    }
  }
  const session=createPortraitSession({id,card,place,memory:keepsakes,live,inspect,release})
  function aim(cam,{ax,az,base:floor,lens,model}){
    if(cam!==camera||active!==guest||!model?.visible||lens!==phoneLens||!lens.active||!lens.selfie)return false
    // Compose directly into the shared camera only after a clear view was
    // found. If someone rotates behind a wall let the normal clipped selfie
    // camera take over. Never drag a player or a pedestrian to fix the shot.
    const {yaw,pitch}=lens
    const offset=selfOffset()
    if(!last||blocked||last.ax!==ax||last.az!==az||last.floor!==floor||
      last.yaw!==yaw||last.pitch!==pitch||last.aspect!==cam.aspect||last.fov!==cam.fov||last.offset!==offset){
      // Sitting on the ground or crouching lowers the player's actual
      // eye line. Follow the rig without changing either foot position.
      const player={...a,x:ax,z:az,y:floor,offset}
      const proposed={...framing(player,b,base.yaw),yaw:base.yaw}
      probe.aspect=cam.aspect;probe.fov=cam.fov;probe.zoom=cam.zoom
      probe.updateProjectionMatrix()
      compose(probe,proposed,yaw,pitch)
      blocked=!pair.clear(probe.position,player)||!pair.clear(probe.position,b)
      if(blocked)return false
      layout=proposed
    }
    blocked=false
    compose(cam,layout,yaw,pitch)
    model.rotation.y=Math.atan2(cam.position.x-ax,cam.position.z-az)
    last={model,ax,az,floor,yaw,pitch,offset,aspect:cam.aspect,fov:cam.fov,at:performance.now()}
    return true
  }
  const guest={aim,shutter:session.shutter,finish:session.finish,cancel:session.cancel,
    frame:()=> <PairFrame session={session}/>,result:image=><PairResult session={session} image={image}/>}
  active=phoneLens.guest=guest
  const listen=(target,type,fn)=>target.addEventListener(type,fn,{signal:controller.signal})
  listen(window,'pagehide',session.cancel)
  // Saving the preview can send focus to the browser's file picker.
  listen(window,'blur',()=>{if(phoneLens.active)session.cancel()})
  listen(document,'visibilitychange',()=>{if(document.hidden)session.cancel()})
  listen(window,'sz-friend-ended',e=>{if(e.detail?.id===id)session.cancel()})
  off=notebook.subscribe(changed=>{
    if((changed===null||changed===id)&&!encounters.current(current.identity))session.cancel()
  })
  timer=setInterval(session.tick,150)
  handoff()
  set({panel:'phone'})
  return ''
}
