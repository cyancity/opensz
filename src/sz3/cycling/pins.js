import { places, rider, station } from './session.js'
import { inSceneBounds, sceneDistanceMeters } from '../geo/scale.js'

export const bikeRevision = () => rider.revision

// 与街景共用 station(home)。借出时原位为空，临停时车辆仍带着原站名和编号。
// 只复制地图需要的值，选择离玩家最近的一辆实车作为整站的标记落点。
export function bikeStations([px, pz], area) {
  const groups = new Map()
  for (const home of places) {
    const bike = station(home)
    if (!bike) continue
    const {x, z} = bike
    if (!inSceneBounds(x,z) || (area && !area.contains(x,z))) continue
    const parked = bike !== home
    const key = parked ? bike.id : home.title
    const metres = sceneDistanceMeters(px,pz,x,z)
    const group = groups.get(key)
    if (!group) {
      const name = parked ? '临停单车' : '共享单车 · ' + home.title
      groups.set(key, {name, parked, count:1, metres, pos:[x,z]})
    } else {
      group.count++
      if (metres < group.metres) {
        group.metres = metres
        group.pos = [x,z]
      }
    }
  }
  return [...groups.values()].sort((a,b) => a.metres - b.metres)
}
