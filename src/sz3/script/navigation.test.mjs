import test from 'node:test'
import assert from 'node:assert/strict'
import { expoArrival } from '../geo/expoMetro.js'
import { PLACES, resolveName } from './data.js'
import { parse } from './parser.js'
import { createRunner } from './interpreter.js'
import { EXAMPLES } from './examples.js'

function firstGoto(source) {
  const runner = createRunner(parse(source))
  const action = runner.next().value
  assert.equal(action.type, 'goto')
  return action.pos
}

test('会展中心站和 D 口使用站前坐标，展馆和北门使用兼职地点', () => {
  assert.notDeepEqual(expoArrival.pos, PLACES.job_expo.pos)
  for (const name of ['会展中心站', '会展中心站D口']) {
    assert.deepEqual(resolveName('place', name).pos, expoArrival.pos)
    assert.deepEqual(firstGoto('去 ' + name), expoArrival.pos)
  }
  for (const name of ['会展中心', '会展北门']) {
    assert.equal(resolveName('place', name).id, 'job_expo')
    assert.deepEqual(firstGoto('去 ' + name), PLACES.job_expo.pos)
  }
  for (const { code } of EXAMPLES) {
    parse(code)
    assert.doesNotMatch(code, /去 会展中心站\s+打工 会展兼职/)
  }
})

test('旧示例在原语句块内去展馆，工作仍按原时长切片', () => {
  const src = '去 会展中心站\n打工 会展兼职 13分钟'
  const runner = createRunner(parse(src))
  assert.deepEqual(runner.next().value.pos, PLACES.job_expo.pos)
  for (const minutes of [10, 3]) {
    const action = runner.next().value
    assert.equal(action.jobId, 'job_expo')
    assert.equal(action.minutes, minutes)
  }
  assert.deepEqual(firstGoto('重复 1 次:\n  ' + src.replace('\n', '\n  ')), PLACES.job_expo.pos)
  const daily = createRunner(parse('每天 07:30:\n  去 会展中心站\n  打工 会展兼职 2小时'))
  assert.equal(daily.next().value.type, 'wait')
  assert.deepEqual(daily.next({ snap: { day: 1, minute: 450 } }).value.pos, PLACES.job_expo.pos)
})

test('站口、工作别名、插入语句及跨块都不能触发旧示例兼容', () => {
  for (const src of [
    '去 会展中心站D口\n打工 会展兼职 1小时',
    '去 会展中心站\n打工 发传单 1小时',
    '去 会展中心站\n打工 程序员 1小时',
    '去 会展中心站\n等待 1分钟\n打工 会展兼职 1小时',
    '去 会展中心站\n设 x = 1\n打工 会展兼职 1小时',
    '去 会展中心站\n每天 07:30:\n  吃 饭团\n打工 会展兼职 1小时',
    '如果 1:\n  去 会展中心站\n打工 会展兼职 1小时',
  ]) assert.deepEqual(firstGoto(src), expoArrival.pos, src)
})
