// v1 仅接收解析后的 JSON 数据。导入端应在 JSON.parse 前限流（建议 128 KiB），
// 不接收第三方 JS 实例或 Proxy。所有文案仅作纯文本展示，不交给脚本解释器。
const MODELS = ['coupe', 'sedan', 'suv', 'custom-1', 'custom-2', 'custom-3', 'custom-4']
const KINDS = ['box', 'tree', 'bench', 'tower']
const PERMISSIONS = ['vehicles', 'scene', 'missions']
const SECTIONS = ['vehicles', 'objects', 'missions']

function fail(path, reason) {
  // 不回显不可信键名或内容
  throw new TypeError(path + '：' + reason)
}

// 只读自有、可枚举的数据属性，避免触发 getter 或隐式类型转换。
function field(obj, key, path) {
  const desc = Object.getOwnPropertyDescriptor(obj, key)
  if (!desc?.enumerable || !Object.hasOwn(desc, 'value')) fail(path, '缺少字段或属性类型不符')
  if (desc.value === undefined) fail(path, '字段不能为 undefined')
  return desc.value
}

function record(value, path, required, optional = []) {
  if (!value || typeof value !== 'object' || Array.isArray(value) ||
      Object.getPrototypeOf(value) !== Object.prototype) fail(path, '需要普通对象')
  const data = Object.create(null)
  for (const key of required) data[key] = field(value, key, path + '.' + key)
  for (const key of optional) {
    if (Object.hasOwn(value, key)) data[key] = field(value, key, path + '.' + key)
  }
  if (Reflect.ownKeys(value).length !== Object.keys(data).length) fail(path, '未知字段')
  return data
}

function list(value, path, max, parse) {
  if (!Array.isArray(value) || Object.getPrototypeOf(value) !== Array.prototype)
    fail(path, '需要普通数组')
  const n = Object.getOwnPropertyDescriptor(value, 'length').value
  if (n > max) fail(path, '最多 ' + max + ' 项')
  if (Reflect.ownKeys(value).length !== n + 1) fail(path, '数组有空位或附加属性')
  const result = []
  for (let i = 0; i < n; i++) {
    const item = path + '[' + i + ']'
    result.push(parse(field(value, i, item), item))
  }
  return result
}

function choice(value, path, allowed) {
  if (!allowed.includes(value)) fail(path, '不在白名单中')
  return value
}

function number(value, path, min, max) {
  if (!Number.isFinite(value) || value < min || value > max)
    fail(path, '需要范围内的有限数值')
  return value
}

function color(value, path) {
  if (typeof value !== 'string' || value.length !== 7 || !/^#[0-9a-fA-F]{6}$/.test(value))
    fail(path, '颜色格式应为 #RRGGBB')
  return value
}

// 保守过滤常见联系方式、网络地址及代码标记。无法从自由文本推断真实身份。
const UNSAFE = /http|www|ftp|script|onerror|onload|localhost|websocket|mailto|datauri|fileuri/i
const ACCOUNT = /weixin|wechat|whatsapp|telegram|email|phone|qq|vx/i
const CONTACT = /微信|電話|电话|手机号|联系我|联系方式|住址|家庭地址|身份证|银行卡|密码|邮箱|加群|加我|网址|扫码|二维码|姓名/
function screen(value, path) {
  const compact = value.replace(/[^a-zA-Z0-9\p{Script=Han}]/gu, '')
  if (UNSAFE.test(compact) || ACCOUNT.test(compact) || CONTACT.test(compact) || compact.replace(/\D/g, '').length >= 7 ||
      /[0-9零〇一二三四五六七八九幺]{7}/u.test(compact))
    fail(path, '疑似网络、个人信息或脚本内容')
}

function id(value, path) {
  if (typeof value !== 'string' || value.length > 32 || !/^[a-zA-Z][a-zA-Z0-9_-]*$/.test(value) ||
      Object.hasOwn(Object.prototype, value) || value === 'prototype')
    fail(path, '标识符无效')
  screen(value, path)
  return value
}

function text(value, path, max = 48) {
  if (typeof value !== 'string' || value.length > max || value !== value.trim() ||
      !/^[\p{Script=Han}A-Za-z0-9 ,!?，。！？、·《》【】_-]+$/u.test(value) ||
      !/[\p{Script=Han}A-Za-z0-9]/u.test(value) || /。[a-z0-9]/i.test(value))
    fail(path, '文案为空、过长或含禁用字符')
  screen(value, path)
  return value
}

function vehicle(value, path) {
  const v = record(value, path, ['id', 'title', 'model', 'paint'])
  return {
    id: id(v.id, path + '.id'),
    title: text(v.title, path + '.title'),
    model: choice(v.model, path + '.model', MODELS),
    paint: color(v.paint, path + '.paint'),
  }
}

// 相对场景原点的米数，yaw 为弧度。
function horizontal(value, path) {
  return number(value, path, -500, 500)
}

function sceneObject(value, path) {
  const v = record(value, path, ['kind', 'x', 'y', 'z', 'w', 'h', 'd', 'color', 'yaw'])
  return {
    kind: choice(v.kind, path + '.kind', KINDS),
    x: horizontal(v.x, path + '.x'),
    y: number(v.y, path + '.y', -50, 150),
    z: horizontal(v.z, path + '.z'),
    w: number(v.w, path + '.w', 0.05, 40),
    h: number(v.h, path + '.h', 0.05, 100),
    d: number(v.d, path + '.d', 0.05, 40),
    color: color(v.color, path + '.color'),
    yaw: number(v.yaw, path + '.yaw', -2 * Math.PI, 2 * Math.PI),
  }
}

function step(value, path) {
  const v = record(value, path, ['x', 'z', 'text'])
  return {
    x: horizontal(v.x, path + '.x'),
    z: horizontal(v.z, path + '.z'),
    text: text(v.text, path + '.text', 120),
  }
}

function mission(value, path) {
  const v = record(value, path, ['title', 'steps'])
  const steps = list(v.steps, path + '.steps', 16, step)
  if (!steps.length) fail(path + '.steps', '至少需要一步')
  return { title: text(v.title, path + '.title'), steps }
}

export function validateMod(input) {
  const v = record(input, 'mod', ['api', 'id', 'title', 'permissions'], SECTIONS)
  if (v.api !== 1) fail('mod.api', '仅支持版本 1')
  const modId = id(v.id, 'mod.id')
  const title = text(v.title, 'mod.title')
  const permissions = list(v.permissions, 'mod.permissions', 3, (p, path) => choice(p, path, PERMISSIONS))
  if (new Set(permissions).size !== permissions.length) fail('mod.permissions', '权限重复')

  // 仅省略的内容数组默认空。显式 null、undefined 均无效。
  const { vehicles: cars = [], objects: props = [], missions: jobs = [] } = v
  const vehicles = list(cars, 'mod.vehicles', 8, vehicle)
  const objects = list(props, 'mod.objects', 128, sceneObject)
  const missions = list(jobs, 'mod.missions', 8, mission)
  if (new Set(vehicles.map(car => car.id)).size !== vehicles.length) fail('mod.vehicles', '车辆标识符重复')
  for (const [permission, items] of [['vehicles', vehicles], ['scene', objects], ['missions', missions]]) {
    if (permissions.includes(permission) !== (items.length > 0)) fail('mod.permissions', '权限与内容不匹配')
  }
  return { api: 1, id: modId, title, permissions, vehicles, objects, missions }
}
