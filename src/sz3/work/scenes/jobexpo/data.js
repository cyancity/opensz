// 会展中心 · 展会兼职：数据定义与纯逻辑（便于独立单测）

export const PAY_BASE = 56
export const BONUS_MAX = Math.round(PAY_BASE * 0.5) // 28 元，与 store.js 一致

// 阶段 1：入口手环与分流通道
export const LANES = [
  { id: 'normal', key: '1', name: '普通通道', band: '蓝手环', color: '#3b9eff', soft: 'rgba(59,158,255,.18)', desc: '电子票 / 预约码' },
  { id: 'media',  key: '2', name: '展商媒体', band: '橙手环', color: '#f58c38', soft: 'rgba(245,140,56,.18)', desc: '参展证 / 媒体证' },
  { id: 'vip',    key: '3', name: 'VIP 通道', band: '金手环', color: '#f2c94c', soft: 'rgba(242,201,76,.20)', desc: '特邀嘉宾 / 采购商' },
]

// 8 位性格鲜明的入场观众（固定结构 + 随机抽选组合，保证三种通道均衡）
const VISITOR_POOL = [
  { lane: 'normal', tag: '早鸟电子票', line: '预约了上午场，扫这个码吗？', coat: '#4c7bd9', hair: '#232833', acc: 'phone' },
  { lane: 'media',  tag: '特邀媒体证', line: '科技频道记者，先进去拍开馆。', coat: '#d96c43', hair: '#3b2b23', acc: 'camera' },
  { lane: 'vip',    tag: 'VIP 采购商', line: '刚从福田高铁站过来，走哪边？', coat: '#2b3248', hair: '#1d222c', acc: 'brief' },
  { lane: 'normal', tag: '科技展通票', line: '周末来逛高交会，人真多！', coat: '#3da67c', hair: '#2e241f', acc: 'phone' },
  { lane: 'media',  tag: '参展商工作证', line: 'A1 展位的，进去最后调一下设备。', coat: '#546885', hair: '#242731', acc: 'badge' },
  { lane: 'vip',    tag: '峰会嘉宾邀约', line: '主论坛十点开场，麻烦帮贴手环。', coat: '#63437a', hair: '#332820', acc: 'card' },
  { lane: 'normal', tag: '高校研学团', line: '同学预约码都在这儿，请放行～', coat: '#4ea3c8', hair: '#1f232c', acc: 'phone' },
  { lane: 'media',  tag: '布展通行证', line: '带了备用电源线，急着进 1 号馆。', coat: '#c27a34', hair: '#2b241d', acc: 'badge' },
  { lane: 'vip',    tag: '海外买家团', line: '商务洽谈区在前面直走对吧？', coat: '#334d66', hair: '#4a3826', acc: 'brief' },
]

export function buildGateQueue(count = 8, rand = Math.random) {
  const copy = VISITOR_POOL.map((v, idx) => ({ ...v, seed: idx }))
  // Fisher-Yates 洗牌后取前 count 位，保证至少覆盖全部 3 条通道
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1))
    ;[copy[i], copy[j]] = [copy[j], copy[i]]
  }
  const picked = copy.slice(0, count)
  return picked.map((v, i) => ({ ...v, id: `vis-${i}-${v.seed}` }))
}

export function checkLane(visitor, laneId) {
  return Boolean(visitor && visitor.lane === laneId)
}

// 阶段 2：展位与待搬运展品
export const BOOTHS = [
  { id: 'drone',  code: 'A1', name: '低空无人机展位', color: '#38bdf8', tint: 'rgba(56,189,248,.16)', sub: '航拍样机 · 配件' },
  { id: 'toy',    code: 'B2', name: '潮玩文创展位',   color: '#e879f9', tint: 'rgba(232,121,249,.16)', sub: '盲盒 · IP 立牌' },
  { id: 'coffee', code: 'C3', name: '智能咖啡展位',   color: '#f59e0b', tint: 'rgba(245,158,11,.16)', sub: '咖啡机 · 冷萃豆' },
]

export const CRATES = [
  { id: 'c1', booth: 'drone',  name: '航拍样机',   code: 'A1-01', icon: 'drone',  weight: '轻拿轻放' },
  { id: 'c2', booth: 'toy',    name: '限定盲盒箱', code: 'B2-01', icon: 'box',    weight: '潮玩首发' },
  { id: 'c3', booth: 'coffee', name: '意式机头',   code: 'C3-01', icon: 'machine',weight: '金属易磕' },
  { id: 'c4', booth: 'drone',  name: '碳纤桨叶盒', code: 'A1-02', icon: 'blade',  weight: '配件补货' },
  { id: 'c5', booth: 'coffee', name: '冷萃咖啡豆', code: 'C3-02', icon: 'beans',  weight: '试饮原料' },
  { id: 'c6', booth: 'toy',    name: '打卡立牌',   code: 'B2-02', icon: 'stand',  weight: '展台陈列' },
]

export function checkCrateBooth(crate, boothId) {
  return Boolean(crate && crate.booth === boothId)
}

// 阶段 3：开馆高峰派发资料袋波次（10 位路过观众，其中 2 位已拿过袋子无需重复递）
export const BAG_WAVE = [
  { id: 'b0', need: true,  speed: 1.0,  coat: '#3d82d6', hair: '#20242e', label: '请给我一份！' },
  { id: 'b1', need: true,  speed: 1.08, coat: '#3da67c', hair: '#2b221e', label: '麻烦拿个袋子' },
  { id: 'b2', need: false, speed: 1.05, coat: '#727b8e', hair: '#232630', label: '我刚领过啦' },
  { id: 'b3', need: true,  speed: 1.18, coat: '#d96c43', hair: '#33251d', label: '谢谢小哥！' },
  { id: 'b4', need: true,  speed: 1.12, coat: '#7c5cc4', hair: '#1d222c', label: '有展馆地图吗？' },
  { id: 'b5', need: true,  speed: 1.24, coat: '#2f98b8', hair: '#2d241f', label: '赶场顺手拿一份' },
  { id: 'b6', need: false, speed: 1.10, coat: '#6e7b6e', hair: '#2a241f', label: '双手满啦不用' },
  { id: 'b7', need: true,  speed: 1.20, coat: '#c98a32', hair: '#1f232c', label: '来一份手册～' },
  { id: 'b8', need: true,  speed: 1.26, coat: '#4b6bd1', hair: '#30231b', label: '给我也来一袋' },
  { id: 'b9', need: true,  speed: 1.15, coat: '#3c9a84', hair: '#222731', label: '辛苦啦！' },
]

export const BAG_NEED_TOTAL = BAG_WAVE.filter(w => w.need).length

// 判定区域（位置 0..100，中心在 52）
export function judgeBagWindow(pos, reduced = false) {
  const center = 52
  const dist = Math.abs(pos - center)
  const perfectR = reduced ? 13 : 8.5
  const goodR = reduced ? 23 : 17.5
  if (dist <= perfectR) return 'perfect'
  if (dist <= goodR) return 'good'
  return 'miss'
}

// 汇总三关表现，计算总分（0..100）、评级、表现奖（0..28）和收工文案
export function calcExpoResult(stats) {
  const gateTotal = Math.max(1, stats.gateTotal || 8)
  const gateFirstTry = Math.max(0, Math.min(gateTotal, stats.gateFirstTry || 0))
  const gateScore = Math.round((gateFirstTry / gateTotal) * 35)

  const crateTotal = Math.max(1, stats.crateTotal || CRATES.length)
  const crateMistakes = Math.max(0, stats.crateMistakes || 0)
  const crateScore = Math.max(10, Math.round(30 - crateMistakes * 5))

  const bagNeed = Math.max(1, stats.bagNeed || BAG_NEED_TOTAL)
  const bagPerfect = Math.max(0, stats.bagPerfect || 0)
  const bagGood = Math.max(0, stats.bagGood || 0)
  const bagWrong = Math.max(0, stats.bagWrong || 0)
  const bagRaw = (bagPerfect * 1 + bagGood * 0.72) / bagNeed * 35 - bagWrong * 3
  const bagScore = Math.max(0, Math.min(35, Math.round(bagRaw)))

  const totalScore = Math.max(0, Math.min(100, gateScore + crateScore + bagScore))

  let grade = 'B'
  let title = '展会兼职 · 顺利收工'
  let bonus = 12
  let summary = '1 号馆今日客流平稳，展位和入口都没出岔子。'

  if (totalScore >= 86) {
    grade = 'S'
    title = '金牌展务 · 满额奖励'
    bonus = BONUS_MAX // 28
    summary = '核验利落、布展精准、发袋踩点超稳，领班直接给你记了满分表现奖！'
  } else if (totalScore >= 70) {
    grade = 'A'
    title = '利落能干 · 表现优秀'
    bonus = 20
    summary = '节奏稳得住，人流高峰期也井井有条，馆长夸你像老展务。'
  } else if (totalScore >= 52) {
    grade = 'B'
    title = '稳妥完班 · 顺利交班'
    bonus = 12
    summary = '小有手忙脚乱，但观众和展商都顺利安顿好了。'
  } else {
    grade = 'C'
    title = '辛苦收工 · 经验+1'
    bonus = 6
    summary = '开馆人潮确实猛，熟悉流程后下次肯定更从容！'
  }

  const deliveredBags = bagPerfect + bagGood
  const note = `核验一次过 ${gateFirstTry}/${gateTotal} · 搬运归位 ${crateTotal}/${crateTotal} · 派发资料袋 ${deliveredBags}/${bagNeed} · 评分 ${totalScore}`
  return {
    totalScore,
    grade,
    bonus,
    title,
    note,
    summary,
    breakdown: {
      gateFirstTry,
      gateTotal,
      crateTotal,
      crateMistakes,
      deliveredBags,
      bagNeed,
      bagPerfect,
    },
  }
}
