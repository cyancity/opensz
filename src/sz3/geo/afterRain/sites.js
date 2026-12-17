import { walkable } from '../../../maps/streetGrid.js'
import { EDGE, WALK_Y, SHELTERS, roadZ } from '../../avenue/axis.js'
import { pedestrianGround } from '../../avenue/walkSafety.js'
import { avenueTrees, BRIDGES } from '../../collision/avenueLayout.js'
import { streetFurniture, mulberry } from '../../collision/streetLayout.js'
import { solidAt } from '../../collision/world.js'
import { streetFloorAt } from '../streetFloor.js'
import { Y } from '../surfaceLevels.js'
import { shelterWater, forecourtWater } from './catchment.js'

// 只在挂载时读取街景。1 u = 5 m，半径覆盖水斑的最外层湿边。
function supported(x,z,y,d,r,eave=false) {
  // pedestrianGround 在普通街地只表示可步行，真实高度由 streetFloorAt 决定。
  if (!walkable(x,z) || !pedestrianGround(x,z) || streetFloorAt(x,z)!==y ||
    solidAt(x,z,r) || (!eave && solidAt(x,z,.09,.6))) return false
  if (!d) {
    // 弯道窄路缘可能从包围盒两个采样点间穿过，按圆周检查。
    for (let i=0;i<16;i++) {
      const a=i*Math.PI/8
      if (streetFloorAt(x+r*Math.cos(a),z+r*Math.sin(a))!==y) return false
    }
    return true
  }
  for (let i=-1;i<=1;i++) {
    const u=x+i*r
    const axis=roadZ(u,d)
    for (let j=-1;j<=1;j++) {
      const v=z+j*r
      const offset=(v-axis)*d-EDGE
      // 路缘花池、两排树之间的盲道和步道外沿。
      if (offset<.39 || offset>1.96 || (offset>1.07 && offset<1.18)) return false
      if (streetFloorAt(u,v)!==y || pedestrianGround(u,v)!==y) return false
    }
  }
  return true
}

export function treeSites() {
  const sites=[]
  const rand=mulberry(73291)
  function under(tree,d) {
    if (d && (BRIDGES.some(b=>Math.abs(tree.x-b)<2) ||
      SHELTERS.some(([s])=>Math.abs(tree.x-s-2*d)<2.45))) return
    const y=d ? WALK_Y : Y.paving
    const height=d ? (tree.palm ? 1.95*tree.k : 1.48-.43*tree.k) : .77*tree.s
    const radius=.135+rand()*.108
    const angle=rand()*Math.PI*2
    const seed=rand()
    const period=2.35+rand()*3.3
    if (rand()<(d ? .18 : .38)) return
    // 棕榈往外滴，外排树往内滴。普通路树取树冠下的空隙，失败就留白。
    for (let i=0;i<(d ? 1 : 3);i++) {
      const theta=angle+i*2.4
      const x=tree.x+(d ? .16*Math.cos(theta) : .415*tree.s*Math.cos(theta))
      const z=d ? roadZ(x,d)+d*(EDGE+(tree.palm ? .727 : 1.49)+.035*Math.sin(theta))
        : tree.z+.415*tree.s*Math.sin(theta)
      if (!supported(x,z,y,d,radius)) continue
      sites.push({x,y,z,height,radius,angle,seed,period})
      return
    }
  }
  for (const t of streetFurniture().trees) under(t,0)
  for (const d of [-1,1]) for (const t of avenueTrees(d)) under(t,d)
  return sites
}

export function rainSites() {
  const sites=treeSites()
  const rand=mulberry(97541)
  function add(p,d) {
    const {x,z,y,height,radius,eave,splash}=p
    if (!supported(x,z,y,d,radius,eave)) return
    const seed=rand()
    // 在一滴水到达后给波纹留出时间。零散雨点更密，不常驻成另一层积水。
    const period=Math.sqrt(height/.981)+(splash ? .32 : .83+1.07*rand())
    // 棚边有些树已提供落点，避免透明水斑叠成黑块。
    if (!splash && sites.some(t=>!t.splash && Math.abs(t.x-x)<.8 &&
      (t.x-x)**2+(t.z-z)**2<(.87*(t.radius+radius))**2)) return
    sites.push({...p,seed,period})
  }
  shelterWater(add,rand)
  forecourtWater(add,rand)
  return sites
}
