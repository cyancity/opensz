// 招牌和碰撞、楼体渲染共用地面轮廓。不能直接挂到原始 OSM 轮廓，
// 岗厦北站等地下空间有完整的外边界，但在车道上方没有任何实体。
import poiData from '../../sz/futian-poi.json' with {type:'json'}
import osm from '../../sz/futian-osm.json' with {type:'json'}
import { resolveLandmarkHeights } from './landmarkHeights.js'
import { pedestrianGround } from '../avenue/walkSafety.js'
import { S, SIDEWALKS, sampleAlong } from '../streetData.js'
import { hashI, inRect } from '../collision/metroLayout.js'
import { solidAt } from '../collision/world.js'
import { streetFloorAt } from './streetFloor.js'

// ---------- 建筑立面数据（模块级一次性，纯数据） ----------
const EGCELL = 24, MARGIN = 12
const egKey = (cx, cz) => cx + ',' + cz
const firstCell = (a, b) => Math.floor((Math.min(a, b) - MARGIN) / EGCELL)
const lastCell = (a, b) => Math.floor((Math.max(a, b) + MARGIN) / EGCELL)

// 同距的墙沿用九格扫描的先后顺序。命中本格的边在每一轴上最早
// 只能从前一格或本格开始。先比较 x、再比较 z，同一格按插入顺序。
function visitOrder(e, gx, gz) {
  const firstX = firstCell(e.ax, e.bx) < gx ? 0 : 2
  const firstZ = firstCell(e.az, e.bz) < gz ? 0 : 1
  return firstX + firstZ
}

export function createSignEdgeIndex() {
  const grid = new Map()
  function add(e) {
    const gx0 = firstCell(e.ax, e.bx), gx1 = lastCell(e.ax, e.bx)
    const gz0 = firstCell(e.az, e.bz), gz1 = lastCell(e.az, e.bz)
    for (let gx = gx0; gx <= gx1; gx++) for (let gz = gz0; gz <= gz1; gz++) {
      const key = egKey(gx, gz)
      let list = grid.get(key)
      if (!list) grid.set(key, list = [])
      list.push(e)
    }
  }

  function nearest(x, z, maxD = MARGIN, wayId = null) {
    const gx = Math.floor(x / EGCELL), gz = Math.floor(z / EGCELL)
    // 建索引时包围盒已向四周外扩。距离小于外扩量的投影必在本格候选中。
    // 将来若有更远查询，继续走原来的完整范围。
    const r = maxD <= MARGIN ? 0 : Math.ceil(maxD / EGCELL)
    let best = null, bd = maxD
    for (let ix = gx - r; ix <= gx + r; ix++) for (let iz = gz - r; iz <= gz + r; iz++) {
      const list = grid.get(egKey(ix, iz))
      if (!list) continue
      for (const e of list) {
        if (wayId !== null && e.wayId !== wayId) continue
        const dx = e.bx - e.ax, dz = e.bz - e.az
        const l2 = dx * dx + dz * dz
        let t = l2 > 0 ? ((x - e.ax) * dx + (z - e.az) * dz) / l2 : 0
        const margin = Math.min(.5, 1.56 / e.len)
        t = Math.max(margin, Math.min(1 - margin, t))
        const px = e.ax + dx * t, pz = e.az + dz * t
        const d = Math.hypot(x - px, z - pz)
        if (d < bd || (d === bd && best && !r && visitOrder(e, gx, gz) < visitOrder(best.e, gx, gz))) {
          bd = d
          best = { d, t, px, pz, e }
        }
      }
    }
    return best
  }
  return { add, nearest }
}

const { add: addEdge, nearest: nearestEdge } = createSignEdgeIndex()
{
  for (const source of resolveLandmarkHeights(osm.buildings,poiData.buildings)) {
    if (source.baseM > 0 || source.h*S < 1.07) continue
    const {x:cx,z:cz}=source.extent
    if(source.n==='皇庭广场'||source.wayId===241492958||(cx>=142&&cx<=203&&cz>=-411&&cz<=-244)
       ||(cx>=-93&&cx<=69&&cz>=-652&&cz<=-469))continue
    const P = source.p.map(([x,z])=>[x*S,z*S])
    for (let i = 0; i < P.length; i++) {
      const a = P[i], c = P[(i + 1) % P.length]
      const len = Math.hypot(c[0] - a[0], c[1] - a[1])
      if (len < 1.5) continue // 太短的边放不下招牌
      const e = {
        ax: a[0], az: a[1], bx: c[0], bz: c[1], len, nx: 0, nz: 0, top: source.h*S, wayId: source.wayId,
      }
      // 外法线：边中点 → 远离形心方向（对凸/近凸楼足够）
      const mx = (a[0] + c[0]) / 2, mz = (a[1] + c[1]) / 2
      let nx = (c[1]-a[1])/len, nz = (a[0]-c[0])/len
      if(nx*(mx-cx*S)+nz*(mz-cz*S)<0){nx=-nx;nz=-nz}
      e.nx = nx; e.nz = nz
      addEdge(e)
    }
  }
}

// ---------- 品牌与配色 ----------
// 品牌色只用于有对应 POI 或人工核对的店铺，禁止用品牌名填充空门面。
const BRANDS = [
  ['美宜佳', '#e63312', ''], ['便利蜂', '#f5a623', ''], ['7-ELEVEn', '#00806e', '7-ELEVEn'],
  ['瑞幸咖啡', '#2323d4', 'luckin coffee'], ['喜茶', '#161616', 'HEYTEA'], ['奈雪的茶', '#0a8f5c', 'NAYUKI'],
  ['麦当劳', '#da291c', "McDonald's"], ['肯德基', '#e4002b', 'KFC'], ['星巴克', '#00704a', 'STARBUCKS'],
  ['招商银行', '#d33a31', 'CMB'], ['中国银行', '#ae2324', 'BANK OF CHINA'], ['华为', '#c7000b', 'HUAWEI'],
  ['屈臣氏', '#009a9c', 'watsons'], ['百果园', '#5cb531', 'PAGODA'], ['钱大妈', '#e60023', ''],
  ['海底捞火锅', '#b3282d', 'HAIDILAO'], ['华润万家', '#f08300', 'VANGUARD'], ['蜜雪冰城', '#d42a2a', 'MXBC'],
  ['沪上阿姨', '#7a4a2b', ''], ['正新鸡排', '#e63312', ''], ['链家', '#2f9e44', 'LIANJIA'],
  ['中国移动', '#1c7ed6', ''], ['顺丰速运', '#20242a', 'SF EXPRESS'], ['老百姓大药房', '#1a9c54', ''],
]
const BRAND_COLOR = new Map(BRANDS.map(([n, c]) => [n, c]))
const BRAND_EN = new Map(BRANDS.map(([n, , e]) => [n, e]))
// 品类底色兜底 + 通用兜底格中文标签
export const KIND_STYLE = {
  restaurant: ['#d4451f', 'RESTAURANT', '美食'], fast_food: ['#e4002b', 'FAST FOOD', '快餐'],
  cafe: ['#5a3a28', 'CAFE', '咖啡'], bar: ['#4a2868', 'BAR', '酒吧'], pub: ['#4a2868', 'PUB', '酒吧'],
  ice_cream: ['#d4509c', 'ICE CREAM', '甜品'], bank: ['#a01826', 'BANK', '银行'],
  hotel: ['#8a6d2f', 'HOTEL', '酒店'], motel: ['#8a6d2f', 'HOTEL', '酒店'],
  mall: ['#17557e', 'SHOPPING MALL', '购物中心'], convenience: ['#e67e12', 'CONVENIENCE', '便利店'],
  supermarket: ['#0e7a3a', 'SUPERMARKET', '超市'], pharmacy: ['#1a9c54', 'PHARMACY', '药房'],
  chemist: ['#1a9c54', 'PHARMACY', '药房'], clothes: ['#7a3a68', 'FASHION', '服饰'],
  cinema: ['#2c3550', 'CINEMA', '影院'], fitness: ['#d4670e', 'FITNESS', '健身'],
  mobile_phone: ['#1c5fd6', 'MOBILE', '手机'], default: ['#33465c', '', '商店'],
}
const shopKindKey = (kind) => {
  if (!kind) return 'default'
  const sub = kind.split(':')[1] || ''
  if (sub === 'fitness_centre') return 'fitness'
  if (KIND_STYLE[sub]) return sub
  return 'default'
}
const SHOP_RE = /^(shop:|amenity:(restaurant|cafe|fast_food|bank|bar|pub|ice_cream|cinema|nightclub|karaoke_box|internet_cafe)|tourism:(hotel|motel)|leisure:fitness_centre)/

// ---------- 商铺招牌布局（模块级一次性，纯数据） ----------
const SIGN_SPACING = 4 // 同侧招牌最小间距（u）
const placedCells = new Set()
const cellOf = (x, z) => Math.floor(x / SIGN_SPACING) + ',' + Math.floor(z / SIGN_SPACING)
const spacingOK = (x, z) => {
  const cx = Math.floor(x / SIGN_SPACING), cz = Math.floor(z / SIGN_SPACING)
  for (let dx = -1; dx <= 1; dx++) for (let dz = -1; dz <= 1; dz++) {
    if (placedCells.has((cx + dx) + ',' + (cz + dz))) return false
  }
  return true
}
const markPlaced = (x, z) => placedCells.add(cellOf(x, z))

function makeSign(x, z, edge, name, en, bg, kk, store=false) {
  const {nx,nz,len:edgeLen,top} = edge
  let w = Math.max(2, Math.min(3, 0.55 + name.length * 0.42))
  w = Math.min(w, Math.max(1.4, edgeLen - 0.6))
  // 交互店铺在近景占满画面，按 4:1 图集比例收窄门头，橱窗与招牌同宽。
  if (store) w = Math.min(w,1.8)
  const h = store ? w/4 : .5
  let yc = Math.max(store ? .79 : 0,Math.min(top-.35,.72+hashI(x,z,11)*.16))
  // 背板左右各加 .05，顶檐外挑 .13。净空检查复用道路索引和 .18u 安全余量，
  // 整条招牌都须避开车行道、匝道、中央花带，而不只是检查中点。
  const n = Math.ceil((w+.10)/.22)
  for (let i=0;i<=n;i++) {
    const u = (i/n-.5)*(w+.10)
    const ax=x+nz*u, az=z-nx*u
    if (!pedestrianGround(ax+nx*.13,az+nz*.13) || !pedestrianGround(ax-nx*.11,az-nz*.11)) return null
    // 从最高铺装到背板底边留 2.2 m，避免高个行人穿过悬挑部分。
    yc=Math.max(yc,streetFloorAt(ax+nx*.10,az+nz*.10)+.44+h/2+.05)
  }
  if (yc+.345>top) return null
  for (let i=0;i<=n;i++) {
    const u = (i/n-.5)*(w+.10)
    const ax=x+nz*u, az=z-nx*u
    // 凹角、共墙以及相邻裙楼之间也可能找到最近边。整块板面必须朝向室外。
    if (solidAt(ax+nx*.06,az+nz*.06,.015,yc)) return null
  }
  const yaw = Math.atan2(nx, nz)
  return { x, z, nx, nz, yaw, w, h, yc, name, en, bg, kk, wayId:edge.wayId }
}

// 门头和交互点共用同一条外墙的法线。前两项的依据分别是玩家现场反馈、OSM 店铺节点，
// 不把前者伪装为已收录的地图节点。游戏原创餐厅沿用脚本名称与原来位置。
const storefronts = [
  {locId:'shop_mcdonalds',source:'player',wayId:238825588,x:-111.11884,z:-80.20236,
    name:'麦当劳',kind:'fast_food',offset:.83},
  {locId:'shop_milktea',source:'osm',wayId:776141693,poiId:'n11919639794',offset:.83},
  {locId:'shop_rest',source:'game',wayId:241492962,x:-52,z:-72,
    name:'粤香楼餐厅',kind:'restaurant',offset:.74},
]

function storefront(def) {
  const p = def.poiId && poiData.pois.find(p=>p.id===def.poiId)
  const hit = p ? nearestEdge(p.x*S,p.z*S,5,def.wayId) : nearestEdge(def.x,def.z,1,def.wayId)
  if (!hit) throw new Error('未找到门店外墙 '+def.locId)
  const {e,px,pz}=hit
  const name=p?.name || def.name, kk=p ? shopKindKey(p.kind) : def.kind
  const [fallbackBg,fallbackEn] = KIND_STYLE[kk]
  const sign = makeSign(px+e.nx*.05,pz+e.nz*.05,e,name,p?.en||BRAND_EN.get(name)||fallbackEn,
    BRAND_COLOR.get(name)||fallbackBg,kk,true)
  if (!sign) throw new Error('门店外墙被遮挡 '+def.locId)
  sign.locId=def.locId
  sign.source=def.source
  sign.poiId=def.poiId
  sign.pos=[sign.x+e.nx*def.offset,sign.z+e.nz*def.offset]
  return sign
}
export const SHOP_FRONTS = Object.fromEntries(storefronts.map(def=>[def.locId,storefront(def)]))

export function shopWindow(sign) {
  const base=streetFloorAt(sign.x,sign.z)
  const height=sign.yc-sign.h/2-.035-base
  return {base,height}
}

const FILL_KINDS=['cafe','restaurant','fast_food','clothes','convenience','ice_cream','fitness','pharmacy']

// 专用立面已绘制这些门牌。它们的外墙不在 EDGES 中，按最近边搜索会选中邻楼。
// 只跳过这几个 POI 的通用招牌，保留地图图标和其他分店。
const LANDMARK_SIGNS = new Set([
  'w237818416', 'w193921211', // wongteeAtlas：四季酒店、皇庭广场
  'n3923052713', 'w193921212', 'n6175960185', // plazaGeometry：丽思卡尔顿、领展中心城、The Brew
])

export const SHOP_LAYOUT = (() => {
  const active = Object.values(SHOP_FRONTS)
  const signs = active.map(sign=>({sign,pri:0}))
  for(const sign of active) markPlaced(sign.x,sign.z)
  const real = []
  for (const p of poiData.pois || []) {
    if (!SHOP_RE.test(p.kind || '')) continue
    if (LANDMARK_SIGNS.has(p.id) || active.some(sign=>sign.poiId===p.id)) continue
    const ux = p.x * S, uz = p.z * S
    if (!inRect(ux, uz, 2)) continue
    const hit = nearestEdge(ux, uz, 12)
    if (!hit) continue
    const name = String(p.name || '').trim()
    if (!name || name.length > 12) continue
    const kk = shopKindKey(p.kind)
    const [fallbackBg, fallbackEn] = KIND_STYLE[kk] || KIND_STYLE.default
    const bg = BRAND_COLOR.get(name) || fallbackBg
    const en = p.en || BRAND_EN.get(name) || fallbackEn
    real.push({ hit, ux, uz, name, en, bg, kk, poiId:p.id })
  }
  // 真实招牌按离中心近排序（cap 截断时保中心）
  real.sort((a, b) => (a.ux * a.ux + a.uz * a.uz) - (b.ux * b.ux + b.uz * b.uz))
  for (const r of real) {
    const { px, pz, e } = r.hit
    if (!spacingOK(px, pz)) continue
    const sign = makeSign(px+e.nx*.05,pz+e.nz*.05,e,r.name,r.en,r.bg,r.kk)
    if (!sign) continue
    sign.source='osm'
    sign.poiId=r.poiId
    markPlaced(px, pz)
    signs.push({sign,pri:0})
  }
  // 无可核实店名的装饰招牌只展示业态。优先保留核心区，避免凭空出现连锁门店。
  const inCore = (x, z) => x >= -250 && x <= 150 && z >= -300 && z <= 120
  const fill = []
  for (const sw of SIDEWALKS) {
    const samples = sampleAlong(sw.pts, 5.5)
    for (const sm of samples) {
      const hit = nearestEdge(sm.x, sm.z, 4.5)
      if (!hit) continue
      // 招牌必须朝向道路：立面外法线指向人行道采样点一侧
      const dot = (sm.x - hit.px) * hit.e.nx + (sm.z - hit.pz) * hit.e.nz
      if (dot < 0.2) continue
      if (!spacingOK(hit.px, hit.pz)) continue
      const kind = FILL_KINDS[Math.floor(hashI(hit.px,hit.pz,23)*FILL_KINDS.length)%FILL_KINDS.length]
      const [bc,ben,bn] = KIND_STYLE[kind]
      const wx = hit.px + hit.e.nx * 0.05, wz = hit.pz + hit.e.nz * 0.05
      const pri = inCore(hit.px, hit.pz) ? 1 : 2
      const sign = makeSign(wx,wz,hit.e,bn,ben,bc,kind)
      if (!sign) continue
      sign.source='category'
      markPlaced(hit.px, hit.pz)
      fill.push({sign,pri})
    }
  }
  fill.sort((a, b) => (a.pri - b.pri) || ((a.sign.x * a.sign.x + a.sign.z * a.sign.z) - (b.sign.x * b.sign.x + b.sign.z * b.sign.z)))
  // cap 600：真实招牌全部优先，填充按优先级截断
  return signs.concat(fill).slice(0, 600).map((s) => s.sign)
})()
