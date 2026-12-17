import {scopedKey} from '../../life/profiles.js'
import {view} from '../../guide/camera.js'
import {phoneLens} from '../../hand/state.js'
import {getState,sz} from '../../store.js'
import {postcards} from '../../postcard/runtime.js'
import {blocked} from '../soundwalk/runtime.js'
import {nearbyGesture} from '../soundwalk/sites.js'
import {locate} from './route.js'
import {createBook} from './book.js'

export function scene(i,getPeers){
  const reason=blocked().replace('取样','记录路标')||
    (phoneLens.active?'收起手机相机':postcards.getState().active?'先结束取景散步':'')
  const heading=sz.viewYaw==null?sz.yaw:sz.viewYaw+Math.PI
  const spot=locate(i,{pos:sz.pos,heading,camera:view.camera,reason,panel:!!getState().panel})
  const nearby=spot.here&&!!nearbyGesture(getPeers,sz.pos)
  return {...spot,nearby}
}
export const narrative=createBook({key:scopedKey('opensz-expo-last-train-v1'),scene})
