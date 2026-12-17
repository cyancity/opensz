import { pedestrianGround } from '../avenue/walkSafety.js'
import { kerbStopBlocked } from '../avenue/curbside/layout.js'
import { clearOfBay } from '../avenue/boulevardDetails.js'
import { onAvenue, roadZ } from '../avenue/axis.js'
import { onMallCourt } from '../avenue/parkingBays.js'
import { blockedByTraffic } from '../avenue/mobileCollision.js'
import { bridgeHeightAt, solidAt } from '../collision/world.js'
import { expoGround } from '../geo/centralPlazaLayout.js'
import { accessible } from '../motoring/rescueParking.js'

// A valid exit can still land on a road in an emergency. Do not offer a
// hangout there. Check both ends and both sides, not only the driver's door.
function offRoad(x, z) {
  if (!pedestrianGround(x, z) || onMallCourt(x, z) || expoGround(x, z) > .001 ||
      bridgeHeightAt(x, z) || kerbStopBlocked(x, z)) return false
  if (!onAvenue(x, z, 2)) return true
  return clearOfBay(x, z > roadZ(x, 1) ? 1 : -1)
}

export function carOffRoad(car) {
  const sn = Math.sin(car.yaw), cs = Math.cos(car.yaw)
  const length = Math.max(.485, car.spec.length / 10)
  const x = car.x / 5, z = car.z / 5
  for (const along of [-length, 0, length]) {
    for (const side of [-.22, 0, .22]) {
      const u = x + sn * along + cs * side, w = z + cs * along - sn * side
      if (!offRoad(u, w) || solidAt(u, w, .015) || blockedByTraffic(u, w, .06)) return false
    }
  }
  return true
}

export function safeAtDoor(pos, car) {
  return offRoad(pos[0], pos[1]) && accessible(pos, car) && carOffRoad(car)
}
