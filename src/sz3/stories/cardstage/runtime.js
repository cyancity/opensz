import {getState,sz} from '../../store.js'
import {motion,parkedAt} from '../../contact.js'
import {drive} from '../../../drive/store.js'
import {scopedKey} from '../../life/profiles.js'
import {isPaused} from '../../screen/pause.js'
import {blockedByTraffic} from '../../avenue/mobileCollision.js'
import {atSite,routeHint,companion} from './sites.js'
import {createNotebook} from './notebook.js'

function blocked(){
  const s=getState()
  if(isPaused())return '请返回街景'
  if(drive.mode!=='walk'||drive.bicycle||drive.vehicle||s.ride)return '下车后再动手'
  if(s.job||s.task?.until||s.delivery)return '先完成手头的工作'
  if(s.route)return '带路结束后再动手'
  if(s.portrait||drive.photoActive||motion.air||motion.queued||motion.stun||
    motion.respawn||motion.height>.04||s.hp<=0)return '请站稳再试'
  if(parkedAt(...sz.pos,.071)||blockedByTraffic(...sz.pos,.071))return '请离开车辆旁边'
  return ''
}
export const cardStage=createNotebook({
  key:scopedKey('opensz-futian-card-stage-v1'),
  here:id=>atSite(id,sz.pos,blocked()),
  mayCarry:()=>!blocked(),
})

export function readScene(id,getPeers){
  const s=getState(),reason=blocked(),heading=sz.viewYaw==null?sz.yaw:sz.viewYaw+Math.PI
  const spot=routeHint(id,sz.pos,heading,reason)
  const peer=spot?.ready?companion(getPeers,sz.pos):null
  return {spot,peer,blocked:reason,panel:!!s.panel,occupied:!!(s.task||s.route||s.job||s.delivery)}
}
