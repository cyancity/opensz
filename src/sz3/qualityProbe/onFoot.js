import {gesturePose} from '../avatar/gestures.js'
import {playerFloorAt} from '../geo/streetFloor.js'
import {motion} from '../contact.js'
import {solidAt} from '../collision/world.js'
import {XMIN,XMAX,ZMIN,ZMAX,streetTerrain} from '../../maps/streetGrid.js'

export function footRead(x,z,yaw){
  const {height,air,up,grace}=motion
  const {lean,slide,slideJump}=gesturePose
  return {height,air,up,grace,floor:playerFloorAt(x,z,yaw),lean,slide,slideJump}
}

export function edgeStart({x,z,yaw}){
  if(!Number.isFinite(x+z+yaw)||x<=XMIN+2||x>=XMAX-2||z<=ZMIN+2||z>=ZMAX-2||
     !streetTerrain(x,z)||solidAt(x,z,.071,0))throw new RangeError('起点必须在可步行地面')
  return {x,z,yaw}
}
