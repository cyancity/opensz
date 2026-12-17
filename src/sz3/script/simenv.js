// 城市脚本离线仿真驱动：同一个 runner，跑在纯数据世界里（无随机、可复现）
// 经济规则逐项照搬 src/sz3/store.js 的 update()，按 1 现实秒 = 2 游戏分钟换算：
//   饱食  -0.30/现实秒 ⇒ -0.15/游戏分钟
//   心情  -0.02/现实秒 ⇒ -0.01/游戏分钟
//   体力  不跑且不饿 +1.1/现实秒 ⇒ +0.55/游戏分钟；跑步 -2.2/现实秒 ⇒ -1.1/游戏分钟；
//         饥饿（饱食≤0）额外 -1.2/现实秒 ⇒ -0.6/游戏分钟，且饥饿时不回体力
//   跑步速度 2.2 u/现实秒 ⇒ 1.1 u/游戏分钟；走路 1.0 u/现实秒 ⇒ 0.5 u/游戏分钟
//   打工体力/心情消耗在真实游戏里是完工一次性扣，脚本按分钟摊（等效速率），体力回复照算（与真机一致）
import { createRunner } from './interpreter.js'
import { JOBS, SHOPS, HOME, RUN_RATE } from './data.js'

const clamp = (v, a, b) => Math.max(a, Math.min(b, v))

// 积分步长（游戏分钟）：足够小，穿零点误差可忽略；60 天 ≈ 43 万步，纯加减很快
const DT = 0.2
const NEAR = 3.5 // 交互距离（与真机一致）

export function simulate(ast, startSnap, opts = {}) {
  const budget = opts.gameMinutes
    ?? (opts.days ? opts.days * 1440 : 1440)
  const cap = Math.min(budget, (opts.maxGameMinutes ?? 7 * 1440))

  // ---- 世界状态 ----
  const w = {
    money: Math.round(startSnap.money),
    satiety: startSnap.satiety, stamina: startSnap.stamina, mood: startSnap.mood,
    minute: startSnap.minute, day: startSnap.day,
    pos: [startSnap.pos ? startSnap.pos[0] : 0, startSnap.pos ? startSnap.pos[1] : 0],
    cloth: startSnap.cloth ?? null,
  }
  const startMinuteAbs = (w.day - 1) * 1440 + w.minute
  const elapsed = () => (w.day - 1) * 1440 + w.minute - startMinuteAbs

  const events = [], problems = []
  let earned = 0, spent = 0, gross = 0, steps = 0

  const stamp = () => ({ day: w.day, minute: Math.floor(w.minute) })
  const pushEvent = (text) => events.push({ ...stamp(), text })
  const pushProblem = (text) => problems.push({ ...stamp(), text })

  // 时间推进 dt 游戏分钟 + 被动衰减（工作额外消耗走 workCost）
  function advance(dt, { running = false, work = null } = {}) {
    let t = dt
    while (t > 1e-9) {
      const h = Math.min(DT, t)
      t -= h
      w.minute += h
      if (w.minute >= 1440) { w.minute -= 1440; w.day += 1 }
      const hungry = w.satiety <= 0
      let st = w.stamina
      if (running) st -= 0.825 * h
      else st += (hungry ? 0.09 : 0.675) * h
      if (work) {
        st -= work.staminaPerHour / 60 * h
        w.mood = clamp(w.mood - work.moodPerHour / 60 * h, 0, 100)
      }
      w.stamina = clamp(st, 0, 100)
      w.satiety = clamp(w.satiety - 0.055 * h, 0, 100)
      w.mood = clamp(w.mood - 0.006 * h, 0, 100)
    }
  }

  // 走路/跑步过去：体力>5 就跑（1.1u/游戏分钟），否则走（0.5u/游戏分钟）
  function travel(target) {
    const dist0 = Math.hypot(target[0] - w.pos[0], target[1] - w.pos[1])
    if (dist0 < 1e-9) return 0
    let guard = 0
    for (;;) {
      const dx = target[0] - w.pos[0], dz = target[1] - w.pos[1]
      const dist = Math.hypot(dx, dz)
      if (dist < 1e-6) break
      if (++guard > 200000) break // 防呆
      const running = w.stamina > 40 // 与 liveenv 一致：体力低于 40 走路回体力，别瞎跑
      const speed = running ? 1.1 : 0.5
      const step = Math.min(DT, dist / speed)
      w.pos[0] += dx / dist * speed * step
      w.pos[1] += dz / dist * speed * step
      advance(step, { running })
    }
    w.pos = [target[0], target[1]]
    return dist0
  }

  const nearEnough = (pos) => Math.hypot(pos[0] - w.pos[0], pos[1] - w.pos[1]) <= NEAR

  // ---- 动作执行：返回 { ok, reason? } ----
  function exec(action) {
    switch (action.type) {
      case 'goto': {
        travel(action.pos)
        return { ok: true }
      }
      case 'work': {
        const job = JOBS[action.jobId]
        if (!job) return { ok: false, reason: '工作数据缺失' }
        const loc = LOC_POS[job.locId]
        // 脚本忘了走过去也兜着：自动通勤（与 buy 一致，对野脚本友好）
        if (!nearEnough(loc)) travel(loc)
        pushEvent(`开始打工：${action.job}（${action.minutes} 分钟）`)
        let done = 0, broken = false
        while (done < action.minutes - 1e-9) {
          if (w.stamina <= 0) { broken = true; break }
          const h = Math.min(DT, action.minutes - done)
          advance(h, { work: job })
          done += h
        }
        // 工资按片结算：时薪 × 分钟/60 × 0.6，取整入帐
        const pay = Math.round(job.payPerHour * done / 60 * RUN_RATE)
        const grossPay = job.payPerHour * done / 60
        w.money += pay
        earned += pay
        gross += pay / RUN_RATE // 与 earned 同源：报告里 gross 就是「手动玩大概能赚多少」的展示值
        if (broken) {
          pushProblem(`体力耗尽，被迫停工（${action.job}，结了 ¥${pay}）`)
          return { ok: false, reason: '体力耗尽，被迫停工' }
        }
        pushEvent(`打工结束：${action.job}，收入 ¥${pay}`)
        return { ok: true }
      }
      case 'buy': {
        const shop = SHOPS[action.shopId]
        if (!shop) return { ok: false, reason: '商店数据缺失' }
        const loc = LOC_POS[shop.locId]
        if (!nearEnough(loc)) travel(loc) // 与 work 一致：自动通勤
        const cost = action.price * action.qty
        if (w.money < cost) {
          pushProblem(`钱不够买「${action.item}」（要 ¥${cost}，只有 ¥${w.money}）`)
          return { ok: false, reason: '钱不够' }
        }
        w.money -= cost
        spent += cost
        pushEvent(`买了 ${action.item} ×${action.qty}，花 ¥${cost}`)
        return { ok: true }
      }
      case 'applyEffect': {
        if (action.satiety) w.satiety = clamp(w.satiety + action.satiety, 0, 100)
        if (action.mood) w.mood = clamp(w.mood + action.mood, 0, 100)
        if (action.cloth) w.cloth = action.cloth
        pushEvent(`${action.cloth ? '换上了' : '吃了'} ${action.item}`)
        return { ok: true }
      }
      case 'sleep': {
        // 睡到第二天 07:00
        const rent = HOME.rent
        if (w.money < rent) {
          pushProblem(`交不起房租 ¥${rent}，睡了大街`)
          w.stamina = clamp(w.stamina + 50, 0, 100)
          w.mood = clamp(w.mood - 10, 0, 100)
        } else {
          w.money -= rent
          spent += rent
          w.stamina = 100
          w.satiety = clamp(w.satiety - 25, 0, 100)
          w.mood = clamp(w.mood + 15, 0, 100)
          pushEvent(`睡了一觉，交房租 ¥${rent}`)
        }
        w.day += 1
        w.minute = 7 * 60
        w.pos = [HOME.pos[0], HOME.pos[1]]
        return { ok: true }
      }
      case 'wait': {
        advance(action.minutes)
        return { ok: true }
      }
      case 'say': {
        pushEvent(`说：${action.text}`)
        return { ok: true }
      }
      case 'log': {
        if (action.level === 'problem') pushProblem(action.text)
        else pushEvent(action.text)
        return { ok: true }
      }
      case 'end':
        return { ok: true }
      default:
        return { ok: true }
    }
  }

  const snapOf = () => ({
    money: Math.round(w.money),
    satiety: w.satiety, stamina: w.stamina, mood: w.mood,
    minute: w.minute, day: w.day,
  })

  // ---- 驱动循环 ----
  const gen = createRunner(ast, { maxStepsPerDay: opts.maxStepsPerDay, maxLoopIters: opts.maxLoopIters })
  let input = undefined
  let stoppedReason = null
  let guard = 0
  for (;;) {
    if (++guard > 500000) { stoppedReason = '驱动循环兜底打断（防死循环）'; break }
    const { value: action, done } = gen.next(input)
    if (done) { stoppedReason = stoppedReason || '脚本执行完毕'; break }
    if (!action) { stoppedReason = '脚本执行完毕'; break }
    const result = exec(action)
    if (action.type !== 'log') steps++
    if (action.type === 'end') {
      stoppedReason = action.reason === 'error' ? '脚本出错停止' : '脚本主动停止'
      gen.next({ snap: snapOf(), result })
      break
    }
    if (elapsed() >= cap) { stoppedReason = '模拟时间用完'; break }
    input = { snap: snapOf(), result }
  }

  // ---- 报告（UI 按这个形状渲染，别改字段）----
  const capList = (list, n = 200) => {
    if (list.length <= n) return list
    const half = n / 2
    return [...list.slice(0, half), ...list.slice(-half)]
  }
  return {
    days: Math.round(elapsed() / 1440 * 10) / 10,
    startState: { ...startSnap },
    endState: { ...snapOf(), pos: [w.pos[0], w.pos[1]], cloth: w.cloth },
    earned: Math.round(earned),
    spent: Math.round(spent),
    grossEarned: Math.round(gross),
    rate: RUN_RATE,
    events: capList(events),
    problems: capList(problems),
    inventory: gen.getInventory ? gen.getInventory() : {},
    steps,
    stoppedReason: stoppedReason || '脚本执行完毕',
  }
}

// 地点坐标表（数据层不带 locId→pos 的反向索引，这里补一份）
import { PLACES } from './data.js'
const LOC_POS = {}
for (const p of Object.values(PLACES)) LOC_POS[p.id] = p.pos
// 家不一定在 PLACES 里以 home_apt 缺席，兜底
if (!LOC_POS[HOME.locId]) LOC_POS[HOME.locId] = HOME.pos
