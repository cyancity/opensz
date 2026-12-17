import { EDGE, START, END, SHELTERS, STOPS, roadZ, junctionAt, turnAt } from '../avenue/axis.js'
import { mulberry } from './streetLayout.js'
import {clearOfBay} from '../avenue/boulevardDetails.js'

// The Futian Station and Haitian crossings are underground. Do not place a
// generic footbridge, lift shaft or overhead collision box on either sightline.
export const BRIDGES = [-692, -472]
const underBridge = x => BRIDGES.some(b => Math.abs(x - b) < .85)

// 龙门架位于停止线上游。若立柱刚好落在分流口，向来车一侧退至完整路肩。
export function gantryAt(stop,d) {
  let x=stop.x-d*(stop.half+(stop.name==='益田路'?6.7:8.4))
  for(let i=0;i<32 && turnAt(x,roadZ(x,d)+d*1.79,.32);i++) x-=d*.25
  return x
}
const signs = [-1,1].map(d=>STOPS.map(s=>gantryAt(s,d)))
const nearSign = (x,d,r) => signs[d<0?0:1].some(g=>Math.abs(g-x)<r)

// 一段路缘长 7.2m，首尾也须避开转向车道，不能只查中心点。
export function avenueBeds(d) {
  const beds=[]
  for(let x=START+1;x<END;x+=1.44) {
    if(junctionAt(x,.72)) continue
    const z=roadZ(x,d)
    let hasInner=true, hasOuter=true
    for(const dx of [-.72,-.36,0,.36,.72]) {
      const axis=roadZ(x+dx,d)
      if(turnAt(x+dx,axis-d*(EDGE+.28),.4)) hasInner=false
      if(turnAt(x+dx,axis+d*(EDGE+.19),.32)) hasOuter=false
    }
    if(!hasInner && !hasOuter) continue
    beds.push({x,z,inner:z-d*(EDGE+.34),outer:z+d*(EDGE+.23),hasInner,hasOuter,
      hedge:hasOuter && Math.abs(x%7.2)>1.3 && clearOfBay(x,d,.72)})
  }
  return beds
}

// 相同的布置交给合批渲染和碰撞。分向独立抽样，避免改动花瓣颜色导致树位变化。
export function avenueTrees(d) {
  const rand = mulberry(420 + d)
  const trees = []
  for (let x = START + 2.4; x < END; x += 4.8) {
    if (junctionAt(x, 1.8) || (d === 1 && x > -94 && x < -86)) continue
    const k = .84 + rand() * .29
    const yaw = rand() * Math.PI
    const z = roadZ(x,d)+d*(EDGE+.33)
    // The south-side eastward view from Investment Building shows a clear
    // kerb in front of the first forked light, not a line of palm trunks.
    const stopFront=d===1 && x>=-135.5 && x<=-120
    if (!stopFront && !underBridge(x) && !turnAt(x,z,.35) && !nearSign(x,d,.85) && clearOfBay(x,d,.12)) {
      trees.push({ x, z, k, yaw, palm: true })
    }
    if (rand() >= .66) continue
    const ox = x + 2.1
    const color = rand() > .34 ? '#4c8b40' : '#3d7c4a'
    const angle = rand() * Math.PI
    if (d === 1 && ox > -96 && ox < -84) continue
    // 外侧树与候车亭后窗同一轴线，按檐口和树冠半径留空，天桥两端让开电梯。
    if (SHELTERS.some(([sx]) => Math.abs(ox - sx - d * 2) < 2.7)) continue
    if (BRIDGES.some(b => Math.abs(ox - b) < 1.5)) continue
    const oz = roadZ(ox,d)+d*(EDGE+1.81)
    if (junctionAt(ox,1.3) || turnAt(ox,oz,.55)) continue
    trees.push({ x: ox, z: oz, k, yaw: angle, color, palm: false })
  }
  return trees
}

export function avenueLamps(d) {
  const lamps = []
  for (let x = START + 4.8; x < END; x += 9.6) {
    if (junctionAt(x, .8) || underBridge(x) || (d === 1 && x > -96 && x < -84)) continue
    const z = roadZ(x,d) + d*(EDGE+.215)
    if (turnAt(x,z,.24) || nearSign(x,d,.42) || !clearOfBay(x,d,.12)) continue
    lamps.push({ x, z })
  }
  return lamps
}
