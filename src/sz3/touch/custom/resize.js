import {changePage,problem} from './editor.js'
import {editLayout,resolveLayout} from './layout.js'

export function resizeDirection({key,ctrlKey,altKey,metaKey}){
  if(ctrlKey||altKey||metaKey)return 0
  if(key==='+'||key==='=')return 1
  return key==='-'?-1:0
}

// Scale is relative to the active layout, including global sizing and compact
// mode. Leave the anchor untouched so an unmoved key keeps following its base.
export function resizeChange(draft,view,slot,direction){
  const reject=reason=>({draft,error:problem[reason]||'无法调整大小'})
  const {profile}=draft
  const {page,layout,status,reason}=resolveLayout(view,profile)
  if(!layout||reason==='profile')return reject(reason)
  if(status==='fallback')return reject('fallback')
  if(!Object.hasOwn(layout.buttons,slot))return reject('slot')
  if(direction!==1&&direction!==-1)return reject('change')

  const width=layout.buttons[slot].width
  const current=profile.pages[page]?.[slot]?.scale??1
  if(direction<0&&(width<=44||current<=.6))return reject('minimum')
  if(direction>0&&current>=1.3)return reject('maximum')
  let percent=Math.min(130,Math.max(60,Math.round(current*100)+direction*5))
  // A stored scale can be well below the 44px floor after a settings change.
  // Skip invisible steps so a single tap produces exactly one visible edit.
  if(direction>0&&width===44&&percent<=100){
    const base=resolveLayout(view,{...profile,pages:{}}).layout.buttons[slot]
    while(percent<=100&&Math.round(base.width*(percent/100))<=44)percent+=5
  }
  const result=editLayout(view,profile,slot,{scale:percent/100})
  if(!result.ok)return reject(result.reason)
  if(result.layout.buttons[slot].width===width)return reject(direction>0?'maximum':'minimum')
  return {draft:changePage(draft,page,result.profile)}
}
