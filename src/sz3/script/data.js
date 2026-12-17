// 城市脚本：游戏数据 + 名称解析 + 经济常数（纯数据，供解释器与离线仿真共用）
// 一切数据派生自 LOC_MAP（src/sz3/content/ 还没影儿，今后可在 deriveData 里并入覆盖层）
import { LOC_MAP } from '../locations.js'
import { expoArrival } from '../geo/expoMetro.js'

// 挂机收益系数：脚本打工按手动的 60% 结算（发放时乘，不进时薪）
export const RUN_RATE = 0.6

// 时间换算：1 现实秒 = 2 游戏分钟 ⇒ 30 现实秒 = 1 游戏小时
const SECS_PER_GAME_HOUR = 30

// ---- 别名表（手动维护，先精确名再别名再子串）----
const JOB_ALIASES = {
  job_pingan: ['程序员', '写代码', '加班', '平安'],
  job_waimai: ['外卖', '送外卖', '骑手'],
  job_expo: ['会展', '会展兼职', '兼职', '发传单'],
}
const SHOP_ALIASES = {
  shop_store: ['便利店', '好邻居'],
  shop_rest: ['餐厅', '粤香楼', '饭店'],
  shop_mcdonalds: ['麦当劳', '麦记', '快餐店'],
  shop_milktea: ['奶茶店', '奈雪'],
  shop_mall: ['商场', '购物公园'],
  shop_sams: ['山姆', '超市'],
  cafe: ['天台咖啡', '咖啡'],
}
// 商品别名：id → 别名数组
const GOOD_ALIASES = {
  fantuan: ['饭团子'],
  yinliao: ['可乐', '阔落', '冰可乐'],
  chashao: ['叉烧'],
  zaocan: ['早茶', '点心'],
  chicken_burger: ['鸡腿堡', '汉堡'],
  fries: ['薯条'],
  cola_m: ['可乐', '中可'],
  naicha: ['奶茶', '芝士草莓'],
  shouchong: ['美式', '咖啡', '手冲'],
  cloth_red: ['红T恤', '红衣'],
  cloth_blue: ['蓝衬衫', '衬衫'],
  cloth_green: ['绿卫衣', '卫衣'],
  cloth_white: ['运动装', '白运动装'],
  niuroujuan: ['牛肉卷'],
  miguofuhe: ['坚果', '混合坚果'],
  kuaishijian: ['瑞士卷'],
}
// 饮品类（喝了即时解渴，标记用）
const DRINK_IDS = new Set(['yinliao', 'naicha', 'shouchong', 'cola_m'])

// ---- 派生：工作 ----
// duration 是现实秒，时薪 = 单次工资 × 30/duration（PRE-multiplier，0.6 发放时才乘）
function deriveJobs() {
  const jobs = {}
  for (const loc of Object.values(LOC_MAP)) {
    if (loc.type !== 'job') continue
    let payPerHour, staminaPerHour, moodPerHour
    if (loc.id === 'job_waimai') {
      // 外卖是接单制（duration 0，按单结算），脚本跑优化路线，给一组经验值
      payPerHour = 38; staminaPerHour = 32; moodPerHour = 12
    } else {
      const dur = loc.duration || 12
      payPerHour = loc.hourlyWage ?? loc.pay * SECS_PER_GAME_HOUR / dur
      staminaPerHour = (loc.staminaCost || 20) * payPerHour / loc.pay
      moodPerHour = (loc.moodCost || 8) * payPerHour / loc.pay
    }
    jobs[loc.id] = {
      id: loc.id, name: loc.name, aliases: JOB_ALIASES[loc.id] || [],
      payPerHour, staminaPerHour, moodPerHour, locId: loc.id,
    }
  }
  return jobs
}

// ---- 派生：商店 ----
function deriveShops() {
  const shops = {}
  for (const loc of Object.values(LOC_MAP)) {
    if (loc.type !== 'shop' && loc.type !== 'cafe') continue
    let goods = (loc.goods || []).map((g) => ({
      id: g.id, name: g.name, aliases: GOOD_ALIASES[g.id] || [],
      price: g.price, satiety: g.satiety || 0, mood: g.mood || 0,
      cloth: g.cloth || null, drink: DRINK_IDS.has(g.id),
    }))
    if (loc.type === 'cafe') {
      // 天台咖啡：唯一的商品是手冲，买下即得当日天台通行证
      goods = [{
        id: 'shouchong', name: '手冲咖啡', aliases: GOOD_ALIASES.shouchong,
        price: loc.coffee.price, satiety: loc.coffee.satiety, mood: loc.coffee.mood,
        cloth: null, drink: true, cafePass: true,
      }]
    }
    shops[loc.id] = {
      id: loc.id, name: loc.name, aliases: SHOP_ALIASES[loc.id] || [],
      locId: loc.id, goods,
    }
  }
  return shops
}

// ---- 派生：goto 目标 ----
function derivePlaces(jobs, shops) {
  const places = {}
  const add = (id, name, aliases, pos) => {
    if (!places[id]) places[id] = { id, name, aliases: [], pos }
    else for (const a of aliases) if (!places[id].aliases.includes(a)) places[id].aliases.push(a)
    for (const a of aliases) if (!places[id].aliases.includes(a)) places[id].aliases.push(a)
  }
  for (const loc of Object.values(LOC_MAP)) {
    const aliases = []
    if (loc.id === 'job_expo') aliases.push('会展中心', '会展北门')
    if (loc.id === 'home_apt') aliases.push('家', '公寓', '回家')
    add(loc.id, loc.name, aliases, loc.pos)
  }
  add('metro_expo_d', '会展中心站D口', ['会展中心站'], expoArrival.pos)
  // 工作/商店的别名也指向所在地点
  for (const j of Object.values(jobs)) add(j.locId, places[j.locId].name, j.aliases, places[j.locId].pos)
  for (const s of Object.values(shops)) add(s.locId, places[s.locId].name, s.aliases, places[s.locId].pos)
  return places
}

export const JOBS = deriveJobs()
export const SHOPS = deriveShops()
export const PLACES = derivePlaces(JOBS, SHOPS)

export const HOME = { locId: 'home_apt', rent: LOC_MAP.home_apt.rent, pos: LOC_MAP.home_apt.pos }

// ---- 名称解析 ----
const KIND_TABLE = { job: () => JOBS, shop: () => SHOPS, place: () => PLACES }

function entriesOf(kind) {
  if (kind === 'item') {
    // 商品跨店全集（id 唯一优先，重复名按先见）
    const all = new Map()
    for (const s of Object.values(SHOPS)) for (const g of s.goods) if (!all.has(g.id)) all.set(g.id, { ...g, shopId: s.id })
    return [...all.values()]
  }
  const tbl = KIND_TABLE[kind]
  return tbl ? Object.values(tbl()) : []
}

// 精确名 → 精确别名 → 双向子串；找不到返回 null
export function resolveName(kind, text) {
  if (!text) return null
  const t = String(text).trim()
  const es = entriesOf(kind)
  let hit = es.find((e) => e.name === t)
  if (hit) return hit
  hit = es.find((e) => (e.aliases || []).includes(t))
  if (hit) return hit
  hit = es.find((e) => e.name.includes(t) || t.includes(e.name)
    || (e.aliases || []).some((a) => a.includes(t) || t.includes(a)))
  return hit || null
}

// 店内商品解析：先在本店找，找不到再全局（宽容）
export function resolveGood(shopId, text) {
  const shop = SHOPS[shopId]
  if (!shop) return null
  const t = String(text).trim()
  const local = shop.goods
  let hit = local.find((g) => g.name === t) || local.find((g) => g.aliases.includes(t))
    || local.find((g) => g.name.includes(t) || t.includes(g.name) || g.aliases.some((a) => a.includes(t) || t.includes(a)))
  return hit || null
}

// 编辑距离（小串够用）
function editDist(a, b) {
  const m = a.length, n = b.length
  const d = Array.from({ length: m + 1 }, (_, i) => [i, ...Array(n).fill(0)])
  for (let j = 0; j <= n; j++) d[0][j] = j
  for (let i = 1; i <= m; i++) for (let j = 1; j <= n; j++) {
    d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1))
  }
  return d[m][n]
}

// 报错提示用：找最接近的名字（前缀/子串优先，否则编辑距离）
export function suggestName(kind, text) {
  const t = String(text || '').trim()
  if (!t) return null
  const es = entriesOf(kind)
  const names = []
  for (const e of es) {
    names.push(e.name, ...(e.aliases || []))
  }
  let best = null, bestScore = Infinity
  for (const n of names) {
    let score
    if (n.includes(t) || t.includes(n)) score = 0.5
    else if (n[0] === t[0]) score = editDist(t, n) * 0.8
    else score = editDist(t, n)
    if (score < bestScore) { bestScore = score; best = n }
  }
  // 差太远就不瞎猜
  return bestScore <= Math.max(2, t.length) ? best : null
}

// 预留：今后 content/jobs.json、shops.json 落地后在此合并覆盖（保持纯同步，不做动态 import）
export function mergeContentOverride(_override) {
  // TODO(content 线)：_override = { jobs, shops } 时深合并进 JOBS/SHOPS/PLACES 的副本
  return { JOBS, SHOPS, PLACES }
}
