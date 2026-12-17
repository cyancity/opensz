import { EDGE, WALK_Y, roadZ, slopeAt } from '../avenue/axis.js'
import { expoGate, streetAngle } from '../geo/expoMetro.js'
import { streetFloorAt } from '../geo/streetFloor.js'

// 1 u = 5 m。车头与 sz.yaw 一致，前向为 (sin(yaw), cos(yaw))。
const colors = ['#19bba2', '#ffba27', '#3987ed']
export const docks = []

function add(site, title, i, x, z, y, yaw) {
  docks.push({ id: `bike-${site}-${i + 1}`, title, x, z, y, yaw, color: colors[i] })
}

// 窄步道只占外缘一排，两车尾部相对，留出两端的起步空间。
function pair(site, title, x, z, y, yaw) {
  const dx = .27 * Math.sin(yaw), dz = .27 * Math.cos(yaw)
  add(site, title, 0, x - dx, z - dz, y, yaw - Math.PI)
  add(site, title, 1, x + dx, z + dz, y, yaw)
}

// 深南大道步道宽 2 u。按道路曲线定位，避开内侧停车带、
// 盲道（1.09–1.16）和行人生成带（1.18 ± .55）。
for (const [site, title, x, side = 1] of [
  ['futian', '福田枢纽东侧', -88.35],
  ['rail-bus', '福田站公交站北侧', -95.2, -1],
  ['civic-west', '市民广场西侧', -13.45],
  ['civic-east', '市民广场东侧', 7.2],
  ['civic-bus', '市民广场公交站', 43.35],
  ['gangxia', '岗厦北公交站', 138.4],
  // 停在站东行道树之间，东西向各留出骑行 5 m 后的制动距离。
  ['investment', '投资大厦公交站', -124.4],
  ['lake', '香蜜湖公交站', -484.8],
  ['xiangmi', '深南香蜜立交公交站', -688.9],
  ['zhuzilin', '竹子林公交站', -938.8],
]) {
  const z = roadZ(x, side) + side * (EDGE + 1.895)
  pair(site, title, x, z, WALK_Y, Math.atan2(1, slopeAt(x, side)))
}

// D 口沿中心五路东侧往南约 20 m 即可取车。保留福华路两侧原有车位。
pair('expo-d', '会展中心站 D 口', expoGate.x-.005, expoGate.z+4.2, expoGate.ground, streetAngle)
pair('fuhua-north', '会展中心站福华路北侧', 30.5, -95.095, .075, Math.PI / 2 + .017)
pair('fuhua', '会展中心站福华路南侧', 20, -82.055, .075, Math.PI / 2 + .018)

// 广场并排停，间距 1.35 m。会展北广场车头朝北，避开中央楼梯轴线。
function row(site, title, x, z, y, yaw, count) {
  for (let i = 0; i < count; i++) {
    add(site, title, i, x + (i - (count - 1) / 2) * .27, z, y, yaw)
  }
}
row('expo-west', '会展中心北广场西侧', -8.43, -29.18, .0674, Math.PI, 3)
row('expo-east', '会展中心北广场东侧', 8.3, -29.18, .0674, Math.PI, 3)
row('wongtee', '皇庭广场南门西侧', -10.7, -46.54, .0696, 0, 3)
row('hotel', '四季酒店南侧', -35.3, -46.27, .0674, 0, 2)

// 同一铺装标高才可取车。远离停靠点时不触发地表索引查询。
export function nearestDock(x, z, radius = .57) {
  if (!Number.isFinite(x) || !Number.isFinite(z) || !Number.isFinite(radius) || radius < 0) return null
  let nearest = null, best = radius * radius, floor
  for (const dock of docks) {
    const d2 = (dock.x - x) ** 2 + (dock.z - z) ** 2
    if (d2 > best || (nearest && d2 === best)) continue
    floor ??= streetFloorAt(x, z)
    if (dock.y !== floor) continue
    nearest = dock
    best = d2
  }
  return nearest
}
