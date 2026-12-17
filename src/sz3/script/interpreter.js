// 城市脚本解释器核心：生成器式 runner，环境无关
// 用法：const gen = createRunner(ast, opts)
//   循环：const { value: action, done } = gen.next({ snap, result })
//   runner 只吐动作，绝不自己改世界；驱动方执行后用最新快照+结果喂回来
// 约定：and/or 短路，比较与逻辑运算一律产出 1/0；真值 = 非零（字符串非空也算真）
//   除零 / 未定义变量 / 类型错误 ⇒ 记 problem 日志并终结脚本（end）
//   不认识的词（工作/店/商品/地名）⇒ 记 problem 日志带猜词，跳过该行继续跑
import { JOBS, SHOPS, PLACES, HOME, resolveName, resolveGood, suggestName } from './data.js'

// ---- 表达式求值（scope: {vars, snap}，也导出给测试单用）----
const num = (v, what) => {
  if (typeof v === 'number') return v
  throw new Error(`${what || '运算'}需要数字，拿到的是「${v}」`)
}

export function evalExpr(expr, scope = {}) {
  const vars = scope.vars || {}
  const snap = scope.snap || { money: 0, satiety: 0, stamina: 0, mood: 0, minute: 0, day: 1 }
  const BUILTIN = {
    钱: snap.money, 饱食: snap.satiety, 体力: snap.stamina, 心情: snap.mood,
    时间: snap.minute, 星期: ((snap.day - 1) % 7 + 7) % 7 + 1, 天数: snap.day,
  }
  switch (expr.type) {
    case 'num': return expr.value
    case 'str': return expr.value
    case 'var': {
      if (Object.prototype.hasOwnProperty.call(BUILTIN, expr.name)) return BUILTIN[expr.name]
      if (Object.prototype.hasOwnProperty.call(vars, expr.name)) return vars[expr.name]
      throw new Error(`变量「${expr.name}」还没设过值`)
    }
    case 'un': {
      const v = evalExpr(expr.e, scope)
      if (expr.op === '-') return -num(v, '取负')
      if (expr.op === 'not') return truthy(v) ? 0 : 1
      throw new Error(`不认识的一元运算 ${expr.op}`)
    }
    case 'bin': {
      // and/or 短路，产出 1/0
      if (expr.op === 'and') return truthy(evalExpr(expr.l, scope)) && truthy(evalExpr(expr.r, scope)) ? 1 : 0
      if (expr.op === 'or') return truthy(evalExpr(expr.l, scope)) || truthy(evalExpr(expr.r, scope)) ? 1 : 0
      const l = evalExpr(expr.l, scope)
      const r = evalExpr(expr.r, scope)
      switch (expr.op) {
        case '+': return num(l, '加法') + num(r, '加法')
        case '-': return num(l, '减法') - num(r, '减法')
        case '*': return num(l, '乘法') * num(r, '乘法')
        case '/': {
          const d = num(r, '除法')
          if (d === 0) throw new Error('除以零了')
          return num(l, '除法') / d
        }
        case '%': {
          const d = num(r, '取余')
          if (d === 0) throw new Error('对零取余了')
          return num(l, '取余') % d
        }
        case '==': return l === r ? 1 : 0
        case '!=': return l !== r ? 1 : 0
        case '<': return num(l, '比较') < num(r, '比较') ? 1 : 0
        case '<=': return num(l, '比较') <= num(r, '比较') ? 1 : 0
        case '>': return num(l, '比较') > num(r, '比较') ? 1 : 0
        case '>=': return num(l, '比较') >= num(r, '比较') ? 1 : 0
        default: throw new Error(`不认识的运算 ${expr.op}`)
      }
    }
    default: throw new Error(`不认识的表达式 ${expr.type}`)
  }
}

const truthy = (v) => typeof v === 'string' ? v.length > 0 : !!v

// 运行时词儿解析失败的中文提示
function unknownMsg(kindCN, text, kind) {
  const guess = suggestName(kind, text)
  return `不认识的${kindCN}「${text}」${guess ? `，是不是「${guess}」？` : '，'}这行跳过`
}

export function createRunner(ast, options = {}) {
  const maxStepsPerDay = options.maxStepsPerDay ?? 500
  const maxLoopIters = options.maxLoopIters ?? 1000

  // ---- runner 内部状态（闭包私有）----
  const userVars = Object.create(null)
  const inventory = new Map()   // 商品名 → 数量（库存住在 runner 里，驱动方不管）
  let snap = { money: 0, satiety: 0, stamina: 0, mood: 0, minute: 0, day: 1 }
  let stopped = false           // 停止/致命错误后置真，各层检查快速回卷
  let endYielded = false
  let stepsToday = 0
  let stepDay = 1               // 计步对应的游戏日
  let inTrigger = 0             // >0 表示正在跑触发块，不嵌套触发

  // 顶层语句分类：daily / when 是触发块（按源码顺序），其余是主流程
  const body = ast && ast.body ? ast.body : []
  const triggers = []
  for (const st of body) {
    if (st.type === 'daily') triggers.push({ kind: 'daily', minutes: st.minutes, body: st.body, lastFiredDay: null })
    else if (st.type === 'when') triggers.push({ kind: 'when', cond: st.cond, body: st.body, prev: false })
  }

  const scope = () => ({ vars: userVars, snap })
  const evalIn = (expr) => evalExpr(expr, scope())

  // ---- 触发检查：每个动作边界跑一次 ----
  function* checkTriggers() {
    if (inTrigger > 0 || stopped) return
    let fired = 0
    for (;;) {
      if (stopped) return
      if (++fired > 50) { // 防呆：触发块里睡觉导致天天补火之类
        yield* act({ type: 'log', level: 'problem', text: '触发逻辑打转，已强制跳过本轮' })
        return
      }
      let picked = null
      for (const t of triggers) {
        if (t.kind === 'daily') {
          // 每天一次：跨界时分钟已过点就补火（睡觉跳过也照样补）
          if (t.lastFiredDay !== snap.day && snap.minute >= t.minutes) { picked = t; break }
        } else {
          const cur = truthy(evalIn(t.cond))
          const edge = cur && !t.prev
          t.prev = cur
          if (edge) { picked = t; break }
        }
      }
      if (!picked) return
      inTrigger++
      try {
        if (picked.kind === 'daily') picked.lastFiredDay = snap.day
        yield* execBody(picked.body)
      } finally {
        inTrigger--
      }
    }
  }

  // ---- 动作边界：吐动作 → 等结果 → 记步 → 查触发 ----
  function* act(action) {
    if (stopped) return { ok: false, reason: '已停止' }
    const input = yield action
    if (input && input.snap) snap = input.snap
    const result = (input && input.result) || { ok: true }
    // 计步（log/end 不算步）
    if (action.type !== 'log' && action.type !== 'end') {
      if (snap.day !== stepDay) { stepDay = snap.day; stepsToday = 0 }
      stepsToday++
      if (stepsToday > maxStepsPerDay) {
        yield* actLog('problem', '今天步数用完了，脚本暂停到明天')
        // 快进：原地 wait 到第二天
        const d0 = snap.day
        while (snap.day === d0 && !stopped) {
          const inp = yield { type: 'wait', minutes: 10 }
          if (inp && inp.snap) snap = inp.snap
        }
        stepDay = snap.day
        stepsToday = 0
      }
    }
    if (!stopped) yield* checkTriggers()
    return result
  }

  function* actLog(level, text) {
    const input = yield { type: 'log', level, text }
    if (input && input.snap) snap = input.snap
    return { ok: true }
  }

  // 带猜词的 problem 日志（永不崩脚本）
  function* logUnknown(kindCN, text, kind) {
    yield* act({ type: 'log', level: 'problem', text: unknownMsg(kindCN, text, kind) })
  }

  // ---- 语句执行 ----
  function* execBody(stmts = []) {
    for (let i = 0; i < stmts.length; i++) {
      if (stopped) return
      const st = stmts[i]
      // 保留原始语句顺序，不能让被抽出的触发块两侧变成相邻语句。
      if (stmts === body && (st.type === 'daily' || st.type === 'when')) continue
      yield* execStmt(st, stmts[i + 1])
    }
  }

  function* execStmt(st, next) {
    if (stopped) return
    switch (st.type) {
      case 'goto': {
        // 仅兼容旧示例的连续两句，不扩展到站口、工作别名或其它语句块。
        const legacy = st.target === '会展中心站' && next?.type === 'work' && next.job === '会展兼职'
        const place = legacy ? PLACES.job_expo : resolveName('place', st.target)
        if (!place) { yield* logUnknown('地方', st.target, 'place'); return }
        yield* act({ type: 'goto', place: place.name, pos: place.pos })
        return
      }
      case 'work': {
        const job = resolveName('job', st.job)
        if (!job) { yield* logUnknown('工作', st.job, 'job'); return }
        let minutes = Math.max(1, Math.round(num(evalIn(st.minutes), '打工时长')))
        // 切成 ≤10 分钟一片，片间查触发；驱动方 ok:false 即提前收工
        while (minutes > 0 && !stopped) {
          const slice = Math.min(10, minutes)
          const r = yield* act({ type: 'work', job: job.name, jobId: job.id, minutes: slice })
          minutes -= slice
          if (r && r.ok === false) break
        }
        return
      }
      case 'buy': {
        const shop = resolveName('shop', st.shop)
        if (!shop) { yield* logUnknown('商店', st.shop, 'shop'); return }
        const good = resolveGood(shop.id, st.item)
        if (!good) { yield* logUnknown('商品', st.item, 'item'); return }
        const qty = st.qty == null ? 1 : Math.max(1, Math.round(num(evalIn(st.qty), '购买数量')))
        const r = yield* act({ type: 'buy', shop: shop.name, shopId: shop.id, item: good.name, qty, price: good.price })
        if (r && r.ok) inventory.set(good.name, (inventory.get(good.name) || 0) + qty)
        return
      }
      case 'consume': {
        // 库存按商品名匹配（先精确、再按别名解析成规范名、最后模糊）
        // —— 不然「买 美式」进了库存的规范名「手冲咖啡」，「喝 美式」就找不到
        const t = String(st.item).trim()
        const aliasHit = resolveName('item', t)
        let key = inventory.has(t) ? t
          : (aliasHit && inventory.has(aliasHit.name)) ? aliasHit.name
          : [...inventory.keys()].find((k) => k.includes(t) || t.includes(k))
        const qty = st.qty == null ? 1 : Math.max(1, Math.round(num(evalIn(st.qty), '消耗数量')))
        const have = key ? inventory.get(key) : 0
        if (!key || have < qty) {
          yield* act({ type: 'log', level: 'problem', text: `包里没${key ? '有足够的' : '有'}「${st.item}」（现有 ${have} 个），这行跳过` })
          return
        }
        const good = resolveName('item', key)
        if (!good) {
          inventory.set(key, have - qty)
          yield* act({ type: 'log', level: 'problem', text: `「${key}」的配方数据丢了，只能当普通零嘴吃掉` })
          return
        }
        // 先吐效果动作（数值按数量放大），驱动方确认后才扣库存
        const r = yield* act({
          type: 'applyEffect', item: good.name, qty,
          satiety: (good.satiety || 0) * qty, mood: (good.mood || 0) * qty, cloth: good.cloth || null,
        })
        if (r && r.ok === false) return // 效果没吃上，库存不扣
        inventory.set(key, inventory.get(key) - qty)
        return
      }
      case 'sleep': {
        yield* act({ type: 'sleep' })
        return
      }
      case 'gohome': {
        yield* act({ type: 'goto', place: PLACES.home_apt ? PLACES.home_apt.name : '家', pos: HOME.pos })
        if (st.thenSleep) yield* act({ type: 'sleep' })
        return
      }
      case 'wait': {
        let minutes = Math.max(1, Math.round(num(evalIn(st.minutes), '等待时长')))
        while (minutes > 0 && !stopped) {
          const slice = Math.min(10, minutes)
          const r = yield* act({ type: 'wait', minutes: slice })
          minutes -= slice
          if (r && r.ok === false) break
        }
        return
      }
      case 'say': {
        const v = evalIn(st.text)
        yield* act({ type: 'say', text: String(v) })
        return
      }
      case 'set': {
        userVars[st.name] = evalIn(st.expr)
        return
      }
      case 'if': {
        let hit = false
        for (const arm of st.arms || []) {
          if (truthy(evalIn(arm.cond))) { yield* execBody(arm.body); hit = true; break }
          if (stopped) return
        }
        if (!hit && st.elseBody) yield* execBody(st.elseBody)
        return
      }
      case 'repeat': {
        const times = Math.max(0, Math.round(num(evalIn(st.times), '重复次数')))
        let it = 0
        for (let i = 0; i < times && !stopped; i++) {
          if (++it > maxLoopIters) {
            yield* act({ type: 'log', level: 'problem', text: '循环次数太多，已跳出' })
            return
          }
          yield* execBody(st.body)
        }
        return
      }
      case 'until': {
        let it = 0
        while (!truthy(evalIn(st.cond)) && !stopped) {
          if (++it > maxLoopIters) {
            yield* act({ type: 'log', level: 'problem', text: '循环次数太多，已跳出' })
            return
          }
          yield* execBody(st.body)
        }
        return
      }
      case 'stop': {
        if (!endYielded) {
          endYielded = true
          const inp = yield { type: 'end', reason: '停止' }
          if (inp && inp.snap) snap = inp.snap
        }
        stopped = true
        return
      }
      default:
        yield* act({ type: 'log', level: 'problem', text: `不认识的语句 ${st.type}，跳过` })
    }
  }

  // ---- 主生成器 ----
  function* run() {
    try {
      yield* execBody(body)
      // 主流程跑完不结束：空转 wait，让 daily/when 持续生效
      while (!stopped) {
        yield* act({ type: 'wait', minutes: 10 })
      }
    } catch (e) {
      // 运行时错误（除零/未定义变量等）：记日志并终结
      if (!stopped && !endYielded) {
        endYielded = true
        try {
          const inp = yield { type: 'log', level: 'problem', text: `脚本出错：${e.message}，脚本停了` }
          if (inp && inp.snap) snap = inp.snap
          yield { type: 'end', reason: 'error' }
        } catch { /* 驱动方不理人了，认命 */ }
      }
    }
  }

  const gen = run()
  // 给驱动方开后门：仿真报告要读库存
  gen.getInventory = () => {
    const out = {}
    for (const [k, v] of inventory) if (v > 0) out[k] = v
    return out
  }
  return gen
}
