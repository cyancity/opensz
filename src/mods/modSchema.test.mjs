// node --test src/mods/modSchema.test.mjs
import { readFileSync } from 'node:fs'
import { validateMod } from './modSchema.js'

const source = readFileSync(new URL('./demo-mod.json', import.meta.url), 'utf8')
const demo = () => JSON.parse(source)
let checks = 0
function check(ok, label) {
  if (!ok) throw new Error(label)
  checks++
}

function reject(label, value) {
  try {
    validateMod(value)
  } catch (error) {
    check(error instanceof TypeError && error.message.startsWith('mod'), label)
    return
  }
  throw new Error('未拒绝：' + label)
}

function invalid(label, change) {
  const value = demo()
  change(value)
  reject(label, value)
}

const input = demo()
const output = validateMod(input)
check(Object.getPrototypeOf(output) === Object.prototype, '普通对象')
check(Object.keys(output).join() === 'api,id,title,permissions,vehicles,objects,missions', '字段固定')
check(output.vehicles[0].paint === '#57b3a4' && output.objects[2].z === -32, '示例数据')
check(JSON.stringify(validateMod(output)) === JSON.stringify(output), '重复校验稳定')
input.permissions.pop()
input.vehicles[0].title = '修改'
input.objects[0].x = 99
input.missions[0].steps[0].text = '修改'
check(output.permissions.length === 3 && output.vehicles[0].title === '青瓷小跑' &&
  output.objects[0].x === -4 && output.missions[0].steps[0].text === '驶到树旁的长椅前。', '深拷贝')

const base = { api: 1, id: 'sz', title: '鹏城', permissions: [] }
const empty = validateMod(Object.freeze(base))
check(!empty.vehicles.length && !empty.objects.length && !empty.missions.length, '缺省数组')
for (const [section, permission] of [['vehicles', 'vehicles'], ['objects', 'scene'], ['missions', 'missions']]) {
  const single = { ...base, permissions: [permission], [section]: demo()[section] }
  check(validateMod(single)[section].length > 0, section)
  reject('缺权限', { ...single, permissions: [] })
  reject('多权限', { ...base, permissions: [permission] })
  reject('重复权限', { ...single, permissions: [permission, permission] })
}
for (const p of ['network', 'objects', 'script', 'constructor', null]) reject('非法权限', { ...base, permissions: [p] })
for (const v of [null, [], source, 1, {}, Object.create(base)]) reject('非预期根对象', v)
for (const patch of [{ api: '1' }, { api: 2 }, { permissions: undefined }, { vehicles: null },
  { objects: undefined }, { missions: {} }, { url: '' }, { author: '某人' }, { script: '' }])
  reject('字段或类型不符', { ...base, ...patch })

for (const model of ['coupe', 'sedan', 'suv', 'custom-1', 'custom-2', 'custom-3', 'custom-4']) {
  const m = demo()
  m.vehicles[0].model = model
  check(validateMod(m).vehicles[0].model === model, model)
}
for (const model of ['custom-0', 'custom-5', 'custom-01', '../car.glb', 'https://example.invalid', ['suv']])
  invalid('非法车型', m => { m.vehicles[0].model = model })
for (const paint of ['red', '#fff', '#AABBCC00', 'url(a)', 123456])
  invalid('非法车漆', m => { m.vehicles[0].paint = paint })
invalid('车辆 ID 重复', m => m.vehicles.push({ ...m.vehicles[0] }))
invalid('车辆附加字段', m => { m.vehicles[0].src = 'car.glb' })
invalid('物体缺字段', m => { delete m.objects[0].yaw })
invalid('任务附加字段', m => { m.missions[0].reward = 1 })
invalid('步骤附加字段', m => { m.missions[0].steps[0].run = () => {} })
invalid('空任务', m => { m.missions[0].steps = [] })
invalid('步骤坐标', m => { m.missions[0].steps[0].z = Infinity })
for (const patch of [{ kind: 'mesh' }, { color: '#zzzzzz' }, { yaw: 7 }, { x: '1' },
  { y: NaN }, { z: -501 }, { w: 0 }, { h: 101 }, { d: -1 }, { x: 1n }])
  invalid('物体字段越界', m => Object.assign(m.objects[0], patch))

for (const id of ['__proto__', 'prototype', 'constructor', 'toString', 'a.b', 'a'.repeat(33), 'x0000000'])
  reject('非法标识符', { ...base, id })
for (const title of ['', ' ', 'https://example.invalid', 'a@example.invalid', 'example.com',
  'javascript:alert(1)', '<img onerror=x>', 'fetch(x)', '微 信 abc', '000-0000-0000', '姓名 张某',
  'abc\u202e', 'a\nb', '０００００００００００', '一二三四五六七八九', 'www', 'onload', '微信号ABC', '测试。com', '1二3四5六7八9零1']) {
  reject('非法标题', { ...base, title })
  invalid('非法步骤文案', m => { m.missions[0].steps[0].text = title })
}

reject('超长标题', { ...base, title: '城'.repeat(49) })
invalid('超长步骤', m => { m.missions[0].steps[0].text = '路'.repeat(121) })
invalid('超长车辆标题', m => { m.vehicles[0].title = '车'.repeat(49) })
invalid('任务标题含网址', m => { m.missions[0].title = 'example.invalid' })
invalid('非法车辆标识符', m => { m.vehicles[0].id = 'constructor' })

const polluted = JSON.parse('{"__proto__":{"polluted":true}}')
reject('顶层原型键', { ...base, ...polluted })
invalid('嵌套原型键', m => { m.objects[0] = { ...m.objects[0], ...polluted } })
invalid('自定义原型', m => Object.setPrototypeOf(m.vehicles[0], { extra: 1 }))
invalid('隐藏字段', m => Object.defineProperty(m, 'secret', { value: 1 }))
invalid('符号属性', m => { m.objects[Symbol()] = true })
invalid('稀疏数组', m => { delete m.objects[1] })
invalid('循环引用', m => { m.missions[0].steps[0] = m })
let invoked = false
const getter = { enumerable: true, get() { invoked = true; return '危险' } }
invalid('对象 getter', m => Object.defineProperty(m, 'title', getter))
invalid('数组 getter', m => Object.defineProperty(m.objects, '0', getter))
invalid('隐式转换', m => { m.id = { toString() { invoked = true; return 'car' } } })
check(!invoked && !Object.hasOwn(Object.prototype, 'polluted'), '无副作用')

const limit = demo()
limit.title = '城'.repeat(48)
limit.objects[0].kind = 'box'
limit.objects[0].yaw = -2 * Math.PI
limit.objects = Array(128).fill(limit.objects[0])
limit.vehicles = Array.from({ length: 8 }, (_, i) => ({ ...limit.vehicles[0], id: 'car-' + i }))
limit.missions[0].steps = Array(16).fill({ x: 500, z: -500, text: '路'.repeat(120) })
limit.missions = Array(8).fill(limit.missions[0])
check(validateMod(limit).missions[7].steps.length === 16, '容量上限')
for (const key of ['objects', 'vehicles', 'missions'])
  reject('超过容量 ' + key, { ...limit, [key]: [...limit[key], demo()[key][0]] })
limit.missions[0].steps.push(demo().missions[0].steps[0])
reject('步骤过多', limit)
reject('超大稀疏数组', { ...base, objects: new Array(2 ** 30) })
console.log('modSchema 通过 ' + checks + ' 项检查')
