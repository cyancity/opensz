// Scene coordinates are u. Convert the drive state at this boundary only.
export const RANGE = 8 / 5
const ENTER = 4
const distance = ([x,z], p) => Math.hypot(p.x-x, p.z-z)

export function carPoint(v) {
  return {x:v.x/5, z:v.z/5, y:(v.groundY ?? .061) + (v.y || 0)/5 + .43}
}

// Match SzDrive's F key selection, including its preference for the called car.
// A second label for another parked car would promise an impossible action.
export function boardingCar(pos, fleet, called) {
  if (called && distance(pos,carPoint(called)) < ENTER) return called
  let best = null, limit = ENTER
  for (const v of fleet) {
    const d = distance(pos,carPoint(v))
    if (d < limit) { limit = d; best = v }
  }
  return best
}

export function targets(pos, car, called, place, pedestrian, floorAt, seat, greeting='挥手') {
  const result = []
  function add(kind, action, point, far=false) {
    const d = distance(pos,point)
    if (!Number.isFinite(d) || (!far && d > RANGE + 1e-9)) return
    result.push({kind, action, x:point.x, z:point.z, y:point.y ?? floorAt(point.x,point.z)+.44,
      metres:Math.round(d*5)})
  }
  if (called && called.condition !== 0 && called !== car)
    add('car','找车',carPoint(called),true)
  else if (car && car.condition !== 0)
    add('car','上车',carPoint(car),car===called)
  if (place) {
    const [x,z] = place.pos
    add('place','交互',{x,z})
  }
  if (pedestrian) {
    const {x,y,z} = pedestrian
    add('person',greeting,{x,z,y:Number.isFinite(y) ? y+.44 : undefined})
  }
  if (seat) add('seat','坐下',{x:seat.x,z:seat.z,y:seat.floor+seat.height+.14})
  return result
}

// Player's horizontal forward is (-sin yaw,-cos yaw), right is (cos yaw,-sin yaw).
export function bearing([x,z], yaw, p) {
  const dx=p.x-x, dz=p.z-z, s=Math.sin(yaw), c=Math.cos(yaw)
  return {right:dx*c-dz*s, forward:-dx*s-dz*c}
}

export function arrivalText(pos, yaw, v, name, touch, learned) {
  const point=carPoint(v), {right,forward}=bearing(pos,yaw,point)
  const sector = Math.round(Math.atan2(right,forward)*4/Math.PI)
  const side=['前方','右前方','右侧','右后方','身后','左后方','左侧','左前方'][(sector+8)%8]
  const d=distance(pos,point)
  const next=d>=ENTER ? '走近车辆' : learned ? '' : touch ? '点「上车」开走' : '按 F 上车'
  const title=Array.from(String(name || '试驾车')).slice(0,16).join('')
  return title+'已到你'+side+' '+Math.round(d*5)+'m'+(next?'，'+next:'')
}
