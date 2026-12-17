import test from 'node:test'
import assert from 'node:assert/strict'
import { registerHooks } from 'node:module'
import { readFileSync } from 'node:fs'
import { transformSync } from 'rolldown/experimental'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { setup } from '../circleFixture.mjs'

// The real conversation, timers and choice buttons, with no browser or link.
const moduleCode = source => ({ format: 'module', shortCircuit: true, source })
const hooks = registerHooks({ load(url, context, next) {
  if (url.endsWith('/life/navigation.js')) return moduleCode('export const markPlace=()=>null')
  if (url.endsWith('.css')) return moduleCode('')
  if (url.endsWith('.jsx')) return moduleCode(transformSync(url,
    readFileSync(new URL(url), 'utf8'), { sourceType: 'module' }).code)
  return next(url, context)
} })
const { default: Choice } = await import('./Choice.jsx').finally(() => hooks.deregister())

async function scenario(t, theirs = 4) {
  const { c, direct, tick } = setup(t)
  const pc = await direct()
  const render = () => renderToStaticMarkup(createElement(Choice, {
    choice: c.read().choice, stops: c.read().stops, actions: c.choice, partner: '木棉',
  }))
  assert.ok(c.choice.start())
  const [, ticket, born] = pc.sent.at(-1).value
  const receive = (op, id = 0) => pc.data('choice', [op, ticket, born, id])
  receive(2)
  assert.ok(c.choice.pick(3))
  receive(3)
  receive(4, theirs)
  receive(5)
  assert.equal(c.read().choice.mode, 'reveal')
  const next = [1, ticket === 1 ? 2 : 1, Date.now(), 0]
  return { c, pc, render, tick, receive, invite: () => pc.data('choice', next) }
}

test('卡面先呈现暂留和收起，重邀不能覆盖地名、投票与本机操作', async t => {
  const { c, pc, render, receive, invite } = await scenario(t)
  const original = c.read().choice
  const before = pc.sent.length
  const result = render()
  assert.match(result, /data-reveal-actions=""/)
  assert.match(result, /data-choice="keep">暂留两站/)
  assert.match(result, /data-choice="stop">收起结果/)
  assert.match(result, /收起不影响朋友查看/)
  assert.ok(result.indexOf('data-choice="stop"') < result.indexOf('data-choice="mark-3"'))
  assert.match(result, /data-choice="again"/)
  invite()
  receive(7)
  const reading = render()
  assert.match(reading, /data-choice="reveal"/)
  assert.match(reading, /皇庭喝茶.*会展散步/)
  assert.match(reading, /新邀请剩余 15 秒/)
  assert.doesNotMatch(reading, /data-choice="(?:accept|again)"/)
  assert.ok(c.choice.keep(original))
  assert.match(render(), /两站已暂留/)
  assert.ok(c.choice.stop(c.read().choice))
  assert.equal(pc.sent.length, before)
  assert.match(render(), /data-choice="accept">一起选/)
  assert.ok(c.choice.accept())
  assert.match(render(), /data-choice="stop">取消本局/)
  assert.ok(c.choice.stop(c.read().choice))
  assert.deepEqual(pc.sent.slice(before).map(p => p.value[0]), [2, 7])
  assert.match(render(), /暂留的两站/)
  assert.deepEqual(c.read().stops, [3, 4])
})

test('选到同一点也各自收起，不会生成两站或通知另一方取消', async t => {
  const { c, pc, render } = await scenario(t, 3)
  assert.match(render(), /标记碰面点/)
  assert.doesNotMatch(render(), /data-choice="keep"/)
  assert.match(render(), /收起结果/)
  const count = pc.sent.length
  assert.ok(c.choice.stop(c.read().choice))
  assert.equal(pc.sent.length, count)
  assert.equal(c.read().choice, null)
  assert.equal(c.read().stops, null)
})

test('天台吹风保留电梯口标记，屋顶提示对应当前站位，不重复加入口',async t=>{
  const { c,render }=await scenario(t,1)
  assert.match(render(),/公共观景天台碰面/)
  assert.ok(c.choice.keep(c.read().choice))
  c.choice.stop()
  function show(status){
    return renderToStaticMarkup(createElement(Choice,{
      roof:true,stops:c.read().stops,actions:c.choice,
      outing:{count:0,items:[{}, {status}]},
    }))
  }
  const overlap=show('overlap')
  assert.match(overlap,/站在一起了.*错开一步/)
  assert.match(overlap,/标记印力中心 · 一楼电梯口/)
  assert.equal(overlap.match(/data-stop=/g).length,2)
  assert.match(show('split'),/一个在电梯口，一个在天台/)
  assert.match(show('roofApart'),/4\.5 米内/)
  assert.match(show('both'),/在身边停一会儿/)
})

for (const reason of ['away', 'hide', 'end']) {
  test('切断阅读时同时作废等待中的邀请、旧按钮和两站清单 ' + reason, async t => {
    const { c, pc, invite, tick } = await scenario(t)
    invite()
    const reading = c.read().choice
    assert.ok(reading.nextUntil)
    assert.ok(c.choice.keep(reading))
    const stops = c.read().stops
    if (reason === 'away') { c.away(); c.foreground() }
    if (reason === 'hide') { c.setHidden(2, true); c.setHidden(2, false) }
    if (reason === 'end') pc.close()
    tick(2600)
    invite()
    assert.equal(c.read().choice, null)
    assert.equal(c.read().stops, null)
    assert.equal(c.read().outing, null)
    assert.equal(c.choice.isCurrent(stops), false)
    assert.equal(c.choice.keep(reading), false)
    assert.equal(c.choice.stop(reading), false)
    assert.equal(c.choice.accept(), false)
  })
}
