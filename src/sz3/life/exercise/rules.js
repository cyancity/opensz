// 下标与 contracts.js 一致。UI、草稿校验和验收共用同一组整数控件。
const range = (min, max, start = 0) => ({ min, max, start })
const fieldsFor = (count, max) => Object.fromEntries(
  Array.from({ length: count }, (_, i) => [i, range(0, max)])
)

export const channels = [
  { key: 'r', name: '红 R', base: 150, target: 96 },
  { key: 'g', name: '绿 G', base: 128, target: 148 },
  { key: 'b', name: '蓝 B', base: 92, target: 186 },
]
export const tolerance = 6
export const shipment = { total: 20, damaged: [3, 14] }
export const light = { side: [28, 60], exposure: [35, 68] }
export const visitors = [
  { ticket: '已预约 · 021', lane: 1 },
  { ticket: '未预约 · 022', lane: 2 },
  { ticket: '未预约 · 023', lane: 2 },
  { ticket: '已预约 · 024', lane: 1 },
]
export const order = { price: 135, minimum: 100, discount: 20 }
export const delivery = { series: 8, groups: 3 }

function color(values) {
  const samples = channels.map(({ key, base, target }) => {
    const value = base + values[key]
    return { value, delta: target - value }
  })
  const diff = Math.round(Math.sqrt(samples.reduce((sum, v) => sum + v.delta ** 2, 0)) / 4.42)
  const pass = diff <= tolerance
  return { samples, diff, pass, hint: pass ? '✓ 色差达标，可以复打' : '按提示加减，先调偏差最大的通道' }
}

function photo({ angle, expo }) {
  const a = Math.abs(angle)
  const side = a < light.side[0] ? '向左或右转灯' : a > light.side[1] ? '往正面回调' : ''
  const exposure = expo < light.exposure[0] ? '偏暗，增加曝光' : expo > light.exposure[1] ? '过曝，降低曝光' : ''
  return { side, exposure, pass: !side && !exposure, hint: side || exposure || '✓ 织纹清晰，可以拍摄' }
}

function stock(values) {
  const marked = Object.values(values).filter(Boolean).length
  const correct = shipment.damaged.filter(i => values[i]).length
  const wrong = marked - correct
  const missed = shipment.damaged.length - correct
  const hint = wrong ? '误标 ' + wrong + ' 盒完好品，再点一次撤销'
    : missed ? '还有 ' + missed + ' 盒漏液，点按隔离' : '✓ 破损品已全部隔离'
  return { marked, count: shipment.total - marked, pass: !wrong && !missed, hint }
}

function queues(values) {
  const correct = visitors.filter(({ lane }, i) => values[i] === lane).length
  const wrong = visitors.some(({ lane }, i) => values[i] && values[i] !== lane)
  const pass = correct === visitors.length
  const hint = pass ? '✓ 两列分流完成' : wrong ? '检查标有「改道」的票，重新选通道' : '已分流 ' + correct + ' / ' + visitors.length + ' 人'
  return { pass, hint }
}

function coupon({ reduction, due }) {
  const discount = order.price >= order.minimum ? order.discount : 0
  const pass = reduction === discount && due === order.price - discount
  const hint = reduction !== discount ? '订单已满减，请核对优惠金额'
    : !pass ? '应收金额等于原价减去优惠' : '✓ 应收与核销记录相符'
  return { pass, hint }
}

function series({ sets, each }) {
  const total = sets * each
  const hint = sets !== delivery.series ? '核对系列数' : each !== delivery.groups ? '核对每个系列的组数' : '✓ 数量核对完成'
  return { total, pass: sets === delivery.series && each === delivery.groups, hint }
}

export const exercises = {
  'stock:1': { kind: 'stock', fields: fieldsFor(shipment.total, 1), review: stock },
  'photo:1': { kind: 'photo', fields: { angle: range(-70, 70), expo: range(0, 100, 85) }, review: photo },
  'catalog:2': {
    kind: 'color',
    // 保留原补偿区间，蓝通道额外留出 +94 以后的微调空间。
    fields: { r: range(-60, 60), g: range(-60, 60), b: range(-60, 120) },
    review: color,
  },
  'expo:1': { kind: 'queues', fields: fieldsFor(visitors.length, 2), review: queues },
  'software:1': {
    kind: 'coupon',
    fields: {
      reduction: { start: -1, options: [0, 10, 20, 30] },
      due: { start: -1, options: [105, 115, 125, 135] },
    },
    review: coupon,
  },
  'retainer:2': { kind: 'series', fields: { sets: range(1, 12, 1), each: range(1, 6, 1) }, review: series },
}

export const hasExercise = (id, index) => Object.hasOwn(exercises, id + ':' + index)

export function validValues(fields, values) {
  return !!values && typeof values === 'object' && !Array.isArray(values)
    && Object.keys(values).length === Object.keys(fields).length
    && Object.entries(fields).every(([key, field]) => {
      const v = values[key]
      return Number.isInteger(v) && (field.options
        ? v === field.start || field.options.includes(v)
        : v >= field.min && v <= field.max)
    })
}

export function resume(fields, attempt, draft) {
  if (draft?.attempt === attempt && validValues(fields, draft.values)) return draft.values
  return Object.fromEntries(Object.entries(fields).map(([key, field]) => [key, field.start]))
}
