import {useLayoutEffect,useMemo} from 'react'
import {addAfterEffect,useFrame} from '@react-three/fiber'
import {getState} from '../../sz3/store.js'
import {permit} from './permit.js'
import {aim,cameraBackup,inside,tripod} from './framing.js'
import {currentCamera,panelId} from './session.js'
import {refreshPeers} from './watch.js'

const live=phase=>['loading','ready','count','shoot'].includes(phase)
function unobstructed(gl,scene){
  const canvas=gl.domElement
  if(!canvas?.isConnected||canvas.width<32||canvas.height<32||gl.getRenderTarget()||
    gl.getContext().isContextLost()||document.querySelector('.sz-entry:not([hidden])'))return false
  // Fail closed if a renderer still owns the normal companion or a badge.
  // No guessing who a label belongs to, and no destructive edits to the scene.
  let clean=true
  scene.traverseVisible(item=>{
    if(item.name==='同行 · 名牌'||item.name?.startsWith('同行 #'))clean=false
  })
  return clean
}

function makePreview(){
  let pending=null,actors=null,loading=null,broken=false
  const backup=cameraBackup()
  function reset(){
    pending=null
    backup.restore()
    actors?.dispose()
    actors=null
    broken=false
  }
  function draw({gl,scene,camera},dt,controls){
    const session=currentCamera()
    if(!session){if(actors||broken)reset();return}
    const snapshot=session.getState()
    if(!live(snapshot.phase)||document.hidden||getState().panel!==panelId){
      actors?.clear()
      return
    }
    if(snapshot.phase==='shoot')refreshPeers()
    const pair=snapshot.mode==='pair'
    const peer=pair?permit.approved(snapshot.ticket):null
    if(pair&&!peer){actors?.clear();session.fail('同伴已离开或撤回，未拍照。');return}
    if(snapshot.mode!=='view'&&!actors){
      if(broken)return session.fail('角色暂时无法载入，可切回当前视角。')
      if(!loading){
        const task=import('./cast.js').then(({createCast})=>{
          if(loading===task&&currentCamera()===session&&session.getState().mode!=='view')actors=createCast(scene)
        }).catch(()=>{if(loading===task)broken=true}).finally(()=>{if(loading===task)loading=null})
        loading=task
      }
      return
    }
    try{
      if(snapshot.mode==='view'){
        actors?.clear()
        if(snapshot.angle){
          backup.save(camera)
          camera.rotateY(-snapshot.angle*Math.PI*.58)
          camera.updateMatrixWorld(true)
        }
      }else{
        const walk=controls.current.walk
        const self=actors.self(walk,getState())
        const members=pair?[self,peer]:[self]
        backup.save(camera)
        const orbit=snapshot.angle*(pair?.53:Math.PI)
        const aimed=aim(camera,tripod(members,camera.aspect,orbit))
        if(!aimed||!members.every(m=>inside(camera,m))){
          actors.clear()
          backup.restore()
          return session.fail('当前取景太窄。靠近一些，或试试横屏。')
        }
        actors.show(members,getState().appearance,dt,camera,snapshot.gesture)
      }
      if(snapshot.phase==='loading'||snapshot.phase==='shoot'){
        pending={session,snapshot,gl,scene,before:gl.info.render.frame}
      }
    }catch{
      actors?.clear()
      backup.restore()
      session.fail('当前取景不可用，请换个位置重试。')
    }
  }
  function after(){
    backup.restore()
    const work=pending
    pending=null
    if(!work||document.hidden||getState().panel!==panelId)return
    const {session,snapshot,gl,scene,before}=work
    if(currentCamera()!==session||session.getState()!==snapshot)return
    try{
      if(before===gl.info.render.frame||gl.info.render.calls<=0||!unobstructed(gl,scene))return
      if(snapshot.phase==='shoot')refreshPeers()
      session.after(snapshot,gl.domElement)
    }catch{session.fail('画面暂不可用，请稍后重试。')}
  }
  return {draw,after,dispose(){loading=null;reset()}}
}

// CityRenderer remains the only renderer. Its priority is 1. A temporary
// tripod lens is restored immediately after that frame, even while editing.
export function MementoFrame({controls}){
  const rig=useMemo(()=>makePreview(),[])
  useLayoutEffect(()=>{
    const off=addAfterEffect(rig.after)
    return ()=>{off();rig.dispose()}
  },[rig])
  useFrame((state,dt)=>rig.draw(state,dt,controls),.96)
  return null
}
