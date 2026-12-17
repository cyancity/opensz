import {field} from '../../mods/activities/ui/field.js'
import {captureStreet} from '../../feedback/Feedback.jsx'

// Bind the invitation when opening the camera, before a shutter press can
// race a cancellation or a different invitation (even for the same peer).
export function portraitFor(lens){
  const pair=lens.pair
  return pair?{pair,id:pair.id}:null
}

export async function capturePhoto(lens,portrait,postcards,current){
  const pair=portrait?.pair??null,guest=lens.guest
  const shot=field.shutter()
  const format=pair?.photoFormat?.()
  let check,ticket,exposed=false
  function verify(){
    if(!current()||!lens.active||document.hidden||(lens.pair??null)!==pair||
      (pair&&(pair.id!==portrait.id||!pair.started||guest||lens.guest)))throw Error('closed')
  }
  // A local, per-shutter hint for the two existing rigs. It cannot grant
  // permission or prolong the invitation. Only expose() consumes consent.
  const exposure=pair?{pair}:null
  if(exposure)lens.exposure=exposure
  try{
    const image=await captureStreet(()=>{
      verify()
      if(exposed||pair&&!pair.valid())throw Error('expired')
      if(format!==pair?.photoFormat?.())throw Error('resized')
      check=postcards.shutter(!!pair)
      verify()
      if(pair&&!pair.expose())throw Error('cancelled')
      shot?.expose()
      ticket=guest?.shutter()
      exposed=true
      return format
    },format??'full')
    // expose() consumes the permission. Never renew it or infer the photo
    // type from a later lens, a task mode, or the presence of an NPC.
    verify()
    if(!exposed||!image)throw Error('empty')
    if(guest&&guest===lens.guest)guest.finish(ticket,image)
    postcards.finish(check,image)
    shot?.finish(image)
    return {image,player:!!pair}
  }catch(error){
    if(current())postcards.clearPreview()
    throw error
  }finally{
    if(exposure&&lens.exposure===exposure)lens.exposure=null
  }
}
