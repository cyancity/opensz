import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { compileFunction } from 'node:vm'
import React from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { transformSync } from 'rolldown/utils'
import * as rules from './law.js'

// 与同目录面板单测一样，仅在内存中解析待测组件。
const source = readFileSync(new URL('./License.jsx', import.meta.url), 'utf8')
const { code, errors } = transformSync('License.jsx', source, { jsx: { runtime: 'classic' } })
assert.deepEqual(errors, [])
const body = code.replace(/^import .*$/gm, '').replace(/^export default /m, '')
const load = compileFunction(body + '\nreturn License', ['React', 'useState', ...Object.keys(rules)])
const License = load(React, React.useState, ...Object.values(rules))
const render = law => renderToStaticMarkup(React.createElement(License, { law }))

test('空档显示模拟标志、满分与空记录，旧罚款不虚构扣分', () => {
  const empty = render(undefined)
  assert.match(empty, /游戏模拟/)
  assert.equal(empty.match(/data-filled="true"/g).length, 12)
  assert.match(empty, /暂无撞人或违章记录/)
  const law = rules.restoreLaw({ law: { ordinaryCount: 2, history: [
    { kind: 'red', at: 100, count: 2, fine: 75 },
  ] } }, 100)
  const html = render(law)
  assert.match(html, /罚款 ¥75/)
  assert.match(html, /无记分数据/)
})

test('明细按新到旧显示游戏时间、车速、罚金、停驾和实扣分', () => {
  const state = { money: 200, minute: 485.5, day: 1 }
  for (const kind of ['red', 'speeding', 'pedestrian', 'flee']) {
    const details = kind === 'speeding' ? { speedKmh: 83, limitKmh: 60 } : {}
    state.law = rules.assessOffense(state, kind, details, 100).law
  }
  const html = render(state.law)
  assert.equal(html.match(/data-filled="true"/g).length, 8)
  assert.match(html, /违章明细 4 条 · 撞人相关 2 条/)
  assert.match(html, /只看撞人相关/)
  assert.match(html, /撞人后逃逸.*停驾 5 分钟.*扣 3 分.*撞到行人.*警告.*扣 0 分/)
  assert.match(html, /超速.*罚款 ¥50.*扣 1 分.*游戏第 1 天 08:05.*车速 83 km\/h.*限速 60 km\/h.*闯红灯/)
})

test('步行区罚单和余额不足的明细区分实扣额，不展示虚假的零限速和停驾记录', () => {
  const state = { money: 9, minute: 601, day: 1 }
  const details = {speedKmh: 7, limitKmh: 0}
  const first = rules.assessOffense(state,'sidewalk',details,100)
  state.law = first.law
  state.money -= first.fine
  const html = render(rules.assessOffense(state,'sidewalk',details,8000).law)
  assert.match(html,/违章明细 2 条 · 撞人相关 0 条/)
  assert.match(html,/驶入步行区.*未扣款.*扣 0 分.*驶入步行区.*罚款 ¥9.*扣 1 分/)
  assert.doesNotMatch(html,/限速 0 km|警告|停驾 [0-9]+ 分钟/)
})
