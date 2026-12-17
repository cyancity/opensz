// tools/review/structure.mjs
// 深圳开放世界源码结构审查。使用项目已有的 Vite 解析器，不加载项目配置，不执行被审源码。
//
// 在项目根目录运行，建议每次 PR 和每周定时运行。
// node tools/review/structure.mjs
// node tools/review/structure.mjs --json > structure-baseline.json
// node tools/review/structure.mjs --baseline structure-baseline.json
// node tools/review/structure.mjs --baseline structure-baseline.json --json
// node tools/review/structure.mjs --self-test
//
// 基线采用人工审核通过的完整 JSON 报告，禁止在 CI 中自动覆盖。
// 退出码 0 表示无新增或恶化问题，1 表示发现问题，2 表示审查未完成。

import { lstatSync, readdirSync, readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { posix, resolve, join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { strict as assert } from 'node:assert'

const SCHEMA = 'shenzhen-structure/v1'
const DEFAULT_LIMITS = Object.freeze({ fanOut: 12, lines: 600 })
const CODE = /\.(?:js|jsx|mjs)$/i
const JSON_FILE = /\.json$/i
const EXTENSIONS = ['.js', '.mjs', '.jsx', '.json']
const EXCLUDED = new Set(['node_modules', 'dist', '.git'])
const RULES = new Set(['cycle', 'fan-out', 'large-module', 'data-to-ui'])
const UI_PACKAGES = ['react', 'react-dom', '@react-three/fiber', '@react-three/drei']

const HELP = `深圳源码结构审查
用法  node tools/review/structure.mjs [参数]

  --root DIR          项目根目录，默认当前工作目录
  --baseline FILE     读取已审核的 JSON 报告，使用 - 从标准输入读取
  --json              输出机器可读 JSON，默认输出中文 Markdown
  --fan-out N         本地直接依赖数上限，默认 12
  --lines N           模块物理行数上限，默认 600
  --self-test         运行内存最小自检
  --help              显示帮助

仅分析 src 下的 JS、JSX、MJS 模块及 JSON 依赖目标。
对 server 与 tools 仅枚举模块文件名，用于核对测试支撑引用。
退出码  0 通过，1 新增或恶化，2 参数、基线、读取或解析失败。
`

class ReviewError extends Error {
  constructor(message, file = null) {
    super(message)
    this.file = file
  }
}

function compare(a, b) {
  return a < b ? -1 : a > b ? 1 : 0
}

function parseOptions(argv) {
  const options = {
    root: process.cwd(),
    baseline: null,
    json: false,
    help: false,
    selfTest: false,
    limits: { ...DEFAULT_LIMITS }
  }

  const seen = new Set()

  for (let i = 0; i < argv.length; i++) {
    const key = argv[i]
    if (seen.has(key)) throw new ReviewError('参数重复，请检查运行参数。')
    seen.add(key)

    if (key === '--json') {
      options.json = true
    } else if (key === '--help' || key === '-h') {
      options.help = true
    } else if (key === '--self-test') {
      options.selfTest = true
    } else if (['--root', '--baseline', '--fan-out', '--lines'].includes(key)) {
      const value = argv[++i]
      if (!value || value.startsWith('--')) {
        throw new ReviewError('参数缺少有效值。')
      }

      if (key === '--root') {
        options.root = resolve(value)
      } else if (key === '--baseline') {
        options.baseline = value
      } else {
        const number = Number(value)
        if (!/^[1-9]\d*$/.test(value) || !Number.isSafeInteger(number)) {
          throw new ReviewError('阈值必须是正整数。')
        }
        options.limits[key === '--lines' ? 'lines' : 'fanOut'] = number
      }
    } else {
      throw new ReviewError('存在未知参数，请使用 --help 查看用法。')
    }
  }

  return options
}

// 只输出相对模块名。禁止原样传播系统异常、解析器诊断、源码片段和外部路径。
function safeJSON(value) {
  return JSON.stringify(value, null, 2).replace(
    /[<>&`$#%\u007f-\u009f\u2028\u2029\u202a-\u202e\u2066-\u2069]|:(?=:)/g,
    char => '\\u' + char.charCodeAt(0).toString(16).padStart(4, '0')
  )
}

function markdownName(value) {
  const encoded = Array.from(value, char => {
    if (/^[a-zA-Z0-9._/@\-\u3400-\u9fff]$/u.test(char)) return char
    return '\\u{' + char.codePointAt(0).toString(16) + '}'
  }).join('')
  return '`' + encoded + '`'
}

function readSources(root) {
  const files = new Map()
  const testTargets = new Set()
  const sourceRoot = join(root, 'src')
  const manifest = join(root, 'package.json')

  try {
    if (!lstatSync(manifest).isFile() || !lstatSync(sourceRoot).isDirectory()) {
      throw new Error()
    }
    const pkg = JSON.parse(readFileSync(manifest, 'utf8').replace(/^\uFEFF/, ''))
    if (!pkg || typeof pkg !== 'object' || Array.isArray(pkg)) throw new Error()
  } catch {
    throw new ReviewError('项目根目录缺少可读的 package.json 或 src 目录。')
  }

  function walk(directory, relative, namesOnly = false) {
    let entries
    try {
      entries = readdirSync(directory, { withFileTypes: true })
        .sort((a, b) => compare(a.name, b.name))
    } catch {
      throw new ReviewError('无法读取源码目录。', relative)
    }

    for (const entry of entries) {
      if (EXCLUDED.has(entry.name)) continue

      const name = relative + '/' + entry.name
      const absolute = join(directory, entry.name)

      if (entry.isSymbolicLink()) {
        if (namesOnly) continue
        throw new ReviewError('发现符号链接，已停止扫描以防越界读取。', name)
      }

      if (entry.isDirectory()) {
        walk(absolute, name, namesOnly)
      } else if (namesOnly) {
        if (entry.isFile() && CODE.test(name)) testTargets.add(name)
      } else if (entry.isFile() && CODE.test(name)) {
        try {
          files.set(name, readFileSync(absolute, 'utf8'))
        } catch {
          throw new ReviewError('无法读取源码模块。', name)
        }
      } else if (entry.isFile() && JSON_FILE.test(name)) {
        // JSON 是依赖图叶节点，无需读取数据内容。
        files.set(name, null)
      }
    }
  }

  walk(sourceRoot, 'src')

  if (![...files.keys()].some(name => CODE.test(name))) {
    throw new ReviewError('src 中没有可审查的 JavaScript 模块。')
  }

  // 不按被审源码拼接磁盘路径，也不读入或执行工具、服务端模块。
  for (const name of ['server', 'tools']) {
    const directory = join(root, name)
    if (lstatSync(directory, { throwIfNoEntry: false })?.isDirectory()) walk(directory, name, true)
  }
  return { files, testTargets }
}

function literalString(node) {
  if (!node) return null

  if (node.type === 'Literal' || node.type === 'StringLiteral') {
    return typeof node.value === 'string' ? node.value : null
  }

  if (node.type === 'TemplateLiteral' && node.expressions.length === 0) {
    return node.quasis[0]?.value?.cooked ?? null
  }

  if (node.type === 'BinaryExpression' && node.operator === '+') {
    const left = literalString(node.left)
    const right = literalString(node.right)
    return left !== null && right !== null ? left + right : null
  }

  return null
}

function extractImports(program) {
  const imports = new Set()
  let nodeTest = false
  const visited = new WeakSet()
  const stack = [program]
  let dynamicUnknown = 0
  let globUnknown = 0

  while (stack.length) {
    const node = stack.pop()

    if (!node || typeof node !== 'object' || visited.has(node)) continue
    visited.add(node)

    if (Array.isArray(node)) {
      for (const child of node) stack.push(child)
      continue
    }

    if (
      node.type === 'ImportDeclaration' ||
      node.type === 'ExportAllDeclaration' ||
      node.type === 'ExportNamedDeclaration'
    ) {
      if (node.source) {
        const specifier = literalString(node.source)
        if (specifier === null) throw new Error('Invalid module source')
        if (node.type === 'ImportDeclaration' && specifier === 'node:test') nodeTest = true
        imports.add(specifier)
      }
    } else if (
      node.type === 'ImportExpression' ||
      (node.type === 'CallExpression' && node.callee?.type === 'Import')
    ) {
      const specifier = literalString(node.source ?? node.arguments?.[0])
      if (specifier === null) dynamicUnknown++
      else imports.add(specifier)
    } else if (
      node.type === 'CallExpression' &&
      node.callee?.type === 'MemberExpression' &&
      node.callee.object?.type === 'MetaProperty' &&
      node.callee.object.meta?.name === 'import' &&
      node.callee.object.property?.name === 'meta' &&
      (node.callee.property?.name === 'glob' ||
        literalString(node.callee.property) === 'glob')
    ) {
      globUnknown++
    }

    for (const key of Object.keys(node)) {
      if (key === 'parent' || key === 'loc' || key === 'comments' || key === 'tokens') {
        continue
      }
      const child = node[key]
      if (child && typeof child === 'object') stack.push(child)
    }
  }

  return { imports: [...imports].sort(), dynamicUnknown, globUnknown, nodeTest }
}

// 先验证解析器确实支持 JSX、动态导入和转导出，避免将解析失败误报为零依赖。
export async function loadParser() {
  const probe = `
    import './a.js'
    export { x } from './b.js'
    export * from './c.js'
    const view = <div>{import(\`./d.js\`)}</div>
    // import './ignored.js'
    const text = "import('ignored')"
  `

  async function usable(parse) {
    try {
      const result = extractImports(await parse(probe))
      return result.imports.join('|') === './a.js|./b.js|./c.js|./d.js'
    } catch {
      return false
    }
  }

  try {
    const vite = await import('vite')

    for (const name of ['parseAstAsync', 'parseAst']) {
      if (typeof vite[name] !== 'function') continue
      const parse = code => vite[name](code, { jsx: true })
      if (await usable(parse)) return parse
    }
  } catch {
    // 部分 Vite 版本通过其自带的 Rolldown 提供解析器。
  }

  try {
    const requireFromVite = createRequire(import.meta.resolve('vite'))
    const url = pathToFileURL(requireFromVite.resolve('rolldown/utils')).href
    const parser = await import(url)
    const parseSync = parser.parseSync ?? parser.default?.parseSync

    if (typeof parseSync === 'function') {
      const parse = code => {
        const result = parseSync('source.jsx', code, {
          lang: 'jsx',
          sourceType: 'module'
        })
        if (result.errors?.length || !result.program) throw new Error()
        return result.program
      }
      if (await usable(parse)) return parse
    }
  } catch {
    // 不回退至正则匹配，以免错误放行。
  }

  throw new ReviewError('无法使用项目已有的 Vite JSX 解析器，请检查项目依赖及 Node 版本。')
}

function resolveImport(from, specifier, files, testTargets) {
  const clean = specifier.split(/[?#]/, 1)[0]
  const suffix = specifier.slice(clean.length)

  if (/[?&](?:raw|url|inline|worker|sharedworker)(?:[=&#]|$)/.test(suffix)) {
    return { kind: 'asset' }
  }

  if (!clean.startsWith('./') && !clean.startsWith('../') &&
      !clean.startsWith('/') && clean !== '.' && clean !== '..') {
    const ui = UI_PACKAGES.find(pkg => clean === pkg || clean.startsWith(pkg + '/'))
    if (ui) return { kind: 'ui-package', target: ui }
    if (clean.startsWith('@/') || clean.startsWith('~/') || specifier.startsWith('#')) {
      return { kind: 'alias' }
    }
    return { kind: 'external' }
  }

  const base = clean.startsWith('/')
    ? posix.normalize(clean.slice(1))
    : posix.normalize(posix.join(posix.dirname(from), clean))

  // 仅查找已枚举的文件，不根据 import 文本访问文件系统。
  if (base !== 'src' && !base.startsWith('src/')) {
    if (testTargets?.has(base) && /^(?:server|tools)\//.test(base) && CODE.test(base) &&
        posix.relative(posix.dirname(from), base) === specifier) {
      return { kind: 'test-support', target: base }
    }
    return { kind: 'outside' }
  }

  const candidates = [
    base,
    ...EXTENSIONS.map(ext => base + ext),
    ...EXTENSIONS.map(ext => posix.join(base, 'index' + ext))
  ]

  for (const candidate of candidates) {
    if (files.has(candidate)) return { kind: 'local', target: candidate }
  }

  if (posix.extname(base) && !CODE.test(base) && !JSON_FILE.test(base)) {
    return { kind: 'asset' }
  }

  return { kind: 'unresolved' }
}

function isTest(name) {
  return /(?:^|\/)(?:test|[^/]+\.(?:test|spec))\.(?:mjs|js|jsx)$/i.test(name)
}

function isData(name) {
  if (isTest(name)) return false

  return /\/(?:data|content)\//i.test(name) ||
    /\/(?:data|locations|profiles|fares|landmarkHeights|osmWays)\.(?:js|mjs)$/.test(name) ||
    /\/[^/]+Data\.(?:js|mjs)$/.test(name) ||
    /^src\/maps\/[^/]+\.(?:js|mjs)$/.test(name)
}

function isUI(name) {
  return /\.jsx$/i.test(name) ||
    /\/(?:ui|components|views|hud)\//i.test(name)
}

function countLines(source) {
  if (!source.length) return 0
  const breaks = source.match(/\r\n|[\r\n\u2028\u2029]/g)?.length ?? 0
  return breaks + (/[\r\n\u2028\u2029]$/.test(source) ? 0 : 1)
}

// 非递归 Kosaraju，避免深依赖链耗尽 JavaScript 调用栈。
function findCycles(graph) {
  const reverse = new Map()
  const order = []
  const seen = new Set()

  for (const name of graph.keys()) reverse.set(name, [])

  for (const [from, targets] of graph) {
    for (const target of targets) reverse.get(target).push(from)
  }

  for (const start of graph.keys()) {
    if (seen.has(start)) continue
    seen.add(start)

    const stack = [{ name: start, index: 0 }]

    while (stack.length) {
      const frame = stack[stack.length - 1]
      const targets = graph.get(frame.name)

      if (frame.index < targets.length) {
        const next = targets[frame.index++]
        if (!seen.has(next)) {
          seen.add(next)
          stack.push({ name: next, index: 0 })
        }
      } else {
        order.push(frame.name)
        stack.pop()
      }
    }
  }

  seen.clear()
  const groups = []

  while (order.length) {
    const start = order.pop()
    if (seen.has(start)) continue

    const stack = [start]
    const members = []
    seen.add(start)

    while (stack.length) {
      const name = stack.pop()
      members.push(name)

      for (const next of reverse.get(name)) {
        if (!seen.has(next)) {
          seen.add(next)
          stack.push(next)
        }
      }
    }

    if (members.length > 1 || graph.get(start).includes(start)) {
      groups.push(members.sort())
    }
  }

  return groups.sort((a, b) => compare(a[0], b[0]))
}

function issueKey(issue) {
  return JSON.stringify([issue.rule, issue.file, issue.target ?? null])
}

function indexBaseline(report, limits) {
  const index = new Map()
  if (report === null) return index

  function invalid() {
    throw new ReviewError('基线格式无效、存在重复问题或阈值不一致，请重新审核生成。')
  }

  if (
    report?.schema !== SCHEMA ||
    report.complete !== true ||
    report.limits?.fanOut !== limits.fanOut ||
    report.limits?.lines !== limits.lines ||
    !Array.isArray(report.findings)
  ) invalid()

  for (const issue of report.findings) {
    if (!issue || !RULES.has(issue.rule) ||
        typeof issue.file !== 'string' || !issue.file.startsWith('src/')) invalid()

    if (issue.rule === 'cycle' || issue.rule === 'data-to-ui') {
      if (typeof issue.target !== 'string' ||
          (!issue.target.startsWith('src/') &&
           !(issue.rule === 'data-to-ui' && UI_PACKAGES.includes(issue.target)))) {
        invalid()
      }
    } else {
      const limit = issue.rule === 'fan-out' ? limits.fanOut : limits.lines
      if (issue.target !== undefined ||
          !Number.isSafeInteger(issue.value) || issue.value <= limit) invalid()
    }

    const key = issueKey(issue)
    if (index.has(key)) invalid()
    index.set(key, issue)
  }

  return index
}

function readBaseline(filename) {
  if (filename === null) return null

  try {
    if (filename !== '-' && !lstatSync(filename).isFile()) throw new Error()
    const contents = readFileSync(filename === '-' ? 0 : filename, 'utf8')
    const report = JSON.parse(contents.replace(/^\uFEFF/, ''))
    if (!report || typeof report !== 'object') throw new Error()
    return report
  } catch {
    throw new ReviewError('无法读取基线 JSON，请检查文件内容及读取权限。')
  }
}

// 每个数据模块分别追踪可达的首个 UI 边界，同时保留最短依赖路径。
function findUIPaths(start, graph, packages) {
  const parent = new Map([[start, null]])
  const queue = [start]
  const paths = new Map()

  function record(from, target) {
    if (paths.has(target)) return

    const path = [target]
    for (let node = from; node !== null; node = parent.get(node)) path.push(node)
    paths.set(target, path.reverse())
  }

  for (let i = 0; i < queue.length; i++) {
    const from = queue[i]

    for (const pkg of packages.get(from)) record(from, pkg)

    for (const target of graph.get(from)) {
      if (isUI(target)) {
        record(from, target)
      } else if (!parent.has(target)) {
        parent.set(target, from)
        queue.push(target)
      }
    }
  }

  return paths
}

export async function analyze(files, parse, limits = DEFAULT_LIMITS, baseline = null, testTargets = new Set()) {
  const previous = indexBaseline(baseline, limits)
  const graph = new Map()
  const packages = new Map()
  const modules = []
  const findings = []
  const gaps = []
  const coverageChecks = []
  const referenced = new Set()

  for (const file of [...files.keys()].sort()) {
    if (!CODE.test(file)) continue

    const source = files.get(file)
    let extracted

    try {
      const program = await parse(source)
      if (program?.type !== 'Program') throw new Error()
      extracted = extractImports(program)
    } catch {
      throw new ReviewError('源码解析失败，审查结果不可作为基线。', file)
    }

    const dependencies = new Set()
    const uiPackages = new Set()
    const eligible = isTest(file) && extracted.nodeTest
    const support = []
    const coverage = {
      dynamic: extracted.dynamicUnknown,
      glob: extracted.globUnknown,
      alias: 0,
      unresolved: 0,
      outside: 0
    }

    for (const specifier of extracted.imports) {
      const result = resolveImport(file, specifier, files, eligible ? testTargets : null)

      if (result.kind === 'local') {
        dependencies.add(result.target)
        referenced.add(result.target)
      } else if (result.kind === 'test-support') {
        support.push(result.target)
      } else if (result.kind === 'ui-package') {
        uiPackages.add(result.target)
      } else if (Object.hasOwn(coverage, result.kind)) {
        coverage[result.kind]++
      }
    }

    const targets = [...dependencies].sort()
    const lines = countLines(source)
    const fanOut = targets.length

    graph.set(file, targets.filter(target => CODE.test(target)))
    packages.set(file, [...uiPackages].sort())

    const entry = {
      file,
      lines,
      fanOut,
      dependencies: targets,
      data: isData(file),
      ui: isUI(file)
    }
    modules.push(entry)
    coverageChecks.push({ entry, coverage, support })

    if (fanOut > limits.fanOut) {
      findings.push({ rule: 'fan-out', file, value: fanOut })
    }

    if (lines > limits.lines) {
      findings.push({ rule: 'large-module', file, value: lines })
    }
  }

  // 只有独立运行的 Node 测试入口可引用测试支撑文件。被 src 引用的
  // 模块即使名为 *.test.mjs 也按普通模块审查，防止生产链路借道。
  let testSupportEdges = 0
  for (const { entry, coverage, support } of coverageChecks) {
    if (support.length && !referenced.has(entry.file)) {
      entry.testSupport = support.sort()
      testSupportEdges += support.length
    } else {
      coverage.outside += support.length
    }
    if (Object.values(coverage).some(Boolean)) gaps.push({ file: entry.file, ...coverage })
  }

  const cycles = findCycles(graph)

  // 循环以有向边为身份。即使强连通分量成员相同，新增的内部边仍会被检出。
  for (const members of cycles) {
    const memberSet = new Set(members)

    for (const file of members) {
      for (const target of graph.get(file)) {
        if (memberSet.has(target)) {
          findings.push({ rule: 'cycle', file, target })
        }
      }
    }
  }

  for (const file of graph.keys()) {
    if (!isData(file)) continue

    for (const [target, path] of findUIPaths(file, graph, packages)) {
      findings.push({ rule: 'data-to-ui', file, target, path })
    }
  }

  findings.sort((a, b) => compare(issueKey(a), issueKey(b)))

  let added = 0
  let worsened = 0
  let improved = 0
  let unchanged = 0

  for (const issue of findings) {
    const key = issueKey(issue)
    const old = previous.get(key)

    if (!old) {
      issue.status = 'new'
      added++
    } else if (issue.value !== undefined && issue.value > old.value) {
      issue.status = 'worsened'
      issue.previous = old.value
      worsened++
    } else if (issue.value !== undefined && issue.value < old.value) {
      issue.status = 'improved'
      issue.previous = old.value
      improved++
    } else {
      issue.status = 'unchanged'
      unchanged++
    }

    previous.delete(key)
  }

  // 已消失的问题仅计入统计，不抵扣其他文件的新问题。
  return {
    schema: SCHEMA,
    complete: true,
    hasBaseline: baseline !== null,
    limits: { ...limits },
    summary: {
      modules: modules.length,
      edges: modules.reduce((sum, item) => sum + item.fanOut, 0),
      cycleGroups: cycles.length,
      findings: findings.length,
      added,
      worsened,
      improved,
      unchanged,
      resolved: previous.size,
      coverageWarnings: gaps.length,
      testSupportEdges,
      regressions: added + worsened
    },
    findings,
    cycles,
    gaps,
    modules
  }
}

const RULE_LABELS = {
  cycle: '循环依赖边',
  'fan-out': '直接依赖过多',
  'large-module': '超大模块',
  'data-to-ui': '数据反向依赖 UI'
}

const STATUS_LABELS = {
  new: '新增',
  worsened: '恶化',
  improved: '改善',
  unchanged: '存量'
}

export function renderMarkdown(report) {
  const s = report.summary
  const lines = [
    '# 深圳项目源码结构审查',
    '',
    s.regressions
      ? `**未通过**，发现 ${s.added} 项新增问题和 ${s.worsened} 项恶化问题。`
      : '**通过**，未发现新增或恶化问题。',
    '',
    `共扫描 ${s.modules} 个模块、${s.edges} 条本地依赖，发现 ${s.cycleGroups} 个循环依赖组。`,
    `现存 ${s.findings} 项问题，其中 ${s.unchanged} 项未变化、${s.improved} 项改善，另有 ${s.resolved} 项已消失。`,
    ''
  ]

  if (!report.hasBaseline) {
    lines.push('本次未提供基线，所有现存问题均按新增处理。', '')
  }

  lines.push(
    '## 审查口径',
    '',
    `- 直接依赖超过 ${report.limits.fanOut} 个时提示拆分职责，按去重后的本地代码和 JSON 目标计算。`,
    `- 物理行数超过 ${report.limits.lines} 行时提示拆分模块，计入注释和空行，便于稳定复查。`,
    '- 阈值是维护成本的初始预警值，未依据当前项目实测分布校准。',
    '- 循环按强连通分量中的有向边逐条比较，包含自引用和可静态解析的动态导入。',
    '- 数据层按 data、content、maps 目录及 Data、profiles、locations 等文件名识别。',
    '- UI 层按 JSX、界面目录及 React 相关包识别，检查直接与间接反向依赖。',
    '- 包含测试模块。第三方包、样式及资源不计入本地直接依赖数。',
    '- 独立 Node 测试入口引用的 server、tools 模块只核对文件名，单独列出，不纳入 src 内部依赖图。',
    ''
  )

  if (report.findings.length) {
    lines.push(
      '## 问题明细',
      '',
      '| 状态 | 规则 | 模块 | 数值或依赖路径 |',
      '| --- | --- | --- | --- |'
    )

    const priority = { new: 0, worsened: 1, unchanged: 2, improved: 3 }
    const sorted = [...report.findings].sort(
      (a, b) => priority[a.status] - priority[b.status] ||
        compare(issueKey(a), issueKey(b))
    )

    for (const issue of sorted) {
      let detail

      if (issue.rule === 'cycle') {
        detail = '→ ' + markdownName(issue.target)
      } else if (issue.rule === 'data-to-ui') {
        detail = issue.path.map(markdownName).join(' → ')
      } else {
        const limit = issue.rule === 'fan-out'
          ? report.limits.fanOut
          : report.limits.lines
        const before = issue.previous === undefined ? '' : issue.previous + ' → '
        detail = `${before}${issue.value}（上限 ${limit}）`
      }

      lines.push(
        `| ${STATUS_LABELS[issue.status]} | ${RULE_LABELS[issue.rule]} | ${markdownName(issue.file)} | ${detail} |`
      )
    }
    lines.push('')
  }

  if (report.cycles.length) {
    lines.push('## 循环依赖组', '')
    report.cycles.forEach((members, index) => {
      lines.push(`${index + 1}. ${members.map(markdownName).join('、')}`)
    })
    lines.push('')
  }

  if (s.testSupportEdges) {
    lines.push('## 测试支撑引用', '')
    for (const item of report.modules) {
      for (const target of item.testSupport ?? []) {
        lines.push('- ' + markdownName(item.file) + ' → ' + markdownName(target))
      }
    }
    lines.push('')
  }

  if (report.gaps.length) {
    lines.push(
      '## 静态分析覆盖提示',
      '',
      '以下引用未纳入依赖图，需人工核查。未读取 Vite 配置，也未展开运行时路径。',
      '',
      '| 模块 | 非常量动态导入 | glob | 别名 | 未解析本地引用 | 范围外引用 |',
      '| --- | ---: | ---: | ---: | ---: | ---: |'
    )

    for (const gap of report.gaps) {
      lines.push(
        `| ${markdownName(gap.file)} | ${gap.dynamic} | ${gap.glob} | ${gap.alias} | ${gap.unresolved} | ${gap.outside} |`
      )
    }
    lines.push('')
  }

  return lines.join('\n')
}

async function selfTest(parse) {
  const files = new Map([
    ['src/data.js', `
      import './bridge.js'
      export * from './other.js'
      export { value } from './more.js'
      const lazy = () => import(\`./View.jsx\`)
      const unknown = name => import(name)
      const text = "import('./fake.js')"
      // import './fake.js'
    `],
    ['src/bridge.js', "import './data.js'; import './View.jsx'"],
    ['src/other.js', 'export const other = 1'],
    ['src/more.js', 'export const value = 1'],
    ['src/View.jsx', 'export default function View(){return <div>深圳</div>}'],
    ['src/self.js', "import './self.js'"],
    ['src/fake.js', 'export default 0']
  ])

  const limits = { fanOut: 3, lines: 600 }
  const first = await analyze(files, parse, limits)
  const data = first.modules.find(item => item.file === 'src/data.js')

  assert.equal(data.fanOut, 4)
  assert.equal(data.dependencies.includes('src/fake.js'), false)
  assert.equal(first.summary.cycleGroups, 2)
  assert.equal(first.gaps[0].dynamic, 1)
  assert.ok(first.findings.some(item => item.rule === 'data-to-ui'))

  const same = await analyze(files, parse, limits, first)
  assert.equal(same.summary.regressions, 0)

  const changed = new Map(files)
  changed.delete('src/self.js')
  changed.set('src/new.js', "import './new.js'")
  changed.set('src/data.js', files.get('src/data.js') + "\nimport './new.js'")

  const second = await analyze(changed, parse, limits, first)
  assert.equal(second.summary.resolved, 1)
  assert.equal(second.summary.added, 1)
  assert.equal(second.summary.worsened, 1)

  const hostile = 'src/`|\n::warning::${{x}}<b>##vso.js'
  const rendered = markdownName(hostile)
  assert.doesNotMatch(rendered, /\n|\||::|<|\$|##/)
  assert.equal(JSON.parse(safeJSON({ hostile })).hostile, hostile)
  assert.equal(countLines('a\r\nb\r\n'), 2)

  const indirect = await analyze(new Map([
    ['src/data.js', "export * from './middle'"],
    ['src/middle/index.js', "import '../App.jsx'"],
    ['src/App.jsx', 'export default <main />']
  ]), parse)

  assert.deepEqual(
    indirect.findings.find(item => item.rule === 'data-to-ui')?.path,
    ['src/data.js', 'src/middle/index.js', 'src/App.jsx']
  )

  await assert.rejects(
    analyze(new Map([['src/broken.jsx', 'const x = <div>']]), parse),
    ReviewError
  )
}

async function main(argv) {
  const options = parseOptions(argv)

  if (options.help) {
    process.stdout.write(HELP)
    return 0
  }

  const parse = await loadParser()

  if (options.selfTest) {
    await selfTest(parse)
    process.stdout.write(
      options.json ? safeJSON({ selfTest: 'passed' }) + '\n' : '结构审查最小自检通过。\n'
    )
    return 0
  }

  const baseline = readBaseline(options.baseline)
  const { files, testTargets } = readSources(options.root)
  const report = await analyze(files, parse, options.limits, baseline, testTargets)

  process.stdout.write(
    options.json ? safeJSON(report) + '\n' : renderMarkdown(report) + '\n'
  )

  return report.summary.regressions > 0 ? 1 : 0
}

if (process.argv[1] && pathToFileURL(resolve(process.argv[1])).href === import.meta.url) {
  try {
    process.exitCode = await main(process.argv.slice(2))
  } catch (error) {
    const known = error instanceof ReviewError
    const message = known
      ? error.message
      : '结构审查发生异常或自检失败，未生成有效报告。'
    const file = known ? error.file : null

    if (process.argv.slice(2).includes('--json')) {
      process.stdout.write(safeJSON({
        schema: SCHEMA,
        complete: false,
        error: message,
        ...(file ? { file } : {})
      }) + '\n')
    } else {
      process.stderr.write(
        `结构审查未完成。${message}${file ? ' ' + markdownName(file) : ''}\n`
      )
    }

    process.exitCode = 2
  }
}
