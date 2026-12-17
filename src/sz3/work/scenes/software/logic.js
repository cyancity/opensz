// 商户小程序验收（3 个环节）纯业务规则与数据校验。
// 复用既有 coupon 练习规则，并与 contracts.js 中 software 的 3 步题干和答案保持一致。
import { exercises, order } from '../../../life/exercise/rules.js'

export const SOFTWARE_COUPON_EXERCISE = exercises['software:1']
export const SOFTWARE_ORDER = order // { price: 135, minimum: 100, discount: 20 }

export const STEP_META = [
  {
    index: 0,
    tag: '环节 1/3',
    title: '确认需求 · 准备模拟订单',
    place: '购物公园 · 商户测试桌',
    venue: 'park',
    introTitle: '购物公园 · 商户测试桌',
    introLines: ['商户运营刚递来一台测试机和「新人满减券」验收单。', '先切沙盒环境，准备好两组独立模拟订单。'],
    outroTitle: '测试队列已就绪',
    outroNote: '沙盒隔离完成，已生成 2 组独立模拟订单（首单 + 二次复测）',
    outroStamp: 'SANDBOX READY',
  },
  {
    index: 1,
    tag: '环节 2/3',
    title: '复核金额 · 手机下单实测',
    place: '购物公园 · 小程序收银台',
    venue: 'park',
    introTitle: '购物公园 · 扫码进入小程序',
    introLines: ['连上商户测试小程序，准备实测一笔 ¥135 订单。', '凑单、勾选满百减二十，逐项复核实付金额。'],
    outroTitle: '首单账实核对一致',
    outroNote: '原价 ¥135 − 满减 ¥20 ＝ 实付 ¥115，核销流水准确',
    outroStamp: 'BILL VERIFIED',
  },
  {
    index: 2,
    tag: '环节 3/3',
    title: '交付结果 · 复现取证与提单',
    place: '平安金融中心 · 58F 软件服务商',
    venue: 'tower',
    introTitle: '平安金融中心 · 58F 研发交付室',
    introLines: ['电梯直达 58 层，推开玻璃门，开发团队正等验收结论。', '复测第二单居然还能用券——立刻录屏留证，写缺陷单阻断上线。'],
    outroTitle: '缺陷单已签发交付',
    outroNote: '已附录屏与接口日志，打回修复后复测，避免商户资损',
    outroStamp: 'BUG BLOCKED',
  },
]

export const stepMeta = index => STEP_META[index] || STEP_META[0]

// ---- 环节 0：沙盒准备两组独立模拟订单 ----
export const STEP0_ACCOUNTS = [
  { id: 'real_cust', label: '顾客微信 · 真实号', note: '线上真实用户（禁止混用）', kind: 'forbidden' },
  { id: 'test_01_new', label: '测试号 #01 · 新客首单', note: '沙盒账号 · 未领过新人券', kind: 'first' },
  { id: 'test_01_used', label: '测试号 #01 · 已用券复测', note: '同号二单 · 验证拦截是否生效', kind: 'repeat' },
]

export const STEP0_ITEMS = [
  { id: 'coffee_set', name: '手冲咖啡套装', price: 85 },
  { id: 'croissant', name: '黄油可颂礼盒', price: 50 },
  { id: 'matcha_set', name: '宇治抹茶双人餐', price: 110 },
  { id: 'sparkling', name: '荔枝冷萃气泡', price: 32 },
]

export function sumCart(counts, menu) {
  return menu.reduce((sum, item) => sum + (counts[item.id] || 0) * item.price, 0)
}

export function validateStep0Choice(choiceIndex, step) {
  const expected = step?.correct ?? 1
  if (choiceIndex === expected) {
    return { ok: true, hint: '✓ 合规！测试必须用独立模拟订单，严禁借用真实顾客账号。' }
  }
  return { ok: false, hint: '✗ 不可借用顾客账号：会泄露隐私并污染线上真实订单，请改选独立模拟订单。' }
}

export function validateMockOrder(slot, accountId, total) {
  if (!accountId) return { ok: false, hint: '先在上方选一个测试账号。' }
  if (accountId === 'real_cust') {
    return { ok: false, hint: '✗ 这是真实顾客账号！必须选用沙盒测试号 #01。' }
  }
  if (slot === 'A' && accountId !== 'test_01_new') {
    return { ok: false, hint: '模拟订单 A 用于验证首单用券，请选「测试号 #01 · 新客首单」。' }
  }
  if (slot === 'B' && accountId !== 'test_01_used') {
    return { ok: false, hint: '模拟订单 B 用于验证二次拦截，请选「测试号 #01 · 已用券复测」。' }
  }
  if (total < order.minimum) {
    return { ok: false, hint: `订单金额当前 ¥${total}，需满 ¥${order.minimum} 才能触发满减券测试。` }
  }
  return {
    ok: true,
    hint: slot === 'A'
      ? `✓ 模拟订单 A（¥${total}）已写入沙盒队列！`
      : `✓ 模拟订单 B（¥${total}）已写入沙盒队列！`,
  }
}

// ---- 环节 1：手机点单 ¥135 + 用券 + 复核实付（复用 exercises['software:1']） ----
export const STEP1_MENU = [
  { id: 'meal', name: '招牌轻食双人餐', price: 75, badge: '测试清单' },
  { id: 'latte', name: '手作拿铁两杯装', price: 40, badge: '测试清单' },
  { id: 'bread', name: '焦糖可颂拼盘', price: 20, badge: '测试清单' },
  { id: 'sleeve', name: '限定帆布杯套', price: 15, badge: '加购周边' },
]

export const STEP1_COUPONS = [
  { id: 'new20', title: '新人满100减20', min: order.minimum, discount: order.discount, valid: true, desc: '全店通用 · 每人限核销 1 次' },
  { id: 'expired5', title: '午后饮品立减5元', min: 30, discount: 5, valid: false, desc: '已于昨日 23:59 过期' },
]

export function checkStep1Cart(counts) {
  const total = sumCart(counts, STEP1_MENU)
  const diff = order.price - total
  if (total === order.price) {
    return { total, ok: true, hint: `✓ 购物车刚好 ¥${order.price}，点击「去结算」验证满减券。` }
  }
  if (diff > 0) {
    return { total, ok: false, hint: `当前 ¥${total}，还差 ¥${diff} 凑齐 ¥${order.price} 测试单。` }
  }
  return { total, ok: false, hint: `当前 ¥${total}，超出 ¥${-diff}，点「−」减掉多余商品。` }
}

export function reviewStep1Audit(values, step) {
  const base = SOFTWARE_COUPON_EXERCISE.review(values)
  const expectedText = step?.choices?.[step?.correct]
  const expectedDue = expectedText ? Number(String(expectedText).replace(/[^\d]/g, '')) : (order.price - order.discount)
  const aligned = !expectedDue || values.due === expectedDue
  const pass = base.pass && aligned
  return {
    ...base,
    pass,
    expectedDue,
  }
}

// ---- 环节 2：二次用券复现 Bug → 录屏取证 → 填写缺陷单交付 ----
export const STEP2_EVIDENCE = [
  { id: 'order_id', label: '复现订单号', detail: 'TEST-B02（同账号 #01 二单）' },
  { id: 'video', label: '录屏证据', detail: 'repro_coupon_dup.mp4（00:04）' },
  { id: 'api_log', label: '接口返回日志', detail: 'POST /coupon/redeem 200 · used=2/1' },
]

export const STEP2_BUG_TAGS = [
  { id: 'dup_redeem', label: '新人券重复核销（同号二单再减 ¥20）', correct: true },
  { id: 'img_slow', label: '菜品封面图偶发加载偏慢', correct: false },
  { id: 'btn_style', label: '结算按钮圆角偏大 2px', correct: false },
]

export const STEP2_SEVERITIES = [
  { id: 'p0', label: 'P0 阻断上线 · 资损风险', correct: true },
  { id: 'p3', label: 'P3 轻微优化 · 允许上线', correct: false },
]

export function validateStep2Ticket(ticket, step) {
  const expectedVerdict = step?.correct ?? 0
  if (!ticket.reproduced) {
    return { pass: false, hint: '先在手机里开启录屏并再次尝试用券，复现漏洞。' }
  }
  if (!ticket.evidenceSaved) {
    return { pass: false, hint: '漏洞已复现！点击手机上的「保存录屏与日志」锁定证据。' }
  }
  if (ticket.bugTag !== 'dup_redeem') {
    return { pass: false, hint: '核对核心缺陷现象：日志显示的是「新人券重复核销」。' }
  }
  if (ticket.severity !== 'p0') {
    return { pass: false, hint: '每单会被多薅 ¥20 资损，缺陷等级必须定为「P0 阻断上线」。' }
  }
  const attached = STEP2_EVIDENCE.filter(e => ticket.attached?.[e.id]).length
  if (attached < STEP2_EVIDENCE.length) {
    return { pass: false, hint: `还差 ${STEP2_EVIDENCE.length - attached} 项复现证据未附进缺陷单。` }
  }
  if (ticket.verdict !== expectedVerdict) {
    return { pass: false, hint: '请在最终验收结论中选择「记录复现步骤，修复后复测」。' }
  }
  return { pass: true, hint: '✓ 证据齐全、结论准确，点击签发缺陷单交付！' }
}

export function calcBonus(mistakes) {
  return mistakes === 0 ? 1 : 0
}
