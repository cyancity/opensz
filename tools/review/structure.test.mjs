import test from 'node:test'
import assert from 'node:assert/strict'
import { analyze, loadParser, renderMarkdown } from './structure.mjs'

const parse = await loadParser()
const server = 'server/community.mjs'
const tool = 'tools/cityTiles/terrain.js'
const targets = new Set([server, tool, 'other/file.js'])
const review = (entries, limits) => analyze(new Map(Object.entries(entries)), parse, limits, null, targets)
const suite = "import test from 'node:test';\n"

test('independent Node tests report exact server and tool imports outside the src graph', async () => {
  const report = await review({
    'src/feedback/reports.test.mjs': suite +
      "import {reportData} from '../../server/community.mjs'; await import('./reports.js')",
    'src/feedback/reports.js': '',
    'src/maps/streetGrid.test.mjs': suite +
      "import * as source from '../../tools/cityTiles/terrain.js'; import './streetGrid.js'",
    'src/maps/streetGrid.js': ''
  })
  assert.deepEqual(report.gaps, [])
  assert.equal(report.summary.testSupportEdges, 2)
  assert.equal(report.summary.modules, 4)
  assert.equal(report.summary.edges, 2)
  assert.deepEqual(report.modules.filter(row => row.testSupport).map(row => row.testSupport), [[server], [tool]])
  const markdown = renderMarkdown(report)
  assert.match(markdown, /测试支撑引用/)
  assert.ok(markdown.includes(server) && markdown.includes(tool))
})

test('production imports, imported tests and misleading names keep their coverage warnings', async () => {
  const path = "import '../../server/community.mjs'"
  const report = await review({
    'src/a/app.js': suite + path + "; import('./bridge.js')",
    'src/a/bridge.js': "import './referenced.test.mjs'",
    'src/a/referenced.test.mjs': suite + path,
    'src/a/fake.test.mjs': path,
    'src/a/reexport.test.mjs': "export * from 'node:test'; " + path,
    'src/a/test-data.js': suite + path
  })
  assert.equal(report.summary.testSupportEdges, 0)
  assert.equal(report.summary.coverageWarnings, 5)
  for (const item of report.gaps) assert.equal(item.outside, 1)
})

test('unverified files, unrelated directories, absolute and noncanonical paths stay visible', async () => {
  const report = await review({
    'src/a/unit.test.mjs': suite + [
      '../../server/missing.mjs', '../../other/file.js', '/server/community.mjs',
      '../../server/../server/community.mjs', '../../server/community.mjs?version=1',
      '../../../server/community.mjs', '../../tools/cityTiles/terrain.js'
    ].map(path => 'import ' + JSON.stringify(path)).join(';\n')
  })
  assert.equal(report.gaps[0].outside, 6)
  assert.deepEqual(report.modules[0].testSupport, [tool])
})

test('test imports with runtime names, aliases, glob or unresolved targets are not suppressed', async () => {
  const report = await review({
    'src/a/ui.test.mjs': suite + `
      import '../../server/community.mjs'
      const render = name => import('./' + name + '.jsx')
      const all = import.meta.glob('./*.jsx')
      import '@/alias.js'
      import './unknown.js'
    `
  })
  assert.deepEqual(report.gaps, [
    {file:'src/a/ui.test.mjs',dynamic:1,glob:1,alias:1,unresolved:1,outside:0}
  ])
  assert.deepEqual(report.modules[0].testSupport, [server])
})

test('explicit lazy JSX imports count as edges and keep existing module-size and fan-out checks', async () => {
  const report = await review({
    'src/a/ui.test.mjs': suite + `
      import '../../server/community.mjs'
      const load = {A: () => import('./A.jsx'), B: () => import('./B.jsx')}
    `,
    'src/a/A.jsx': 'export default <div/>',
    'src/a/B.jsx': 'export default <span/>'
  }, {lines: 2, fanOut: 1})
  assert.equal(report.summary.coverageWarnings, 0)
  assert.deepEqual(report.modules.find(row => row.file.endsWith('test.mjs')).dependencies,
    ['src/a/A.jsx', 'src/a/B.jsx'])
  assert.deepEqual(report.findings.map(item => item.rule), ['fan-out', 'large-module'])
})

test('cycles and data-to-UI edges remain actionable through a test-named dependency', async () => {
  const report = await review({
    'src/maps/grid.js': "import './bridge.spec.mjs'",
    'src/maps/bridge.spec.mjs': suite + `
      import '../../tools/cityTiles/terrain.js'
      import './grid.js'
      import './View.jsx'
    `,
    'src/maps/View.jsx': 'export default <main/>'
  })
  assert.equal(report.summary.cycleGroups, 1)
  assert.equal(report.gaps[0].outside, 1)
  assert.deepEqual(report.findings.find(item => item.rule === 'data-to-ui')?.path,
    ['src/maps/grid.js', 'src/maps/bridge.spec.mjs', 'src/maps/View.jsx'])
})
