import assert from 'node:assert/strict'
import test from 'node:test'
import { mobileTarget } from './mobile-contract.mjs'
import { soundSettings } from './sound-settings.mjs'

function phone({ before = 100, width = 100, blocked = false, stale = false } = {}) {
  const events = []
  let point
  const el = {
    valueAsNumber: before,
    getBoundingClientRect: () => ({ left: 20, top: 80, width, height: 44 }),
    ownerDocument: {
      elementFromPoint(x, y) {
        point = { x: x - 20, y: y - 80 }
        return blocked ? null : el
      },
    },
    getAttribute(name) {
      assert.equal(name, 'aria-valuetext')
      return (stale ? before : this.valueAsNumber) + '%'
    },
  }
  const range = {
    scrollIntoViewIfNeeded() { events.push('scroll') },
    evaluate(fn) { return fn(el) },
    tap({ position }) {
      assert.deepEqual(position, point)
      assert.equal(position.y, 22)
      events.push('tap')
      el.valueAsNumber = Math.round(position.x / width * 100)
    },
    press(key) {
      const next = { End: 100, Home: 0, ArrowLeft: el.valueAsNumber - 1, ArrowRight: el.valueAsNumber + 1 }
      assert.ok(Object.hasOwn(next, key))
      el.valueAsNumber = next[key]
    },
  }
  const page = {
    url: () => mobileTarget(),
    locator: selector => selector.includes('人声音量') ? range : page,
    getByRole: (role, { name }) => ({ tap() { events.push(name) } }),
    waitForFunction() {
      if (el.getAttribute('aria-valuetext') !== el.valueAsNumber + '%') throw new Error('stale percentage')
    },
    waitFor({ state }) { events.push(state) },
  }
  return { page, el, events }
}

test('tap the measured point from either side and restore the original percentage', async () => {
  for (const before of [100, 0, 35, 65]) {
    const { page, el, events } = phone({ before })
    assert.deepEqual(await soundSettings(page), {
      width: 100, hit: true, before, after: before >= 50 ? 35 : 65, restored: before,
    })
    assert.equal(el.valueAsNumber, before)
    assert.deepEqual(events, ['游戏菜单', '设置', '声音', 'scroll', 'tap', '关闭', 'hidden'])
  }
})

test('never touch a non-QA page or a collapsed or covered slider', async () => {
  const { page, events } = phone()
  page.url = () => mobileTarget().replace('profile=qa-mobile', 'profile=main')
  await assert.rejects(soundSettings(page), /profile/)
  assert.deepEqual(events, [])
  for (const options of [{ width: 0 }, { width: 59.99 }, { blocked: true }]) {
    const fixture = phone(options)
    await assert.rejects(soundSettings(fixture.page), /width|obstructed/)
    assert.ok(!fixture.events.includes('tap'))
    assert.equal(fixture.events.at(-1), 'hidden')
  }
})

test('a stale percentage fails after tapping but still restores and closes', async () => {
  const { page, el, events } = phone({ before: 88, stale: true })
  await assert.rejects(soundSettings(page), /stale percentage/)
  assert.equal(el.valueAsNumber, 88)
  assert.deepEqual(events.slice(-3), ['tap', '关闭', 'hidden'])
})
