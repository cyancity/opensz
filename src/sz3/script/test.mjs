// 城市脚本单元测试：node src/sz3/script/test.mjs 直接跑（无浏览器依赖）
// 覆盖：解析、中文报错、循环上限、离线模拟一致性/确定性、步数上限、触发器
import { parse, DslError } from './parser.js'
import { createRunner, evalExpr } from './interpreter.js'
import { simulate } from './simenv.js'
import { resolveName, suggestName } from './data.js'

let pass = 0, fail = 0
const failures = []
function ok(cond, name) {
  if (cond) { pass++; console.log(`  ✓ ${name}`) }
  else { fail++; failures.push(name); console.log(`  ✗ ${name}`) }
}
function section(t) { console.log(`\n== ${t} ==`) }
function throwsWith(src, partOfMsg, name) {
  try {
    parse(src)
    ok(false, `${name}（居然没报错）`)
  } catch (e) {
    const hit = e instanceof DslError ? e.message.includes(partOfMsg) : false
    ok(hit, hit ? name : `${name}（报错内容不对: ${e.message}）`)
  }
}

const START = { money: 200, satiety: 90, stamina: 100, mood: 80, minute: 420, day: 1, pos: [0, -38] }

// ================= 1. 解析 =================
section('解析')
{
  const src = `# 注释行
每天 07:30:
  去 会展中心站
  打工 外卖 4小时
  如果 饱食 < 40:
    买 便利店 饭团 2
  否则如果 心情 < 30:
    去 天台咖啡
    买 天台咖啡 美式
  否则:
    说 "状态不错"
  重复 直到 体力 < 20:
    打工 会展兼职 1小时
  回家 睡觉
`
  const ast = parse(src)
  ok(ast.type === 'program', 'program 根节点')
  const daily = ast.body.find((s) => s.type === 'daily')
  ok(daily && daily.minutes === 450, '每天 07:30 → 450 分钟')
  const w = daily.body.find((s) => s.type === 'work')
  ok(w && w.job === '外卖', '打工 外卖 解析出工作名')
  // 4小时 → bin('*', 4, 60)
  const mins = evalExpr(w.minutes, { vars: {}, snap: START })
  ok(mins === 240, '4小时 = 240 分钟')
  const ifs = daily.body.find((s) => s.type === 'if')
  ok(ifs && ifs.arms.length === 2 && Array.isArray(ifs.elseBody), '如果/否则如果/否则 三支')
  const buy = ifs.arms[0].body.find((s) => s.type === 'buy')
  ok(buy && buy.shop === '便利店' && buy.item === '饭团', '买 店 商品 拆开')
  ok(evalExpr(buy.qty, { vars: {}, snap: START }) === 2, '买的数量 = 2')
  const un = daily.body.find((s) => s.type === 'until')
  ok(un && un.cond, '重复 直到 解析')
  const gh = daily.body.find((s) => s.type === 'gohome')
  ok(gh && gh.thenSleep === true, '回家 睡觉 thenSleep')
}

section('英文别名')
{
  const ast = parse('every 07:30:\n  goto 会展中心站\n  sleep\n')
  const d = ast.body[0]
  ok(d.type === 'daily' && d.body[0].type === 'goto' && d.body[1].type === 'sleep', '英文关键字等价')
}

// ================= 2. 中文报错 =================
section('报错与纠错建议')
throwsWith('如困 饱食 < 40:\n  吃 饭团\n', '如果', '错别字关键词给出建议（如困→如果）')
throwsWith('如果 饱食 < 40\n  吃 饭团\n', '冒号', '缺冒号报错')
throwsWith('每天 07:30:\n打工 外卖 4小时\n', '缩进', '块没缩进报错')
throwsWith('打工 外卖\n', '时长', '打工缺时长报错')
{
  try { parse('如果 1 < 2 < 3:\n  说 "x"\n'); ok(false, '禁止连比（居然没报错）') }
  catch (e) { ok(e instanceof DslError && /第1行/.test(e.message), '连比报错带行号') }
}
{
  try { parse('每天 25:30:\n  睡觉\n'); ok(false, '非法时间（居然没报错）') }
  catch (e) { ok(e instanceof DslError, '非法时间字面量报错') }
}

// ================= 3. 表达式 =================
section('表达式求值')
{
  const scope = { vars: { x: 6 }, snap: { money: 100, satiety: 50, stamina: 80, mood: 60, minute: 810, day: 8 } }
  const ev = (s) => evalExpr(parse(`设 tmp = ${s}\n`).body[0].expr, scope)
  ok(ev('1 + 2 * 3') === 7, '先乘后加')
  ok(ev('(1 + 2) * 3') === 9, '括号优先')
  ok(ev('x * 2') === 12, '用户变量')
  ok(ev('钱 - 40') === 60, '系统变量 钱')
  ok(ev('时间') === 810, '时间 = 当天分钟')
  ok(ev('星期') === 1, '第8天是星期一')
  ok(ev('饱食 < 40') === 0, '比较假 = 0')
  ok(ev('体力 > 20 与 心情 > 20') === 1, '与')
  ok(ev('非 0') === 1, '非')
  ok(ev('10 % 3') === 1, '取余')
}

// ================= 4. 离线模拟 =================
section('离线模拟')
{
  const src = `每天 07:30:
  去 会展中心站
  打工 会展兼职 4小时
  如果 饱食 < 40:
    去 便利店
    买 便利店 饭团 2
    吃 饭团 2
  打工 会展兼职 3小时
  回家 睡觉
`
  const ast = parse(src)
  const r1 = simulate(ast, { ...START }, { gameMinutes: 1440 })
  ok(r1 && typeof r1.earned === 'number', '返回报告')
  ok(r1.earned > 0, `一天有收入（¥${r1.earned}）`)
  ok(r1.endState.money !== START.money || r1.earned > 0, '钱有变化')
  ok(r1.endState.stamina <= 100 && r1.endState.stamina >= 0, '体力在 0-100')
  ok(Array.isArray(r1.events) && r1.events.length > 0, '有事件记录')
  ok(Math.abs(r1.grossEarned - Math.round(r1.earned / 0.6)) <= 2, 'grossEarned ≈ earned/0.6')
  ok(typeof r1.stoppedReason === 'string' && r1.stoppedReason.length > 0, '有结束原因')

  // 确定性：同输入同输出
  const r2 = simulate(ast, { ...START }, { gameMinutes: 1440 })
  ok(JSON.stringify(r1.endState) === JSON.stringify(r2.endState) && r1.earned === r2.earned, '同输入两次模拟结果一致')

  // 多天模拟不炸
  const r3 = simulate(ast, { ...START }, { gameMinutes: 1440 * 5 })
  ok(r3.endState.day >= START.day + 3, `多天推进（第${r3.endState.day}天）`)
  ok(r3.endState.money > START.money, `挂机五天攒下钱（¥${r3.endState.money}）`)
  console.log(`    [参考] 5天报告: 赚¥${r3.earned} 花¥${r3.spent} 问题${r3.problems.length}条`)
}

section('循环与步数上限')
{
  // 死循环 until（条件永假）必须被 loopIters 熔断，且模拟能结束
  // （循环体用纯内部动作「设」——不产 step，迭代数直接撞 1000 上限；
  //   若用「说/等待」会先撞每日 500 步上限，那是另一条保护，见下）
  const ast = parse('重复 直到 0:\n  设 x = 1\n')
  const r = simulate(ast, { ...START }, { gameMinutes: 600 })
  const hitCap = r.problems.some((p) => /循环/.test(p.text)) || r.events.some((e) => /循环/.test(e.text))
  ok(hitCap, 'until 死循环被熔断且有中文提示')

  // 步数上限：每天 500 步触发「步数用完」提示（跨 2 天时总数可以 >500，检验提示而非总数）
  const ast2 = parse('每天 07:00:\n  重复 600 次:\n    说 "刷步数"\n    等待 1分钟\n')
  const r2 = simulate(ast2, { ...START }, { gameMinutes: 1440 })
  const hitSteps = r2.problems.some((p) => /步数/.test(p.text)) || r2.events.some((e) => /步数/.test(e.text))
  ok(hitSteps, '每日步数上限触发提示')
  ok(r2.steps <= 500 * 2 + 100, `步数确实被每日重置封住（实际 ${r2.steps}）`)
}

section('事件触发 / 错误恢复')
{
  // 当：饿了自动吃饭（买好东西的前提下）
  const ast = parse(`每天 08:00:
  买 便利店 饭团 5
当 饱食 < 30:
  吃 饭团
每天 09:00:
  打工 会展兼职 8小时
`)
  const r = simulate(ast, { ...START }, { gameMinutes: 1440 })
  ok(r.problems.filter((p) => /不认识/.test(p.text)).length === 0, '合法脚本无不认识词问题')

  // 不认识的工作名 → 记 problem 但不崩
  const bad = parse('每天 08:00:\n  打工 外买 2小时\n  睡觉\n')
  const rb = simulate(bad, { ...START }, { gameMinutes: 720 })
  ok(rb.problems.some((p) => /外买/.test(p.text)), '不认识的工作记为问题且继续跑')
}

section('离线经济合理性')
{
  // 睡觉扣房租
  const r = simulate(parse('每天 20:00:\n  回家 睡觉\n'), { ...START, money: 100 }, { gameMinutes: 1440 * 3 })
  ok(r.spent >= 80, `房租有扣（共花 ¥${r.spent}）`)
  // 穷得交不起房租 → 出问题但不死循环
  const poor = simulate(parse('每天 20:00:\n  回家 睡觉\n'), { ...START, money: 10 }, { gameMinutes: 1440 * 2 })
  ok(poor.problems.length > 0, '交不起房租记入问题')
}

section('名称解析')
{
  ok(resolveName('job', '程序员')?.locId === 'job_pingan', '程序员→平安')
  ok(resolveName('job', '外卖')?.locId === 'job_waimai', '外卖→驿站')
  ok(resolveName('place', '会展中心站'), '会展中心站可解析')
  ok(resolveName('shop', '便利店'), '便利店可解析')
  ok(typeof suggestName('job', '外买') === 'string', '拼错有建议')
}

// ================= 汇总 =================
console.log(`\n${'='.repeat(30)}`)
console.log(`通过 ${pass} / ${pass + fail}`)
if (fail) {
  console.log('失败项：')
  failures.forEach((f) => console.log(`  - ${f}`))
  process.exit(1)
}
console.log('全部通过 ✅')
