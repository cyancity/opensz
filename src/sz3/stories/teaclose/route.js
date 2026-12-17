import {streetTerrain} from '../../../maps/streetGrid.js'
import {LOC_MAP, nearestLocation} from '../../locations.js'
import {solidAt, sweepAt} from '../../collision/world.js'
import {pedestrianGround} from '../../avenue/walkSafety.js'
import {streetFloorAt} from '../../geo/streetFloor.js'
import {directionTo} from '../../hud/markers.js'

// Use the actual shop's front and its existing interaction rules. A waypoint
// gives bearings only. Never acquire the navigation pin or a shop transaction.
export const counter = LOC_MAP.shop_milktea
const [u,v] = counter.pos
const front = counter.front
const windowX = front.x + front.nx*.1, windowZ = front.z + front.nz*.1

export function atCounter([x,z], blocked = '') {
  if (blocked || !Number.isFinite(x) || !Number.isFinite(z) || Math.hypot(x-u,z-v) > 1) return false
  // Use the street walker's terrain mask. The coarser map mask also covers
  // the west end of this window where the official walking route terminates.
  if (!streetTerrain(x,z) || !pedestrianGround(x,z) || solidAt(x,z,.071)) return false
  if (Math.abs(streetFloorAt(x,z) - streetFloorAt(u,v)) > .03) return false
  return nearestLocation(x,z,3.5**2) === counter.id && sweepAt(x,z,windowX,windowZ,.025,.24,.23) === 1
}

export function spot(pos, yaw, blocked = '') {
  const ready = atCounter(pos, blocked)
  const metres = Math.round(5*Math.hypot(pos[0]-u,pos[1]-v))
  const {glyph,label} = directionTo(pos,counter.pos,yaw)
  const distance = metres < 1000 ? metres + ' 米' : (metres/1000).toFixed(1) + ' 公里'
  return {ready, glyph:ready ? '◎' : glyph, label:blocked || (ready ? '已到茶档' :
    metres < 6 ? '移到橱窗正面' : label + ' · ' + distance)}
}
