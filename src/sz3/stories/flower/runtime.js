import {sz,getState} from '../../store.js'
import {scopedKey} from '../../life/profiles.js'
import {blocked} from '../soundwalk/runtime.js'
import {createJournal} from './journal.js'
import {reached,guide,suggestion} from './route.js'

export const flower=createJournal({
  key:scopedKey('opensz-futian-flower-v1'),
  here:stage=>reached(stage,sz.pos,blocked()),
})

export function readScene(stage,getPeers){
  const yaw=sz.viewYaw==null?sz.yaw:sz.viewYaw+Math.PI
  const reason=blocked()
  const spot=guide(stage,sz.pos,yaw,reason)
  const peer=spot?.ready&&stage!=='offer'?suggestion(getPeers,sz.pos):''
  return {stage,spot,blocked:reason,panel:!!getState().panel,peer}
}
