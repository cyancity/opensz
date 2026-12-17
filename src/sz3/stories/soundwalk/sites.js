import {walkable} from '../../../maps/streetGrid.js'
import {roadZ, EDGE, WALK_Y} from '../../avenue/axis.js'
import {pedestrianGround} from '../../avenue/walkSafety.js'
import {solidAt, sweepAt} from '../../collision/world.js'
import {streetFloorAt} from '../../geo/streetFloor.js'
import {directionTo} from '../../hud/markers.js'
import {gestureNames, poseNames} from '../../social/pose.js'

export const sites = Object.freeze({
  street: {name:'福田站南侧', target:[-91.55,-195.76], span:1.75, tip:'站在深南大道南侧人行道上，抬头能看见基金大厦。'},
  shelter: {name:'福田站公交亭', target:[-98.6,-195.76], span:2, tip:'沿同侧人行道向西走，在候车亭旁停下。不用过马路。'},
})

export function atSite(stage, [x,z], blocked = false) {
  const site = sites[stage]
  if (!site || blocked || !Number.isFinite(x) || !Number.isFinite(z)) return false
  const offset = z - roadZ(x,1) - EDGE
  if (Math.abs(x-site.target[0]) > site.span || offset < .29 || offset > 1.92) return false
  // Leave the raised tactile guidance strip clear. Only the surface-level
  // south pavement may supply a clip, never a passing bus, ledge or overpass.
  if (offset > 1.045 && offset < 1.205) return false
  return walkable(x,z) && pedestrianGround(x,z) === WALK_Y &&
    streetFloorAt(x,z) === WALK_Y && !solidAt(x,z,.055)
}

export function routeHint(stage, pos, heading, blocked = '') {
  const site = sites[stage]
  if (!site) return null
  const [x,z] = pos
  const m = Math.round(5*Math.hypot(site.target[0]-x,site.target[1]-z))
  const ready = atSite(stage,pos,blocked)
  const arrow = directionTo(pos,site.target,heading)
  const distance = m < 1000 ? m+' 米' : (m/1000).toFixed(1)+' 公里'
  const label = blocked || (ready ? '可以取样' : m < 5 ? '挪到盲道旁的空地' : arrow.label+' · '+distance)
  return {ready,label,glyph:ready?'◎':arrow.glyph,name:site.name}
}

// Read the nearest eligible street companion only. A pose offers a local
// variation the player may choose. It never submits anything for the peer.
export function nearbyGesture(getPeers, [x,z]) {
  if (typeof getPeers !== 'function' || !Number.isFinite(x) || !Number.isFinite(z)) return null
  try {
    const rows = getPeers()
    if (!Array.isArray(rows)) return null
    let best = 2.4, result = null
    const floor = streetFloorAt(x,z)
    for (const entry of rows.slice(0,8)) {
      const p = entry?.state
      if (p?.scene !== 'street' || p.car || entry.online === false) continue
      if (![p.x,p.y,p.z].every(Number.isFinite) || Math.abs(p.y-floor) > .24) continue
      const action = poseNames[p.pose] ?? p.pose
      if (action === 'drive' || action === 'stun') continue
      const d = Math.hypot(p.x-x,p.z-z)
      if (d > best || sweepAt(x,z,p.x,p.z,.018,.245,.245) < 1) continue
      const gesture = gestureNames[p.gesture] ?? p.gesture
      best = d
      result = gestureNames.includes(gesture) && gesture ? gesture : 'near'
    }
    return result
  } catch {
    return null
  }
}

export function companion(getPeers,pos) {
  const gesture=nearbyGesture(getPeers,pos)
  if (!gesture) return null
  const echo = gesture === 'clap' || gesture === 'dance' || gesture === 'like'
  const soft = gesture === 'wave' || gesture === 'heart' || gesture === 'sit'
  return echo ? 'echo' : soft ? 'rest' : 'near'
}
