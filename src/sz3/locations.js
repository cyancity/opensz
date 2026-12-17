// 来了就是深圳人 v3：地点数据契约（单位坐标，1u=5m，x 东 z 南，原点会展中心）
// 所有玩法地点集中在此，供玩家交互检测、HUD 小地图、SzScene 招牌渲染共用。
import { walkable } from '../maps/streetGrid.js'
import { SPAWN_POINT } from './streetData.js'

import {nearestOpen,sweepAt} from './collision/world.js'
import {SHOP_FRONTS} from './geo/shopSigns.js'

// 避让楼体、站亭与绿化，同一个位置同时供交互、导航、存档使用。
export function free(x,z){return nearestOpen(x,z,.20,walkable)}
const L = (id, name, type, x, z, extra = {}) => ({ id, name, type, pos: free(x, z), ...extra })
function storefront(id,extra) {
  const front=SHOP_FRONTS[id]
  return {id,name:front.name,type:'shop',pos:front.pos,front,...extra}
}

// type: job 打工 | shop 消费 | home 公寓
export const LOCS = [
  // ---- 打工 ----
  L('job_pingan', '平安金融中心·程序员加班', 'job', -88, -57, {
    pay: 120, hourlyWage: 120, staminaCost: 20, moodCost: 8, duration: 30,
    desc: '完成一小时模拟值班，检查业务日志并交接',
    icon: '💻', color: '#4f9dff',
  }),
  L('job_expo', '会展中心·展会兼职', 'job', 0, -34, {
    pay: 56, hourlyWage: 28, staminaCost: 15, moodCost: 5, duration: 30,
    desc: '协助两小时模拟布展，按每小时 ¥28 结算',
    icon: '🎪', color: '#e8a23a',
  }),
  L('job_waimai', '外卖驿站·送外卖', 'job', -20, -35, {
    staminaCost: 25, moodCost: 6, duration: 0,
    desc: '取餐后限时送至前台，按路程和配送补贴计费',
    icon: '🛵', color: '#ffd23a',
  }),
  // ---- 消费 ----
  L('shop_store', '好邻居便利店', 'shop', -28, -18, {
    icon: '🏪', color: '#52c67a',
    goods: [
      { id: 'meal', name: '暖新能量套餐', price: 15, satiety: 48, stamina: 15, mood: 4 },
      { id: 'fantuan', name: '饭团', price: 8, satiety: 25, mood: 0 },
      { id: 'yinliao', name: '冰阔落', price: 5, satiety: 8, mood: 5 },
    ],
  }),
  storefront('shop_rest', {
    icon: '🍜', color: '#e86a5a',
    goods: [
      { id: 'lunch', name: '暖新能量套餐', price: 15, satiety: 48, stamina: 15, mood: 4 },
      { id: 'chashao', name: '叉烧饭', price: 35, satiety: 55, mood: 8 },
      { id: 'zhujiao', name: '猪脚饭', price: 15, satiety: 48, stamina: 15, mood: 4, hand: 'meal' },
      { id: 'zaocan', name: '早茶一盅两件', price: 60, satiety: 70, mood: 15 },
    ],
  }),
  storefront('shop_mcdonalds', {
    icon: '🍔', color: '#ed4639',
    goods: [
      { id: 'chicken_burger', name: '麦辣鸡腿汉堡', price: 22, satiety: 43, stamina: 8, mood: 5 },
      { id: 'fries', name: '中薯条', price: 13, satiety: 20, mood: 4 },
      { id: 'cola_m', name: '中杯可乐', price: 9, satiety: 5, mood: 5 },
    ],
  }),
  storefront('shop_milktea', {
    icon: '🧋', color: '#d98fb8',
    goods: [
      { id: 'naicha', name: '霸气芝士草莓', price: 18, satiety: 10, mood: 20 },
      { id: 'lemon', name: '手打柠檬茶', price: 18, satiety: 10, mood: 20, hand: 'tea', packColor: '#e8b452' },
    ],
  }),
  L('shop_mall', '星河COCO Park·购物公园', 'shop', -122, -70, {
    icon: '👕', color: '#8f7ff2',
    goods: [
      { id: 'cloth_red', name: '红色T恤', price: 120, cloth: '#d94f3d' },
      { id: 'cloth_blue', name: '蓝色衬衫', price: 150, cloth: '#3d76d9' },
      { id: 'cloth_green', name: '绿色卫衣', price: 140, cloth: '#2e8f5b' },
      { id: 'cloth_white', name: '白色运动装', price: 160, cloth: '#e8e8e8' },
    ],
  }),
  // 天台咖啡：福田山姆会员商店（印力中心，农林路69号，侨香站旁）楼顶。
  // 紧贴印力中心 GLB 东南角，楼下电梯口按 E 进 ?map=garage 展厅。
  // pos 是一楼招牌/电梯口交互点（山姆超市入口），roof 是天台坐标；天台场景由车模型线（src/cars/Showroom.jsx）做
  L('cafe', '天台咖啡·山姆印力中心', 'cafe', -975.8, -294.2, {
    icon: '☕', color: '#c98f5a',
    roof: [-994.4, -306.7],
    coffee: { price: 38, mood: 25, satiety: 5 },
    desc: '山姆会员商店楼顶的手冲咖啡，买一杯当日可上天台小坐',
    goods: [],
  }),
  // 楼下山姆超市（游戏内超市，货架采购比便利店便宜量大）
  L('shop_sams', '山姆会员商店', 'shop', -983, -285.9, {
    icon: '🛒', color: '#4a90d9',
    goods: [
      { id: 'niuroujuan', name: '招牌牛肉卷', price: 20, satiety: 45, mood: 5 },
      { id: 'miguofuhe', name: '家庭装混合坚果', price: 30, satiety: 60, mood: 0 },
      { id: 'kuaishijian', name: '瑞士卷一盒', price: 25, satiety: 40, mood: 12 },
    ],
  }),
  L('shop_rail','福田站便民店','shop',-94,-195.5,{
    icon:'饭', color:'#26b69c', goods:[
      {id:'meal',name:'暖新能量套餐',price:15,satiety:48,stamina:15,mood:4},
      {id:'soy',name:'现磨豆浆',price:4,satiety:12,stamina:6},
      {id:'water',name:'瓶装水',price:2,stamina:5,mood:1},
    ]
  }),
  // 皇庭南门西侧第一个「花间」。交互点在斜窗中线外 1m，窗宽取实际玻璃宽度。
  L('shop_wongtee','皇庭广场·南门花店','shop',-3.5999696,-49.29888085,{
    icon:'花',color:'#f4b39b',
    counter:{nx:.24718574,nz:.96896812,halfWidth:.50439259,standOff:.2,reach:.65},
    goods:[
      {id:'coldbrew',name:'荔枝冷萃茶',price:19,satiety:8,mood:16},
      {id:'bouquet',name:'簕杜鹃小花束',price:29,mood:28},
    ]
  }),
  // ---- 公寓 ----
  L('home_apt', '岗厦青年公寓', 'home', 100, -62, {
    rent: 80, icon: '🏠', color: '#b8a888',
    desc: '按 E 睡觉，直接到第二天早上 8 点',
  }),
]

export const LOC_MAP = Object.fromEntries(LOCS.map((l) => [l.id, l]))

// 用门口视线做整块标记的遮挡判断，避免墙外仅露出标签的一角。高度与碰撞一致，
// 近看有实体门头时只显示门头和地面交互圈，正面远处才补充文字。
export function markerVisible(loc,x,z,eye) {
  const dx=x-loc.pos[0],dz=z-loc.pos[1],d2=dx*dx+dz*dz
  if (d2>=19*19) return false
  const f=loc.front
  if (f && (d2<5*5 || dx*f.nx+dz*f.nz<.32*Math.sqrt(d2))) return false
  return sweepAt(x,z,...loc.pos,.025,eye,f?1.47:.81)===1
}

export function nearestLocation(x,z,radiusSquared) {
  let best=null,bestD2=radiusSquared
  for (const loc of LOCS) {
    const dx=x-loc.pos[0],dz=z-loc.pos[1],d2=dx*dx+dz*dz
    if (d2>=bestD2) continue
    const c=loc.counter
    if (c && (d2>c.reach**2 || dx*c.nx+dz*c.nz< -c.standOff ||
      Math.abs(dx*c.nz-dz*c.nx)>c.halfWidth)) continue
    const f=loc.front
    // 保留原来任务点的接近距离。实体店只在本店门前交互，不能隔墙或在隔壁点单。
    if (f && (d2>1.55**2 || (x-f.x)*f.nx+(z-f.z)*f.nz<0 ||
      Math.abs(dx*f.nz-dz*f.nx)>f.w*.5+.32)) continue
    if (sweepAt(x,z,...loc.pos,.025,.28)!==1) continue
    best=loc.id
    bestD2=d2
  }
  return best
}

// 外卖目的地候选（真实地标开阔位）
export const DELIVERY_DESTS = [
  { name: '市民中心南广场', pos: free(13, -160) },
  { name: '皇庭广场', pos: free(-1, -47.3) },
  { name: '大中华交易广场', pos: free(45, -110) },
  { name: '联合广场', pos: free(192, 22) },
  { name: '锦绣园', pos: free(-6, 88) },
  { name: '海滨广场公园', pos: free(130, 76) },
  { name: '购物公园北门', pos: free(-118, -62) },
  { name: '投资大厦', pos: free(-125, -170) },
]

// 新角色从福田站的深南大道南侧人行道出发。
export const SPAWN = free(SPAWN_POINT.x, SPAWN_POINT.z)
// 出生朝向和出生点放一起，玩家复位只需从这里取。
export { SPAWN_YAW } from './streetData.js'
