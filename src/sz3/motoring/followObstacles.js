import { CollisionGrid } from '../collision/grid.js'
import { streetFurniture } from '../collision/streetLayout.js'
import { avenueTrees } from '../collision/avenueLayout.js'
import { sweepAt } from '../collision/world.js'
import { ROAD_Y, WALK_Y } from '../avenue/axis.js'
import { addParks } from '../collision/architecture.js'
import { METRO_LAYOUT } from '../collision/metroLayout.js'
import { SHOP_LAYOUT, shopWindow } from '../geo/shopSigns.js'
import { hotelTrees } from '../geo/wongteeLayout.js'
import { forecourtPalms } from '../geo/wongteeSurvey.js'

// Shared by the street cameras only. Never register these solid-looking
// silhouettes in the movement, navigation or vehicle collision layers.
let overhangs
function buildOverhangs() {
  const grid = new CollisionGrid()
  const { trees, lamps } = streetFurniture()
  // StreetDepth's widest banyan LOD reaches .81s, with another 6.9%
  // horizontal variation. Leave clearance for the lowest branch and kerbs.
  for (const { x, z, s } of trees) {
    grid.pole(x, z, .87 * s, 1.75 * s, .53 * s)
  }
  for (const { x, z, ry } of lamps) {
    grid.box(x + Math.sin(ry) * 0.35, z + Math.cos(ry) * 0.35,
      0.14, 0.74, 1.62, ry, 1.34)
  }
  // Avenue 的棕榈叶和外侧团簇树冠；高度与 sweepAt 一样相对路面。
  for (const side of [-1, 1]) {
    for (const { x, z, k, palm } of avenueTrees(side)) {
      if (palm) {
        grid.pole(x, z, 1.1 * k, 3 * k, WALK_Y - ROAD_Y + 1.65 * k)
      } else {
        grid.pole(x, z, 1.24 * k, 1.61 + k, 1.61 - WALK_Y - .64 * k)
      }
    }
  }
  // Reuse the park scatter, including its skips. The render cone is 1.1s
  // wide in radius and starts 1.3s above the park, well above a walker.
  addParks({pole(x,z,r){
    const s=r/.18
    return grid.pole(x,z,1.1*s,3.9*s,1.3*s-.075)
  }})
  for(const [x,z] of hotelTrees){
    const h=(7.65+.6*Math.sin(z))/5
    grid.pole(x/5,z/5,.53*h,1.11*h,.304*h)
  }
  for(const [x,z,h] of forecourtPalms){
    const lift=z< -231?.724/5:0
    grid.pole(x/5,z/5,.54*h/5,lift+1.1*h/5,lift+.62*h/5)
  }
  // The metro collision hull ends at the glass. Only the projecting cap
  // belongs here. Its sign and pole are already in the static world.
  for(const m of METRO_LAYOUT)grid.box(m.x,m.z,1.26,.86,.62,m.yaw,.55)
  // Same local front normal and fascia/cap offsets as Signs.jsx. For a
  // downward boom the projecting lip can be hit before the building wall.
  for(const sign of SHOP_LAYOUT){
    const {x,z,yaw,w,h,yc,locId}=sign
    const nx=Math.sin(yaw),nz=Math.cos(yaw)
    const y=yc-shopWindow(sign).base
    const half=h/2+(locId?.024:.05),mid=y-(locId?.012:0)
    grid.box(x-nx*.03,z-nz*.03,w+(locId?.028:.1),.164,mid+half,yaw,mid-half)
    if(!locId)grid.box(x+nx*.02,z+nz*.02,w*.7,.22,y+h/2+.095,yaw,y+h/2+.045)
  }
  return grid
}

const overhead={shape:null}
export function followSweep(ax, az, bx, bz, radius, y, endY, contact=null) {
  const solid = sweepAt(ax, az, bx, bz, radius, y, endY, contact)
  if (!solid) return 0
  overhangs ??= buildOverhangs()
  const upper=overhangs.sweep(ax,az,bx,bz,radius,y,endY,contact?overhead:null)
  if(upper>=solid)return solid
  if(contact)contact.shape=overhead.shape
  return upper
}
