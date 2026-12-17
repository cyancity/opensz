// Keep the allowlist independent of the private garage and user-imported
// models. This module is lazy-loaded with the workshop, never on restoration.
import city from '../cars/publicModels.js'
import sports from '../cars/models/gpt.js'
import {drive,onDrive} from '../drive/store.js'
import {browserStorage,installedCopy,libraryEvent,readLibrary,validatedWork} from './library.js'
import {getPreview,preview,testDriveModel} from './session.js'

const catalog=[...city,...sports]

export function prepareTrial(input,{consent,anchor,car=0,mission=0,findSpace,source='file'}={}){
  if(consent!==true)throw Error('需要本次试玩授权。')
  const mod=validatedWork(input)
  if(!anchor||![anchor.x,anchor.z,anchor.yaw].every(Number.isFinite))throw Error('请回到街面再试。')
  const selection=(items,index)=>{
    if(!Number.isInteger(index)||index<0||index>=Math.max(items.length,1))throw Error('请重新选择试玩内容。')
    return items[index]
  }
  const row=selection(mod.vehicles,car)
  const route=selection(mod.missions,mission)
  let vehicle
  if(row){
    const model=testDriveModel(row,catalog)
    const position=findSpace?.()
    if(!position)throw Error('这里没有空车位，换到空旷处再试。')
    vehicle={model,position}
  }
  return {source,mod,anchor:{x:anchor.x,z:anchor.z,yaw:anchor.yaw},vehicle,mission:route,step:0}
}

function changeReason(mod,{items,error}){
  if(error)return '无法核对本机作品'
  if(installedCopy(items,mod))return null
  return items.some(item=>item.id===mod.id)?'本机作品已更新':'本机作品已移除'
}

// Mounted for the lifetime of a library trial, independently of the dialog.
// A pending exit is final, even if the old work is reinstalled before dismount.
export function watchLibraryPreview(session,options){
  if(session?.source!=='library')return
  const {target=window,storage=browserStorage(),notify}=options
  let disposed=false,offDrive
  function dispose(){
    disposed=true
    target.removeEventListener('storage',changed)
    target.removeEventListener('pageshow',check)
    offDrive?.()
  }
  function check(){
    if(disposed||getPreview()!==session)return
    const reason=session.ending||changeReason(session.mod,readLibrary(storage))
    if(!reason)return
    // Changing the trial vehicle rebuilds the whole fleet, including an
    // ordinary car the player may be driving. Only the host handles exits.
    if(drive.vehicle||drive.mode!=='walk'){
      offDrive??=onDrive(check)
      if(!session.ending){
        session={...session,ending:reason}
        preview(session)
      }
      return
    }
    dispose()
    preview(null)
    notify(reason+'，已停用预览。')
  }
  function changed(event){
    if(libraryEvent(event,storage))check()
  }
  target.addEventListener('storage',changed)
  target.addEventListener('pageshow',check)
  check()
  return dispose
}
