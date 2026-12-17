// 城市脚本语法分析器：手写递归下降，把词元串拼成 AST
// 纯 ESM，浏览器和 node 都能跑，不许用 eval

import { lex, DslError, KEYWORDS, BUILTINS } from './lexer.js'

export { DslError }

// 编辑距离（汉字按字算），给「你是不是想写」用
function lev(a, b) {
  const m = a.length, n = b.length
  if (!m) return n
  if (!n) return m
  let prev = new Array(n + 1)
  for (let j = 0; j <= n; j++) prev[j] = j
  for (let i = 1; i <= m; i++) {
    let cur = [i]
    for (let j = 1; j <= n; j++) {
      cur[j] = Math.min(
        prev[j] + 1,
        cur[j - 1] + 1,
        prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)
      )
    }
    prev = cur
  }
  return prev[n]
}

// 找最接近的词，够像就返回，不像就 null
function suggest(word) {
  let best = null, bestD = Infinity
  for (const cand of [...KEYWORDS, ...BUILTINS]) {
    const d = lev(word, cand)
    if (d < bestD) { bestD = d; best = cand }
  }
  if (!best) return null
  // 最多容忍 2 个字；短词按比例收紧，免得乱猜
  const limit = Math.min(2, Math.max(1, Math.ceil(Math.max(word.length, best.length) / 2)))
  return bestD <= limit ? best : null
}

export function parse(src) {
  const tokens = lex(src)
  let pos = 0

  const peek = () => tokens[pos]
  const next = () => tokens[pos++]
  const is = (t, v) => {
    const tok = tokens[pos]
    return tok && tok.t === t && (v === undefined || tok.v === v)
  }
  const err = (tok, msg) => { throw new DslError(tok.line, tok.col, msg) }

  // 词元的显示文本，报错用
  function tokText(tok) {
    if (tok.t === 'str') return `"${tok.v}"`
    if (tok.t === 'time') {
      const h = Math.floor(tok.v / 60), m = tok.v % 60
      return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`
    }
    if (tok.t === 'num') return String(tok.v)
    if (tok.t === 'ident' || tok.t === 'kw' || tok.t === 'op') return tok.v
    return ''
  }

  // 期待冒号，没有就按header关键词给提示
  function expectColon(kwText) {
    if (is('op', ':')) { next(); return }
    err(peek(), `「${kwText}」后面要有冒号「:」`)
  }

  // 期待换行：语句末尾不该有别的内容
  function expectLineEnd() {
    if (is('newline') || is('eof') || is('dedent')) {
      if (is('newline')) next()
      return
    }
    err(peek(), `这句话后面多了「${tokText(peek())}」`)
  }

  // 解析缩进块：冒号 + 换行 + indent + 若干语句 + dedent
  function parseBlock(kwText, desc) {
    expectColon(kwText)
    if (!is('newline')) {
      err(peek(), `「${desc}」的冒号后面要换行`)
    }
    next() // newline
    if (!is('indent')) {
      err(peek(), `「${desc}」下面要有缩进的内容`)
    }
    next() // indent
    const body = parseStmts(false)
    if (!is('dedent')) {
      err(peek(), `「${desc}」下面的内容没有写完`)
    }
    next() // dedent
    return body
  }

  // 一串语句，直到 eof 或 dedent
  function parseStmts(topLevel) {
    const out = []
    while (!is('eof') && !is('dedent')) {
      if (is('newline')) { next(); continue } // 防御：正常不该出现
      out.push(parseStmt(topLevel))
    }
    return out
  }

  function parseStmt(topLevel) {
    const tok = peek()

    if (tok.t === 'indent') {
      err(tok, '这行缩进多了：只有带冒号「:」的句子下面才能缩进')
    }

    if (tok.t === 'ident') {
      // 玩家八成把关键词写错了，猜猜他想写啥
      const hint = suggest(tok.v)
      err(tok, hint
        ? `不认识的词「${tok.v}」，你是不是想写「${hint}」？`
        : `不认识的词「${tok.v}」，每句话要用「去、打工、买、吃、喝、睡觉、回家、等待、说、如果、重复、设、停止」这样的词开头`)
    }

    if (tok.t !== 'kw') {
      err(tok, `这句话看不懂，开头不该是「${tokText(tok)}」`)
    }

    switch (tok.v) {
      case '每天': return parseDaily(topLevel)
      case '当': return parseWhen(topLevel)
      case '去': return parseGoto()
      case '打工': return parseWork()
      case '买': return parseBuy()
      case '吃': return parseConsume()
      case '喝': return parseConsume()
      case '睡觉': {
        next()
        const line = tok.line
        expectLineEnd()
        return { type: 'sleep', line }
      }
      case '回家': return parseGohome()
      case '等待': return parseWait()
      case '说': return parseSay()
      case '设': return parseSet()
      case '如果': return parseIf()
      case '重复': return parseRepeat()
      case '停止': {
        next()
        const line = tok.line
        expectLineEnd()
        return { type: 'stop', line }
      }
      case '否则如果':
      case '否则':
        err(tok, `「${tok.v}」要紧跟在「如果」那一块的后面`)
        break
      default:
        err(tok, `「${tok.v}」不能作为一句话的开头`)
    }
  }

  function parseDaily(topLevel) {
    const kwTok = next() // 每天
    if (!topLevel) err(kwTok, '「每天」只能写在最外层，不能缩进在别的句子里面')
    if (!is('time')) {
      err(peek(), '「每天」后面要写时间，比如：每天 07:30:')
    }
    const timeTok = next()
    const h = Math.floor(timeTok.v / 60), m = timeTok.v % 60
    const desc = `每天 ${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`
    const body = parseBlock('每天', desc)
    return { type: 'daily', minutes: timeTok.v, body, line: kwTok.line }
  }

  function parseWhen(topLevel) {
    const kwTok = next() // 当
    if (!topLevel) err(kwTok, '「当」只能写在最外层，不能缩进在别的句子里面')
    const cond = parseExpr()
    const body = parseBlock('当', '当 ……')
    return { type: 'when', cond, body, line: kwTok.line }
  }

  function parseGoto() {
    const kwTok = next() // 去
    if (!is('ident')) {
      err(peek(), '「去」后面要写地名，比如：去 会展中心')
    }
    const target = next().v
    expectLineEnd()
    return { type: 'goto', target, line: kwTok.line }
  }

  // 时长单位：小时换算成分钟，分钟照搬
  function withUnit(expr, unitKw) {
    if (unitKw === '小时') {
      return { type: 'bin', op: '*', l: expr, r: { type: 'num', value: 60 } }
    }
    return expr
  }

  function parseDurationUnit() {
    if (is('kw', '小时')) { next(); return '小时' }
    if (is('kw', '分钟')) { next(); return '分钟' }
    return null
  }

  function parseWork() {
    const kwTok = next() // 打工
    if (!is('ident')) {
      err(peek(), '「打工」后面要写干什么活，比如：打工 外卖 4小时')
    }
    const job = next().v
    if (!(is('num') || is('op', '(') || is('op', '-') || is('ident') || is('kw', '非'))) {
      err(peek(), '打工 后面要写时长，比如：打工 外卖 4小时')
    }
    const dur = parseExpr()
    const unit = parseDurationUnit()
    if (!unit) {
      err(peek(), '打工 后面要写时长，比如：打工 外卖 4小时')
    }
    const minutes = withUnit(dur, unit)
    expectLineEnd()
    return { type: 'work', job, minutes, line: kwTok.line }
  }

  function parseBuy() {
    const kwTok = next() // 买
    if (!is('ident')) {
      err(peek(), '「买」后面要写商店和东西，比如：买 便利店 饭团 2')
    }
    const shop = next().v
    if (!is('ident')) {
      err(peek(), '「买」后面除了商店还要写买什么，比如：买 便利店 饭团 2')
    }
    const item = next().v
    const qty = tryParseQty()
    expectLineEnd()
    return { type: 'buy', shop, item, qty, line: kwTok.line }
  }

  function parseConsume() {
    const kwTok = next() // 吃 / 喝
    const verb = kwTok.v
    if (!is('ident')) {
      err(peek(), `「${verb}」后面要写${verb}什么，比如：${verb} 饭团`)
    }
    const item = next().v
    const qty = tryParseQty()
    expectLineEnd()
    return { type: 'consume', item, qty, line: kwTok.line }
  }

  // 可选数量：下一个词元能开头一个表达式才算，否则算没有
  function tryParseQty() {
    if (is('num') || is('str') || is('ident') || is('op', '(') || is('op', '-') || is('kw', '非')) {
      return parseExpr()
    }
    return null
  }

  function parseGohome() {
    const kwTok = next() // 回家
    let thenSleep = false
    if (is('kw', '睡觉')) {
      next()
      thenSleep = true
    }
    expectLineEnd()
    return { type: 'gohome', thenSleep, line: kwTok.line }
  }

  function parseWait() {
    const kwTok = next() // 等待
    if (!(is('num') || is('op', '(') || is('op', '-') || is('ident') || is('kw', '非'))) {
      err(peek(), '等待 后面要写时长，比如：等待 30分钟')
    }
    const dur = parseExpr()
    const unit = parseDurationUnit()
    if (!unit) {
      err(peek(), '等待 后面要写时长，比如：等待 30分钟')
    }
    const minutes = withUnit(dur, unit)
    expectLineEnd()
    return { type: 'wait', minutes, line: kwTok.line }
  }

  function parseSay() {
    const kwTok = next() // 说
    if (is('newline') || is('eof') || is('dedent')) {
      err(kwTok, '「说」后面要写说的内容，比如：说 "好累"')
    }
    const text = parseExpr()
    expectLineEnd()
    return { type: 'say', text, line: kwTok.line }
  }

  function parseSet() {
    const kwTok = next() // 设
    if (!is('ident')) {
      err(peek(), '「设」后面要写变量名，比如：设 x = 1')
    }
    const name = next().v
    if (!is('op', '=')) {
      err(peek(), '「设」要用「=」赋值，比如：设 x = 1')
    }
    next()
    const expr = parseExpr()
    expectLineEnd()
    return { type: 'set', name, expr, line: kwTok.line }
  }

  function parseIf() {
    const kwTok = next() // 如果
    const cond = parseExpr()
    const body = parseBlock('如果', '如果 ……')
    const arms = [{ cond, body }]
    let elseBody = null

    for (;;) {
      if (is('kw', '否则如果')) {
        next()
        const c = parseExpr()
        const b = parseBlock('否则如果', '否则如果 ……')
        arms.push({ cond: c, body: b })
        continue
      }
      if (is('kw', '否则')) {
        next()
        // 顺手照顾写成「否则 如果」的
        if (is('kw', '如果')) {
          next()
          const c = parseExpr()
          const b = parseBlock('否则如果', '否则如果 ……')
          arms.push({ cond: c, body: b })
          continue
        }
        elseBody = parseBlock('否则', '否则')
      }
      break
    }
    return { type: 'if', arms, elseBody, line: kwTok.line }
  }

  function parseRepeat() {
    const kwTok = next() // 重复
    if (is('kw', '直到')) {
      next()
      const cond = parseExpr()
      const body = parseBlock('重复 直到', '重复 直到 ……')
      return { type: 'until', cond, body, line: kwTok.line }
    }
    const times = parseExpr()
    if (!is('kw', '次')) {
      err(peek(), '「重复」后面要写几次，比如：重复 3 次:')
    }
    next()
    const body = parseBlock('重复', '重复 …… 次')
    return { type: 'repeat', times, body, line: kwTok.line }
  }

  // ===== 表达式：优先级从低到高一层层下来 =====

  function parseExpr() { return parseOr() }

  function parseOr() {
    let l = parseAnd()
    while (is('kw', '或')) {
      next()
      l = { type: 'bin', op: 'or', l, r: parseAnd() }
    }
    return l
  }

  function parseAnd() {
    let l = parseNot()
    while (is('kw', '与')) {
      next()
      l = { type: 'bin', op: 'and', l, r: parseNot() }
    }
    return l
  }

  function parseNot() {
    if (is('kw', '非')) {
      next()
      return { type: 'un', op: 'not', e: parseNot() }
    }
    return parseCmp()
  }

  const CMP_OPS = ['<', '<=', '>', '>=', '==', '!=']

  function parseCmp() {
    const l = parseAdd()
    if (is('op') && CMP_OPS.includes(peek().v)) {
      const op = next().v
      const r = parseAdd()
      if (is('op') && CMP_OPS.includes(peek().v)) {
        err(peek(), '不能连着比较（像 a < b < c 这样），请拆开用「与」连接')
      }
      return { type: 'bin', op, l, r }
    }
    return l
  }

  function parseAdd() {
    let l = parseMul()
    while (is('op', '+') || is('op', '-')) {
      const op = next().v
      l = { type: 'bin', op, l, r: parseMul() }
    }
    return l
  }

  function parseMul() {
    let l = parseUnary()
    while (is('op', '*') || is('op', '/') || is('op', '%')) {
      const op = next().v
      l = { type: 'bin', op, l, r: parseUnary() }
    }
    return l
  }

  function parseUnary() {
    if (is('op', '-')) {
      next()
      return { type: 'un', op: '-', e: parseUnary() }
    }
    return parsePrimary()
  }

  function parsePrimary() {
    const tok = peek()
    if (tok.t === 'num') { next(); return { type: 'num', value: tok.v } }
    if (tok.t === 'str') { next(); return { type: 'str', value: tok.v } }
    if (tok.t === 'ident') { next(); return { type: 'var', name: tok.v } }
    if (is('op', '(')) {
      next()
      const e = parseExpr()
      if (!is('op', ')')) {
        err(peek(), '括号没有合上，缺一个「)」')
      }
      next()
      return e
    }
    if (tok.t === 'newline' || tok.t === 'eof' || tok.t === 'dedent') {
      err(tok, '这里缺一个值')
    }
    err(tok, `这里不该出现「${tokText(tok)}」`)
  }

  // ===== 开跑 =====
  const body = parseStmts(true)
  if (!is('eof')) {
    err(peek(), '脚本结尾有看不懂的内容')
  }
  return { type: 'program', body }
}
