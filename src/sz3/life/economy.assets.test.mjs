import assert from 'node:assert/strict'
import test from 'node:test'
import { encodeMod, hasHome, hasModule, layoutIssue, parseLayout, parseMod, transact } from './economy.js'
import { STYLES } from '../../cars/plot/plotData.js'
import { NOW, START_MONEY, base, merge } from './economy.fixtures.mjs'

// =====================================================================
// 经营登记与天台休息
// =====================================================================

test('经营登记需要等级与三项约定，且不能重复登记', () => {
  assert.equal(transact(base(), { type: 'register', original: true, authorized: true, invoiced: true }, NOW, [0, 0]).message, '请完成全部经营约定')
  assert.equal(transact(base({ xp: 40 }), { type: 'register', original: true, authorized: true }, NOW, [0, 0]).message, '请完成全部经营约定')
  assert.equal(transact(base({ xp: 40 }), { type: 'register', authorized: true, invoiced: true }, NOW, [0, 0]).message, '请完成全部经营约定')
  assert.equal(transact(base({ xp: 40 }), { type: 'register', original: true, invoiced: true }, NOW, [0, 0]).message, '请完成全部经营约定')
  const good = transact(base({ xp: 40 }), { type: 'register', original: true, authorized: true, invoiced: true }, NOW, [0, 0])
  assert.equal(good.ok, true, good.message)
  assert.equal(good.patch.licensed, true)
  const twice = transact(base({ xp: 40, licensed: true }), { type: 'register', original: true, authorized: true, invoiced: true }, NOW, [0, 0])
  assert.equal(twice.ok, false)
  assert.equal(twice.message, '请完成全部经营约定')
})

test('天台休息需要住宅，并按住宅类型恢复心情', () => {
  assert.equal(transact(base(), { type: 'rest' }, NOW, [0, 0]).message, '暂时无法在天台休息')
  assert.equal(transact(base({ job: { locId: 'x' } }), { type: 'rest' }, NOW, [0, 0]).message, '暂时无法在天台休息')
  assert.equal(transact(base({ delivery: { name: 'x' } }), { type: 'rest' }, NOW, [0, 0]).message, '暂时无法在天台休息')
  assert.equal(transact(base({ task: { id: 'welcome', index: 0, until: NOW + 1000 } }), { type: 'rest' }, NOW, [0, 0]).message, '暂时无法在天台休息')

  const home = base({ owned: { home: 1 }, layout: { A: { type: 'home', rotation: 0, style: 'cedar' } } })
  const rest = transact(home, { type: 'rest' }, NOW, [0, 0])
  assert.equal(rest.ok, true, rest.message)
  assert.equal(rest.patch.minute, 480)
  assert.equal(rest.patch.day, 2)
  assert.equal(rest.patch.stamina, 100)
  assert.equal(rest.patch.hp, 100)
  assert.equal(rest.patch.satiety, 75)
  assert.equal(rest.patch.mood, 85)

  const villa = base({ owned: { villa: 1 }, layout: { A: { type: 'villa', rotation: 0, style: 'cedar' } } })
  const rest2 = transact(villa, { type: 'rest' }, NOW, [0, 0])
  assert.equal(rest2.ok, true, rest2.message)
  assert.equal(rest2.patch.mood, 100)
  assert.equal(hasHome(villa), true)
  assert.equal(hasHome(base()), false)
  assert.equal(hasModule(villa, 'villa'), true)
  assert.equal(hasModule(villa, 'home'), false)
})

// =====================================================================
// 购买、停车与价格
// =====================================================================

test('购买资产按价格表扣款并登记归属', () => {
  const s = base({ xp: 4000 })
  const buy = transact(s, { type: 'purchase', id: 'city-hatch' }, NOW, [0, 0])
  assert.equal(buy.ok, true, buy.message)
  assert.equal(buy.patch.money, START_MONEY - 36800)
  assert.equal(buy.patch.spent, 36800)
  assert.deepEqual(buy.patch.owned, { 'city-hatch': 1 })
  assert.equal(buy.patch.carId, 'city-hatch')
  assert.deepEqual(buy.patch.ledger[0], { label: '城市两厢', amount: -36800, day: 1 })
  assert.equal(buy.message, '已购入城市两厢')
  assert.equal('layout' in buy.patch, false)

  // 已经拥有不能重复购买
  const owned = merge(s, buy.patch)
  const again = transact(owned, { type: 'purchase', id: 'city-hatch' }, NOW, [0, 0])
  assert.equal(again.ok, false)
  assert.equal(again.message, '已经拥有该资产')

  // 建筑包购买后可以落到指定地块
  const kit = transact(s, { type: 'purchase', id: 'garden', slot: 'A' }, NOW, [0, 0])
  assert.equal(kit.ok, true, kit.message)
  assert.equal(kit.patch.money, START_MONEY - 160)
  assert.deepEqual(kit.patch.owned, { garden: 1 })
  assert.deepEqual(kit.patch.layout.A, { type: 'garden', rotation: 0, style: STYLES[0].id })
})

test('购买受等级、余额与地块合法性限制', () => {
  assert.equal(transact(base(), { type: 'purchase', id: 'nope' }, NOW, [0, 0]).message, '未达到购买等级')
  assert.equal(transact(base(), { type: 'purchase', id: 'villa' }, NOW, [0, 0]).message, '未达到购买等级')
  assert.equal(transact(base({ xp: 40 }), { type: 'purchase', id: 'studio' }, NOW, [0, 0]).message, '未达到购买等级')
  assert.equal(transact(base({ xp: 4000, money: 100 }), { type: 'purchase', id: 'city-hatch' }, NOW, [0, 0]).message, '余额不足')
  assert.equal(transact(base({ xp: 4000 }), { type: 'purchase', id: 'garden', slot: 'Z' }, NOW, [0, 0]).message, '无效地块')
  // 失败的购买不产生任何补丁
  const bad = transact(base({ xp: 4000 }), { type: 'purchase', id: 'garden', slot: 'Z' }, NOW, [0, 0])
  assert.equal(bad.ok, false)
  assert.equal(bad.patch, undefined)
})

test('常用车必须是自己拥有的车辆', () => {
  const s = base({ xp: 4000, owned: { 'city-hatch': 1, studio: 1 } })
  const park = transact(s, { type: 'park', id: 'city-hatch' }, NOW, [0, 0])
  assert.equal(park.ok, true, park.message)
  assert.equal(park.patch.carId, 'city-hatch')
  assert.equal(transact(s, { type: 'park', id: 'studio' }, NOW, [0, 0]).message, '尚未拥有这辆车')
  assert.equal(transact(s, { type: 'park', id: 'gpt-evija' }, NOW, [0, 0]).message, '尚未拥有这辆车')
})

// =====================================================================
// 天台布局与 MOD
// =====================================================================

test('布局解析只接受四格内的已知模块、朝向与风格', () => {
  assert.deepEqual(parseLayout({}), {})
  assert.deepEqual(parseLayout({ A: null }), {})
  assert.deepEqual(parseLayout({ A: undefined }), {})
  assert.deepEqual(
    parseLayout({ A: { type: 'studio', rotation: 0, style: 'cedar' } }),
    { A: { type: 'studio', rotation: 0, style: 'cedar' } },
  )
  assert.deepEqual(
    parseLayout({ B: { type: 'garden', rotation: 2, style: 'jade' } }),
    { B: { type: 'garden', rotation: 2, style: 'jade' } },
  )
  assert.throws(() => parseLayout(null), /需要四格天台布局/)
  assert.throws(() => parseLayout([]), /需要四格天台布局/)
  assert.throws(() => parseLayout('A'), /需要四格天台布局/)
  assert.throws(() => parseLayout({ E: { type: 'garden', rotation: 0, style: 'cedar' } }), /布局含未知地块/)
  assert.throws(() => parseLayout({ A: { type: '__proto__', rotation: 0, style: 'cedar' } }), /A 区的模块、朝向或风格无效/)
  assert.throws(() => parseLayout({ A: { type: 'gpt-r6', rotation: 0, style: 'cedar' } }), /A 区的模块、朝向或风格无效/)
  assert.throws(() => parseLayout({ A: { type: 'studio', rotation: -9, style: 'cedar' } }), /A 区的模块、朝向或风格无效/)
  assert.throws(() => parseLayout({ A: { type: 'studio', rotation: 5, style: 'cedar' } }), /A 区的模块、朝向或风格无效/)
  assert.throws(() => parseLayout({ A: { type: 'studio', rotation: 0, style: 'zzz' } }), /A 区的模块、朝向或风格无效/)
  assert.throws(() => parseLayout({ A: { type: 'studio', rotation: 0, style: 'cedar', src: 'x' } }), /A 区的模块、朝向或风格无效/)
  assert.throws(() => parseLayout({ A: 'garden' }), /A 区的模块、朝向或风格无效/)
})

test('MOD 文件需要 v1 头，导出的文件可以原样读回', () => {
  const layout = { A: { type: 'garden', rotation: 1, style: 'sand' }, C: { type: 'home', rotation: 0, style: 'jade' } }
  const text = encodeMod(layout)
  const mod = JSON.parse(text)
  assert.equal(mod.format, 'sz3-roof')
  assert.equal(mod.version, 1)
  assert.deepEqual(parseMod(text), layout)

  assert.throws(() => parseMod('x'.repeat(9000)), /布局文件过大/)
  assert.throws(() => parseMod('not json'), SyntaxError)
  assert.throws(() => parseMod(JSON.stringify({ format: 'sz3-roof', version: 2, layout: {} })), /请选择天台 MOD v1 文件/)
  assert.throws(() => parseMod(JSON.stringify({ format: 'other', version: 1, layout: {} })), /请选择天台 MOD v1 文件/)
  assert.throws(() => parseMod(JSON.stringify({ format: 'sz3-roof', version: 1 })), /需要四格天台布局/)
  assert.throws(() => parseMod(JSON.stringify({ format: 'sz3-roof', version: 1, layout: { E: { type: 'garden', rotation: 0, style: 'cedar' } } })), /布局含未知地块/)
})

test('布局校验要求等级、归属与唯一性', () => {
  assert.equal(layoutIssue(base(), { A: { type: 'garden', rotation: 0, style: 'cedar' } }), '达到 Lv.2 解锁天台')
  assert.equal(layoutIssue(base({ xp: 40 }), { A: { type: 'garden', rotation: 0, style: 'cedar' } }), '请先解锁并拥有水景庭院')
  assert.equal(layoutIssue(base({ xp: 40, owned: { studio: 1 } }), { A: { type: 'studio', rotation: 0, style: 'cedar' } }), '请先解锁并拥有摄影工作室')
  assert.equal(layoutIssue(base({ xp: 4000 }), { A: { type: 'zzz', rotation: 0, style: 'cedar' } }), '未知的建筑')
  assert.equal(layoutIssue(base({ xp: 4000 }), { A: { type: 'gpt-r6', rotation: 0, style: 'cedar' } }), '未知的建筑')

  const owned = base({ xp: 4000, owned: { garden: 1, home: 1, villa: 1 } })
  assert.equal(layoutIssue(owned, { A: { type: 'garden', rotation: 0, style: 'cedar' } }), '')
  assert.equal(layoutIssue(owned, { A: { type: 'home', rotation: 0, style: 'cedar' }, B: { type: 'villa', rotation: 0, style: 'cedar' } }), '每座天台限一栋住宅')
  assert.equal(layoutIssue(owned, { A: { type: 'garden', rotation: 0, style: 'cedar' }, B: { type: 'garden', rotation: 0, style: 'cedar' } }), '每个模块只能放一次')
  assert.equal(layoutIssue(owned, { A: { type: 'villa', rotation: 0, style: 'cedar' } }), '')
})

test('保存布局会拒绝越权模块', () => {
  const s = base({ xp: 4000, owned: { garden: 1 } })
  const good = transact(s, { type: 'build', layout: { A: { type: 'garden', rotation: 0, style: 'cedar' } } }, NOW, [0, 0])
  assert.equal(good.ok, true, good.message)
  assert.deepEqual(good.patch.layout.A, { type: 'garden', rotation: 0, style: 'cedar' })

  const noOwn = transact(s, { type: 'build', layout: { A: { type: 'villa', rotation: 0, style: 'cedar' } } }, NOW, [0, 0])
  assert.equal(noOwn.ok, false)
  assert.equal(noOwn.message, '请先解锁并拥有露台叠墅')

  const broken = transact(s, { type: 'build', layout: { A: { type: 'garden' } } }, NOW, [0, 0])
  assert.equal(broken.ok, false)
  assert.equal(broken.message, 'A 区的模块、朝向或风格无效')

  const unknown = transact(s, { type: 'build', layout: { E: { type: 'garden', rotation: 0, style: 'cedar' } } }, NOW, [0, 0])
  assert.equal(unknown.ok, false)
  assert.equal(unknown.message, '布局含未知地块')

  // 同一模块不能重复摆放
  const dup = transact(s, { type: 'build', layout: { A: { type: 'garden', rotation: 0, style: 'cedar' }, B: { type: 'garden', rotation: 0, style: 'cedar' } } }, NOW, [0, 0])
  assert.equal(dup.ok, false)
  assert.equal(dup.message, '每个模块只能放一次')
})

test('MOD 文件不能带来未拥有的资产', () => {
  const s = base({ xp: 4000, owned: { garden: 1 } })
  // 导出的 MOD 只描述布局，不描述所有权
  const text = encodeMod({ A: { type: 'garden', rotation: 0, style: 'cedar' }, B: { type: 'villa', rotation: 0, style: 'cedar' } })
  const layout = parseMod(text)
  assert.deepEqual(Object.keys(layout).sort(), ['A', 'B'])
  // 但保存时仍按当前存档校验归属与等级
  const res = transact(s, { type: 'build', layout }, NOW, [0, 0])
  assert.equal(res.ok, false)
  assert.equal(res.message, '请先解锁并拥有露台叠墅')

  // 只放已拥有的模块可以保存
  const okLayout = parseMod(encodeMod({ A: { type: 'garden', rotation: 0, style: 'cedar' } }))
  const good = transact(s, { type: 'build', layout: okLayout }, NOW, [0, 0])
  assert.equal(good.ok, true, good.message)
  assert.deepEqual(good.patch.layout, { A: { type: 'garden', rotation: 0, style: 'cedar' } })
})
