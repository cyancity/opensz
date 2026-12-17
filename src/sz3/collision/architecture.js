import osm from '../../sz/futian-osm.json' with { type: 'json' }
import poi from '../../sz/futian-poi.json' with { type: 'json' }
import { onAvenue } from '../avenue/axis.js'
import { S, XMIN, XMAX, ZMIN, ZMAX } from '../streetData.js'

import {addWongtee} from '../geo/wongteeLayout.js'
import {forecourtPalms} from '../geo/wongteeSurvey.js'
import {addCentralPlazaColliders} from '../geo/centralPlazaLayout.js'
import {addExpoColliders} from '../geo/expoLayout.js'
import {resolveLandmarkHeights} from '../geo/landmarkHeights.js'

function center(p) {
  let x = 0, z = 0
  for (const q of p) { x += q[0]; z += q[1] }
  return [x / p.length * S, z / p.length * S]
}
const inMap = (x, z, pad = 0) => x >= XMIN-pad && x <= XMAX+pad && z >= ZMIN-pad && z <= ZMAX+pad

export function addBuildings(grid) {
  for (const {h,baseM,p} of resolveLandmarkHeights(osm.buildings,poi.buildings)) {
    if (h*S>=.6 && inMap(...center(p))) grid.polygon(p.map(([u,v])=>[u*S,v*S]),h*S,baseM*S)
  }
}

// 皇庭前庭棕榈的低树池与树干分开。只标记同心的低底座，保留高石台和护栏。
function addForecourt(grid) {
  const palmAt=(x,z)=>forecourtPalms.some(([mx,mz])=>mx/5===x && mz/5===z)
  addWongtee({
    polygon:grid.polygon.bind(grid),
    pole(x,z,...args){
      const s=grid.pole(x,z,...args)
      if(palmAt(x,z))s.impactKind='tree'
      return s
    },
    box(x,z,...args){
      const s=grid.box(x,z,...args)
      if(!s.base && s.top<=.06 && palmAt(x,z))s.rideOver=true
      return s
    },
  })
}

export function addLandmarks(grid) {
  addForecourt(grid)
  addCentralPlazaColliders(grid)
  // GLB 轮廓和柱距来自 tools/blender，按 GlbLandmarks.jsx 的平移和 0.2 缩放放置。
  // 会展中心北广场内凹，碰撞沿街景的实际外墙、台阶和种植台边缘布置。
  addExpoColliders(grid)
  // 平安金融中心：裙楼比主塔宽，勿按天台尺寸收窄底部。
  grid.box(-91, -70, 30, 26, 4.8)
  grid.box(-91, -70, 22, 18.4, 6.2, 0, 4.8)
  let base = 4.8
  for (const [w, h] of [[13.2,26],[12.2,44],[11,60],[9.8,75],[8.6,89],[7.4,101],[6.2,113.2],[.64,119.8]]) {
    grid.box(-91, -70, w, w, h, 0, base)
    base = h
  }
  // 市民中心：翼楼、柱廊与主楼；北侧大屋檐下地面通行。
  grid.box(-4.6, -280.592, 79.704, 13.728, 4)
  grid.pole(-4.6, -283.76, 3.4, 5.2)
  grid.box(-4.6, -286.4, 97.2, 26.4, 11.2, 0, 4.56)
  for (const d of [-1, 1]) {
    grid.box(-4.6 + d*38.88, -282.44, 6.8, 6.8, 12)
    for (let i = 0; i < 26; i++) grid.pole(-44.452 + 79.704*i/25, -280.592 + d*6.984, .22, 4)
  }
  // 印力中心使用建模时的 OSM 原边界（整米、去重收尾），避免凸包封住南面三个凹口。
  const raw = osm.buildings.find(b => b.n === '印力中心').p.slice(0, -1)
    .map(([x,z]) => [Math.round(x), Math.round(z)])
  const [cx, cz] = center(raw)
  grid.polygon(raw.map(([x,z]) => [-996.4 + x*S - cx, -307.9 + z*S - cz]), 3.86)
  grid.box(-996.4, -291.04, 8, 1.6, 1.8)
  grid.box(-996.4, -290.58, 9.2, 2, 2.04, 0, 1.8)
  grid.box(-994.4, -306.7, 39.9, 33.5, 3.65, 0, 3.6)
  // 坡道低端和栏杆实心，高端保留足够净空从下面经过。
  for (let i = 0; i < 34; i++) {
    const x = -979.9 - i, y = .25 + 3.5*(i+.5)/34
    grid.box(x, -288.1, 1, 4, y+.16, 0, Math.max(0, y-.51))
    for (const d of [-1, 1]) grid.box(x, -288.1 + d*1.9, 1, .14, y+.56, 0, y+.16)
  }
  // GarageEntrance 中的入口门厅距交互点向北 .57u。地点保持在门外。
  grid.box(-975.8, -294.77, .916, .33, .66)
}

function inside(p, x, z) {
  let hit = false
  for (let i = 0, j = p.length-1; i < p.length; j = i++) {
    const [a,b] = p[i], [c,d] = p[j]
    if ((b > z) !== (d > z) && x < (c - a) * (z - b) / (d - b) + a) hit = !hit
  }
  return hit
}

export function addParks(grid) {
  // 与 FutianScene.ParksAndWater 相同的确定性散布。只挡树干，树叶可以掠过镜头。
  let seed = 7, n = 0
  const rand = () => (seed = seed * 16807 % 2147483647) / 2147483647
  for (const {p} of osm.parks) {
    if (n >= 56) break
    if (!inMap(...center(p), 20)) continue
    const xs = p.map(q => q[0]), zs = p.map(q => q[1])
    const x0 = Math.min(...xs), z0 = Math.min(...zs)
    const w = Math.max(...xs) - x0, d = Math.max(...zs) - z0
    const tries = Math.min(90, Math.max(16, Math.floor(w*d / 2600)))
    let placed = 0
    for (let i = 0; i < tries && placed < 5 && n < 56; i++) {
      const x = x0 + rand()*w, z = z0 + rand()*d
      if (!inMap(x*S, z*S) || onAvenue(x*S, z*S, .7) || !inside(p, x, z)) continue
      const s = .75 + rand()*.6
      grid.pole(x*S, z*S, .18*s, 1.4*s).impactKind='tree'
      placed++
      n++
    }
  }
}
