// 城市脚本：在线挂机驱动（live driver）
//  一次执行一个解释器动作，游戏时间靠 store 自己流逝，这里只按 1现实秒=2游戏分钟 等真实时间。
//  衰减/回体全由 store 节拍处理，驱动只落地离散动作效果（工资、打工消耗、买东西、睡觉）。
//  可暂停：暂停冻结所有计时（记住剩余毫秒），恢复继续；玩家按移动键接管 → 自动暂停。
import { getState, set, addMoney, sz, toast } from '../store'
import { LOC_MAP } from '../locations.js'
import { createRunner } from './interpreter.js'
import * as DATA from './data.js'
import { stopAutoMove, activateAuto, deactivateAuto, teleport } from './autopilot.js'
import { createWalk, WALK_MS } from './walk.js'

const clamp = (v, a, b) => Math.max(a, Math.min(b, v))
// 1 现实秒 = 2 游戏分钟 → 游戏分钟换真实毫秒
const gameMinToMs = (min) => (min / 2) * 1000

export function createLiveDriver(ast, callbacks) {
  const cbs = callbacks || {}
  let gen = null
  let input // 第一次 next() 不传参
  let alive = false   // start 过且没 stop
  let paused = false
  let finished = false
  const timers = new Set() // 等待中的计时器（暂停时冻结剩余毫秒）
  let ticker = null
  let walk = null

  // ---- 可暂停计时：100ms 一拍，未暂停才扣剩余时间 ----
  function ensureTicker() {
    if (ticker) return
    ticker = setInterval(() => {
      if (paused) return // 冻结：剩余时间不变，天然记住进度
      const done = []
      for (const t of timers) {
        t.rem -= 100
        if (t.rem <= 0) done.push(t)
      }
      for (const t of done) {
        timers.delete(t)
        t.resolve()
      }
      if (!timers.size && ticker) {
        clearInterval(ticker)
        ticker = null
      }
    }, 100)
  }
  function delay(ms) {
    return new Promise((resolve) => {
      timers.add({ rem: ms, resolve })
      ensureTicker()
    })
  }
  function flushTimers() {
    // stop 时立刻放行所有等待，让主循环尽快走到收尾
    for (const t of timers) t.resolve()
    timers.clear()
    if (ticker) {
      clearInterval(ticker)
      ticker = null
    }
  }

  const snapNow = cbs.snapNow || (() => {
    const s = getState()
    return { money: s.money, satiety: s.satiety, stamina: s.stamina, mood: s.mood, minute: s.minute, day: s.day }
  })

  // ---- 各动作的真实世界执行 ----
  async function doGoto(a) {
    walk = createWalk(a.pos)
    while (alive) {
      const result = walk.step(sz.pos, getState().stamina > 40)
      if (result) {
        walk = null
        if (!result.ok) cbs.log?.({ level: 'problem', text: `去${a.place}：${result.reason}` })
        return result
      }
      await delay(WALK_MS)
    }
    return { ok: false, reason: '已停止' }
  }

  async function doWork(a) {
    stopAutoMove() // 站着打工
    if(getState().task||getState().job||getState().delivery)return {ok:false,reason:'手头还有工作'}
    const job = (DATA.JOBS || {})[a.jobId] || {}
    // 必须在打工地点 4u 内（locId 对不上时放行，兼容数据缺 locId 的情况）
    const locId = job.locId || a.jobId
    const loc = LOC_MAP[locId]
    if (loc) {
      const d = Math.hypot(loc.pos[0] - sz.pos[0], loc.pos[1] - sz.pos[1])
      if (d > 4) return { ok: false, reason: '不在打工地点' }
    }
    const minutes = a.minutes
    let need = gameMinToMs(minutes) // ≤10 游戏分钟 = ≤5 现实秒
    while (need > 0 && alive) {
      const slice = Math.min(250, need)
      await delay(slice)
      if (!alive) return { ok: false, reason: '已停止' }
      need -= slice
      if (getState().stamina <= 0) return { ok: false, reason: '体力耗尽' }
    }
    if (!alive) return { ok: false, reason: '已停止' }
    // 结算：工资 ×0.6 挂机系数；体力/心情消耗整段落地（store 的被动回体另算，不叠加抵消）
    const pay = Math.round((job.payPerHour || 0) * (minutes / 60) * (DATA.RUN_RATE != null ? DATA.RUN_RATE : 0.6))
    if (pay > 0) addMoney(pay)
    const s = getState()
    set({
      stamina: clamp(s.stamina - Math.abs(job.staminaPerHour || 0) * (minutes / 60), 0, 100),
      mood: clamp(s.mood - Math.abs(job.moodPerHour || 0) * (minutes / 60), 0, 100),
    })
    return { ok: true }
  }

  function doBuy(a) {
    const shop = (DATA.SHOPS || {})[a.shopId] || {}
    const locId = shop.locId || a.shopId
    const loc = LOC_MAP[locId]
    if (loc) {
      const d = Math.hypot(loc.pos[0] - sz.pos[0], loc.pos[1] - sz.pos[1])
      if (d > 4) return { ok: false, reason: '不在店里' }
    }
    const cost = a.price * a.qty
    const s = getState()
    if (s.money < cost) return { ok: false, reason: '钱不够' }
    // 只扣钱：脚本商品进解释器背包，不走 store.buy（吃/喝时再 applyEffect）
    addMoney(-cost)
    // 咖啡通行证：当日可上天台
    const goods = shop.goods || (loc && loc.goods) || []
    const good = goods.find((g) => g.id === a.item || g.name === a.item)
    if ((good && good.cafePass) || a.shopId === 'cafe') set({ cafePassDay: s.day })
    return { ok: true }
  }

  function doApplyEffect(a) {
    const s = getState()
    const patch = {}
    if (a.satiety) patch.satiety = clamp(s.satiety + a.satiety, 0, 100)
    if (a.mood) patch.mood = clamp(s.mood + a.mood, 0, 100)
    if (a.cloth) patch.cloth = a.cloth
    if (Object.keys(patch).length) set(patch)
    return { ok: true }
  }

  function doSleep() {
    const s = getState()
    const rent = (LOC_MAP.home_apt && LOC_MAP.home_apt.rent) || 80
    if (s.money < rent) return { ok: false, reason: '交不起房租' }
    addMoney(-rent)
    // 注意：脚本睡觉到 07:00（分钟 420），和手动 E 睡觉的 08:00 不同——城市脚本契约如此
    set({
      minute: 420,
      day: s.day + 1,
      stamina: 100,
      satiety: clamp(s.satiety - 25, 0, 100),
      mood: clamp(s.mood + 15, 0, 100),
    })
    // 回家：posRef 每帧覆盖 sz.pos，必须走 autopilot.teleport 让 Player 搬 posRef
    const home = (DATA.HOME && DATA.HOME.pos) || (LOC_MAP.home_apt && LOC_MAP.home_apt.pos)
    if (home) teleport(home[0], home[1])
    return { ok: true }
  }

  async function doWait(a) {
    let need = gameMinToMs(a.minutes)
    while (need > 0 && alive) {
      const slice = Math.min(250, need)
      await delay(slice)
      need -= slice
    }
    return { ok: true }
  }

  async function execAction(a) {
    switch (a.type) {
      case 'goto': return doGoto(a)
      case 'work': return doWork(a)
      case 'buy': return doBuy(a)
      case 'applyEffect': return doApplyEffect(a)
      case 'sleep': return doSleep()
      case 'wait': return doWait(a)
      case 'say':
        toast(`💬 ${a.text}`)
        return { ok: true }
      case 'log':
        if (cbs.log) cbs.log({ level: a.level || 'info', text: a.text })
        return { ok: true }
      default:
        return { ok: true }
    }
  }

  // ---- 主循环：拉动作 → 执行 → 喂回 {snap, result} ----
  async function runLoop() {
    try {
      for (;;) {
        if (!alive || finished) return
        const { value: action, done } = gen.next(input)
        if (done) { finish('脚本结束'); return }
        if (!action) { finish('脚本结束'); return }
        if (action.type === 'end') { finish(action.reason || '脚本结束'); return }
        const result = await execAction(action)
        if (!alive || finished) return
        input = { snap: snapNow(), result }
      }
    } catch (err) {
      if (alive && !finished) {
        if (cbs.log) cbs.log({ level: 'problem', text: `脚本出错：${(err && err.message) || err}` })
        finish('脚本出错')
      }
    }
  }

  function finish(reason) {
    if (finished) return
    finished = true
    alive = false
    flushTimers()
    stopAutoMove()
    deactivateAuto()
    if (cbs.onEnd) cbs.onEnd(reason)
  }

  // 玩家按移动键接管：暂停脚本，移动权天然回到玩家手里
  function onTakeover() {
    if (alive && !paused && !finished) {
      deactivateAuto()
      paused = true
      stopAutoMove()
      if (cbs.onPause) cbs.onPause('玩家接管')
    }
  }

  return {
    start() {
      if (alive) return
      gen = createRunner(ast, {})
      input = undefined
      alive = true
      paused = false
      finished = false
      activateAuto(onTakeover)
      runLoop()
    },
    pause() {
      if (!alive || paused || finished) return
      paused = true
      stopAutoMove()
      deactivateAuto()
      // 计时尚未到期的不走表，剩余毫秒自动保留——恢复后继续
    },
    resume() {
      if (!alive || !paused || finished) return
      paused = false
      // 手动接管期间可能已经走到另一条街，从当前位置重新寻路。
      walk?.replan()
      // 重新持有移动权；若正停在 goto 中途，100ms 一拍内会重新喂方向
      activateAuto(onTakeover)
    },
    stop() {
      alive = false
      paused = false
      finished = true
      flushTimers()
      stopAutoMove()
      deactivateAuto()
    },
    running() {
      return alive && !finished
    },
  }
}
