import assert from 'node:assert/strict'
import test from 'node:test'
import { runInNewContext } from 'node:vm'
import { watchArrival } from './arrival.mjs'
import { checkSpawn, checkArrivalCue, checkArrivalText, checkTrial } from './mobile-contract.mjs'

const id = 'gpt-992-gt3'
const cue = { icon: true, hit: true, iterations: 3, durationMs: 1000 }
const text = { tip: '跑车已到你身后 12m，点「上车」开走', marker: '上车 12m', edge: true }
const driving = { id, driving: true, condition: 100 }
const trial = { id, arrivalMs: 1000, ...cue, boarded: driving, exitDistanceM: 1.75,
  exited: { ...driving, driving: false, penetration: false }, reboarded: driving }

test('spawn requires a finite distance in metres including the 2m boundary', () => {
  checkSpawn(2)
  checkSpawn(4.1)
  for (const v of [undefined, null, '2', NaN, Infinity, -1, 0, 1.99999]) {
    assert.throws(() => checkSpawn(v))
  }
})

test('trial needs an unobstructed boarding key, minimap and three one-second pulses', () => {
  checkArrivalCue(cue)
  for (const field of Object.keys(cue)) assert.throws(() => checkArrivalCue({ ...cue, [field]: undefined }))
  for (const change of [{ icon: 1 }, { hit: false }, { iterations: '3' }, { iterations: 1 },
    { iterations: Infinity }, { durationMs: 999 }, { durationMs: '1000' }]) {
    assert.throws(() => checkArrivalCue({ ...cue, ...change }))
  }
})

test('touch copy and edge distance must agree with the car marker', () => {
  checkArrivalText(text)
  checkArrivalText({ ...text, marker: '上车', edge: false })
  for (const change of [{ tip: '已到 12m，按 F 上车' }, { tip: '已到，点上车' },
    { marker: '找车 12m' }, { marker: '上车' }, { marker: '上车 2m' }]) {
    assert.throws(() => checkArrivalText({ ...text, ...change }))
  }
})

test('trial uses unrounded arrival time and requires exit before driving the same healthy car again', () => {
  checkTrial(trial)
  for (const arrivalMs of [undefined, -1, 1000.01, NaN, Infinity, '100']) {
    assert.throws(() => checkTrial({ ...trial, arrivalMs }))
  }
  for (const exitDistanceM of [undefined, 0, 20, NaN, Infinity]) {
    assert.throws(() => checkTrial({ ...trial, exitDistanceM }))
  }
  for (const stage of ['boarded', 'exited', 'reboarded']) {
    const sample = trial[stage]
    for (const change of [{ id: 'city-hatch' }, { condition: 99 }, { driving: !sample.driving }]) {
      assert.throws(() => checkTrial({ ...trial, [stage]: { ...sample, ...change } }))
    }
  }
  assert.throws(() => checkTrial({ ...trial, exited: { ...trial.exited, penetration: true } }))
  assert.throws(() => checkTrial({ ...trial, id: 'city-hatch' }), /unexpected trial car/)
})

// Run the serialized observer without a browser or access to module imports.
function observe(playState, animationName, arrow = true) {
  let now = 0, frame, arrive
  const window = {
    addEventListener(name, fn) { assert.equal(name, 'sz-car-arrived'); arrive = fn },
    __cityQA: { p0: { read: () => ({ trialIcon: now >= 1100 }) } },
  }
  const box = {
    checkVisibility: () => true,
    getBoundingClientRect: () => ({ left: 10, top: 20, width: 50, height: 50, right: 60, bottom: 70 }),
  }
  const key = {
    ...box, contains: el => el === key,
    getAnimations: () => now > 900 ? [] : [{ playState, animationName,
      effect: { target: key, getTiming: () => ({ iterations: 3, duration: 1000 }),
        getKeyframes: () => [{ boxShadow: '0 0 1px red' }] } }],
  }
  const document = {
    querySelector(selector) {
      if (selector.includes('button')) return key
      if (selector.includes('canvas')) return box
      if (selector.includes('tip')) return { ...box, innerText: text.tip }
      if (now >= 900) return { ...box, innerText: text.marker, hasAttribute: () => true,
        querySelector: () => arrow ? box : null }
    },
    elementFromPoint: (x, y) => x === 35 && y === 45 ? key : null,
  }
  runInNewContext('(' + watchArrival.toString() + ')()', {
    window, document, visualViewport: { width: 375, height: 812 },
    performance: { now: () => now }, requestAnimationFrame(fn) { frame = fn },
  })
  arrive({ detail: { vehicle: { id } } })
  for (now of [100, 900, 1100, 2100]) {
    frame()
    if (window.__mobileArrival) return window.__mobileArrival
  }
  assert.fail('observer did not finish')
}

test('later map draw preserves first simultaneous text and marker frame and earlier running pulse', () => {
  for (const name of ['sz-enter-pulse', undefined]) {
    const sample = observe('running', name)
    assert.equal(sample.arrivalMs, 900)
    assert.equal(sample.id, id)
    checkArrivalText(sample)
    checkArrivalCue(sample)
  }
  assert.throws(() => checkArrivalCue(observe('paused', 'sz-enter-pulse')), /count/)
  assert.throws(() => checkArrivalCue(observe('running', 'unrelated')), /count/)
  assert.equal(observe('running', 'sz-enter-pulse', false).arrivalMs, undefined)
})
