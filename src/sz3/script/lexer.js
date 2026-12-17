// 城市脚本文法切割器：把玩家写的中文脚本切成一串词元
// 纯 ESM，浏览器和 node 都能跑，不许用 eval

export class DslError extends Error {
  constructor(line, col, msg) {
    super(`第${line}行：${msg}`)
    this.name = 'DslError'
    this.line = line
    this.col = col
    this.msg = msg
  }
}

// 关键词表：别名 → 规范中文
const KW = {
  goto: '去', work: '打工', buy: '买', eat: '吃', drink: '喝',
  sleep: '睡觉', home: '回家', wait: '等待', say: '说',
  if: '如果', elif: '否则如果', else: '否则', repeat: '重复',
  until: '直到', times: '次', every: '每天', when: '当',
  stop: '停止', let: '设',
  hour: '小时', hours: '小时', minute: '分钟', minutes: '分钟',
  and: '与', or: '或', not: '非',
}
// 中文本体也算关键词（规范形式映射到自己）
for (const w of ['去','打工','买','吃','喝','睡觉','回家','等待','说','如果','否则如果','否则','重复','直到','次','每天','当','停止','设','小时','分钟','与','或','非']) {
  KW[w] = w
}
// 导出给 parser 做「你是不是想写」提示用
export const KEYWORDS = [...new Set(Object.values(KW))]
export const BUILTINS = ['钱', '饱食', '体力', '心情', '时间', '星期', '天数']

const OPS = ['<=', '>=', '==', '!=', '<', '>', '+', '-', '*', '/', '%', '=', '(', ')', ':']

function isDigit(c) { return c >= '0' && c <= '9' }
function isWordChar(c) {
  // 汉字、字母、数字、下划线都算词的组成部分
  return /[一-鿿A-Za-z0-9_]/.test(c)
}
function isWordStart(c) {
  return /[一-鿿A-Za-z_]/.test(c)
}

export function lex(src) {
  const tokens = []
  const indents = [0] // 缩进栈
  const lines = src.split(/\r\n|\r|\n/)

  for (let li = 0; li < lines.length; li++) {
    const lineNo = li + 1
    const raw = lines[li]

    // 空行、纯注释行：什么词元都不产生
    const stripped = raw.replace(/#.*$/, '')
    if (stripped.trim() === '') continue

    // 数缩进：只允许空格，见到 tab 就报错
    let col = 0
    while (col < stripped.length && (stripped[col] === ' ' || stripped[col] === '\t')) {
      if (stripped[col] === '\t') {
        throw new DslError(lineNo, col + 1, '缩进只能用空格，不要用 Tab 键')
      }
      col++
    }
    const indent = col
    const top = indents[indents.length - 1]
    if (indent > top) {
      indents.push(indent)
      tokens.push({ t: 'indent', v: indent, line: lineNo, col: 1 })
    } else if (indent < top) {
      while (indents.length > 1 && indents[indents.length - 1] > indent) {
        indents.pop()
        tokens.push({ t: 'dedent', v: indent, line: lineNo, col: 1 })
      }
      if (indents[indents.length - 1] !== indent) {
        throw new DslError(lineNo, col + 1, '缩进对不齐：这一行的缩进和上面的块对不上，请检查空格数')
      }
    }

    // 逐字扫描本行
    let i = col
    const n = stripped.length
    const push = (t, v, c) => tokens.push({ t, v, line: lineNo, col: c })

    while (i < n) {
      const c = stripped[i]

      // 空格跳过；注释直接结束本行
      if (c === ' ') { i++; continue }
      if (c === '#') break

      // 字符串："..."，支持 \" 和 \\
      if (c === '"') {
        const startCol = i + 1
        let j = i + 1
        let out = ''
        let closed = false
        while (j < n) {
          const ch = stripped[j]
          if (ch === '\\' && j + 1 < n && (stripped[j + 1] === '"' || stripped[j + 1] === '\\')) {
            out += stripped[j + 1]
            j += 2
            continue
          }
          if (ch === '"') { closed = true; j++; break }
          out += ch
          j++
        }
        if (!closed) throw new DslError(lineNo, startCol, '字符串没有收尾的引号「"」')
        push('str', out, startCol)
        i = j
        continue
      }

      // 数字 / 时间字面量
      if (isDigit(c)) {
        const startCol = i + 1
        let j = i
        while (j < n && isDigit(stripped[j])) j++
        // 形如 07:30 的时间
        if (stripped[j] === ':' && j + 2 < n && isDigit(stripped[j + 1]) && isDigit(stripped[j + 2])) {
          const hh = stripped.slice(i, j)
          // 必须是 1~2 位小时 + 恰好 2 位分钟
          const after = stripped[j + 3]
          if (hh.length <= 2 && (after === undefined || !isDigit(after))) {
            const h = parseInt(hh, 10)
            const m = parseInt(stripped.slice(j + 1, j + 3), 10)
            if (h > 23 || m > 59) {
              throw new DslError(lineNo, startCol, `时间「${hh}:${stripped.slice(j + 1, j + 3)}」不对：小时要 0~23，分钟要 0~59`)
            }
            push('time', h * 60 + m, startCol)
            i = j + 3
            continue
          }
        }
        // 普通数字（含小数）
        let hasDot = false
        if (stripped[j] === '.' && j + 1 < n && isDigit(stripped[j + 1])) {
          hasDot = true
          j++
          while (j < n && isDigit(stripped[j])) j++
        }
        const text = stripped.slice(i, j)
        push('num', hasDot ? parseFloat(text) : parseInt(text, 10), startCol)
        i = j
        continue
      }

      // 词：关键词或标识符
      if (isWordStart(c)) {
        const startCol = i + 1
        // 先试关键词（中文关键词可能是词的前缀，比如「睡觉」单独成词；
        // 但玩家若写「睡觉睡觉」整串连起来，则整个算标识符——所以先按完整词切）
        let j = i
        while (j < n && isWordChar(stripped[j])) j++
        const word = stripped.slice(i, j)
        if (KW[word] !== undefined) {
          push('kw', KW[word], startCol)
          i = j
          continue
        }
        // 英文小写别名统一按小写查（比如 GOTO）
        const low = word.toLowerCase()
        if (KW[low] !== undefined) {
          push('kw', KW[low], startCol)
          i = j
          continue
        }
        // 不自动拆词，整串当标识符——误拼的关键词交给 parser 的「你是不是想写」来提示
        push('ident', word, startCol)
        i = j
        continue
      }

      // 运算符
      let opHit = null
      for (const op of OPS) {
        if (stripped.startsWith(op, i)) { opHit = op; break }
      }
      if (opHit) {
        push('op', opHit, i + 1)
        i += opHit.length
        continue
      }

      // 全角标点给点人情味提示
      if (c === '：') throw new DslError(lineNo, i + 1, '冒号要用英文的「:」，不要用全角「：」')
      if (c === '（' || c === '）') throw new DslError(lineNo, i + 1, '括号要用英文的「( )」，不要用全角')
      if (c === '“' || c === '”') throw new DslError(lineNo, i + 1, '引号要用英文的直引号「"」，不要用弯引号')

      throw new DslError(lineNo, i + 1, `不认识的符号「${c}」`)
    }

    tokens.push({ t: 'newline', v: null, line: lineNo, col: n + 1 })
  }

  // 文件收尾：把所有没关的缩进都退掉
  const lastLine = lines.length
  while (indents.length > 1) {
    indents.pop()
    tokens.push({ t: 'dedent', v: 0, line: lastLine, col: 1 })
  }
  tokens.push({ t: 'eof', v: null, line: lastLine, col: 1 })
  return tokens
}
