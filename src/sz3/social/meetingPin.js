import {sz} from '../store.js'
import {companionTarget} from './meetingPath.js'
import {markPlace} from '../life/navigation.js'

// The sheet closes after marking. Own the subscription for exactly as long as
// this pin, not as long as the button or the current scene is mounted.
export function markCompanion(circle,peer){
  const {id:self,mode,partner,people}=circle.read()
  if(!people.includes(peer))return null
  const {id,name}=peer
  const doc=globalThis.document,win=globalThis.window
  function valid(){
    const m=circle.read()
    if(doc?.hidden||m.stage!=='live'||m.mode!==mode||m.id!==self||id===self)return false
    // Restoring a visible avatar does not reopen their private conversation.
    if(mode==='direct'&&(m.partner!==id||m.chat==='connecting'))return false
    if(m.chat==='live'&&m.partner!==id&&m.partner!==partner)return false
    return m.people.some(p=>p.id===id&&p.name===name&&p.online&&!p.hidden)
  }
  if(!valid())return null
  const {point}=companionTarget(circle,id,sz.pos)
  if(!point)return null
  return markPlace(point,'碰面地点',revoke=>{
    const check=()=>{if(!valid())revoke()}
    const release=circle.subscribe(check)
    doc?.addEventListener('visibilitychange',check)
    win?.addEventListener('pagehide',revoke)
    check()
    return ()=>{
      release()
      doc?.removeEventListener('visibilitychange',check)
      win?.removeEventListener('pagehide',revoke)
    }
  })
}
