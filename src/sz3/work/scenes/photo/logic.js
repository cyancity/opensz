// 商铺产品拍摄（step:photo · 3 个环节）纯业务数据与校验逻辑
// 复用 src/sz3/life/exercise/rules.js 中的侧光/曝光参数，保留原题判断。
import { exercises, light } from '../../../life/exercise/rules.js'

export { light }

// -------------------- 环节 0：签订拍摄单 --------------------
export const CONTRACT_ITEMS = [
  {
    id: 'goods',
    label: '拍摄范围：店内当季商品与织物细节',
    tag: '必选条款',
    required: true,
    note: '明确仅拍陈列服饰、包袋与布料特写。',
  },
  {
    id: 'usage',
    label: '成片用途：品牌线上详情页与门店海报',
    tag: '必选条款',
    required: true,
    note: '约定商业授权范围，交付 12 张商品图。',
  },
  {
    id: 'privacy',
    label: '肖像保护：避开顾客面部，不拍顾客试穿正脸',
    tag: '必选条款',
    required: true,
    note: '店方未获顾客肖像授权，须全程规避人脸。',
  },
  {
    id: 'customer',
    label: '直接抓拍店内顾客试穿正脸用于门店宣传',
    tag: '红线项',
    required: false,
    warn: '店方尚未取得顾客肖像授权，不能拍摄顾客试穿正脸。',
  },
  {
    id: 'neighbor',
    label: '顺带拍摄隔壁未签约商铺的橱窗陈列',
    tag: '红线项',
    required: false,
    warn: '超出本次委托场地与授权范围，不得跨店拍摄。',
  },
]

export function checkContractClauses(checked) {
  const map = checked || {}
  const requiredIds = CONTRACT_ITEMS.filter(i => i.required).map(i => i.id)
  const badItems = CONTRACT_ITEMS.filter(i => !i.required && map[i.id])
  const selectedValid = requiredIds.filter(id => map[id]).length
  const missing = requiredIds.length - selectedValid
  const pass = badItems.length === 0 && missing === 0
  let hint = '勾选全部 3 项合规条款，排除越界条目'
  if (badItems.length > 0) hint = badItems[0].warn
  else if (missing > 0) hint = `已勾选 ${selectedValid} / ${requiredIds.length} 项合规条款，还差 ${missing} 项`
  else hint = '✓ 拍摄范围与肖像保护条款已核对无误'
  return { selectedValid, totalRequired: requiredIds.length, badItems, missing, pass, hint }
}

// -------------------- 环节 1：布光与样片 --------------------
// 与 contracts.js photo.steps[1].choices 保持对应：
// choice 0: 同一背景下的侧光特写 (correct)
// choice 1: 大面积滤镜覆盖商品 (wrong)
export const SHOT_MODES = [
  { id: 'wide', label: '远景连带货架', desc: '背景杂乱，细节太小', ok: false, choiceIdx: -1 },
  { id: 'side_closeup', label: '同一背景 · 侧光特写', desc: '纯色背景 + 织纹立体', ok: true, choiceIdx: 0 },
  { id: 'heavy_filter', label: '大面积滤镜覆盖', desc: '色彩失真，掩盖真实织纹', ok: false, choiceIdx: 1 },
]

export const SAMPLE_SHOTS = [
  {
    id: 'collar',
    name: '样片 01 · 亚麻西装领口斜纹',
    fabric: '斜纹亚麻 · 灰紫调',
    tip: '将柔光灯移至左/右 28°–60° 侧光位，曝光压到 35–68，让布面斜纹立起来。',
    initAngle: 4,
    initExpo: 86,
    palette: ['#7b5f8b', '#523b61', '#b49bc4'],
  },
  {
    id: 'stitch',
    name: '样片 02 · 手工走线与哑光铜扣',
    fabric: '精纺羊毛 · 深靛蓝',
    tip: '深色织物稍吃光，保持清晰侧光并微调曝光，让针脚凹凸分明。',
    initAngle: -10,
    initExpo: 22,
    palette: ['#3d5777', '#253952', '#89a7cc'],
  },
  {
    id: 'drape',
    name: '样片 03 · 粗花呢下摆垂感细节',
    fabric: '粗花呢 · 暖燕麦色',
    tip: '换一侧补光看面料肌理，避免过曝发白，确保同一背景风格统一。',
    initAngle: 66,
    initExpo: 78,
    palette: ['#9c8468', '#6e583f', '#dbc7ab'],
  },
]

const photoReview = exercises['photo:1'].review

export function evaluateShot({ angle, expo, mode }) {
  const base = photoReview({ angle, expo })
  const absA = Math.abs(angle)
  // 计算织物纹理清晰度（0–100）：侧光区最高，正面平光偏扁，极偏背光偏暗，过曝/欠曝拉低对比度
  let angleScore
  if (absA >= light.side[0] && absA <= light.side[1]) {
    // 44° 附近纹理立体感最佳
    const dist = Math.abs(absA - 44) / 16
    angleScore = 100 - dist * 12
  } else if (absA < light.side[0]) {
    angleScore = 24 + (absA / light.side[0]) * 52
  } else {
    angleScore = Math.max(25, 86 - (absA - light.side[1]) * 3.8)
  }

  let expoScore
  if (expo >= light.exposure[0] && expo <= light.exposure[1]) {
    const dist = Math.abs(expo - 52) / 17
    expoScore = 100 - dist * 10
  } else if (expo < light.exposure[0]) {
    expoScore = Math.max(20, 30 + (expo / light.exposure[0]) * 50)
  } else {
    expoScore = Math.max(12, 85 - (expo - light.exposure[1]) * 2.4)
  }

  let modePenalty = 1
  let modeHint = ''
  if (mode === 'heavy_filter') {
    modePenalty = 0.35
    modeHint = '大面积滤镜会掩盖真实织物纹理与色准，请切回「同一背景 · 侧光特写」'
  } else if (mode === 'wide') {
    modePenalty = 0.55
    modeHint = '远景带入杂乱货架且织纹看不清，请切到「同一背景 · 侧光特写」'
  }

  const textureScore = Math.round(Math.max(8, Math.min(100, (angleScore * 0.58 + expoScore * 0.42) * modePenalty)))
  const pass = mode === 'side_closeup' && base.pass
  const hint = modeHint || base.hint
  return {
    ...base,
    modeOk: mode === 'side_closeup',
    modeHint,
    textureScore,
    pass,
    hint,
  }
}

// -------------------- 环节 2：选片与结算 --------------------
export const TARGET_DELIVER = 12
export const UNIT_PRICE = 90
export const GEAR_COST = 240
export const GROSS_PAY = TARGET_DELIVER * UNIT_PRICE // 1080
export const NET_PAY = GROSS_PAY - GEAR_COST // 840

export const GALLERY_PHOTOS = [
  { id: 'p01', code: '#01', title: '亚麻西装 · 领口', item: 'jacket', accent: '#8e6f9e', ok: true },
  { id: 'p02', code: '#02', title: '斜纹外套 · 正面', item: 'coat', accent: '#5a7394', ok: true },
  { id: 'p03', code: '#03', title: '亚麻衬衫 · 过曝', item: 'shirt', accent: '#d8cfc0', ok: false, flaw: 'overexposed', flawLabel: '过曝泛白，布料纹理丢失' },
  { id: 'p04', code: '#04', title: '植鞣托特包', item: 'bag', accent: '#b87a4b', ok: true },
  { id: 'p05', code: '#05', title: '真丝印花围巾', item: 'scarf', accent: '#c96f7b', ok: true },
  { id: 'p06', code: '#06', title: '店内陈列 · 误入顾客', item: 'jacket', accent: '#6d8a7b', ok: false, flaw: 'customer', flawLabel: '拍到顾客正脸，违反肖像约定' },
  { id: 'p07', code: '#07', title: '精纺针织开衫', item: 'knit', accent: '#6a84a8', ok: true },
  { id: 'p08', code: '#08', title: '手工乐福皮鞋', item: 'shoe', accent: '#7c5338', ok: true },
  { id: 'p09', code: '#09', title: '粗花呢短裙', item: 'skirt', accent: '#a88f72', ok: true },
  { id: 'p10', code: '#10', title: '哑光袖扣 · 虚焦', item: 'cuff', accent: '#8b99ab', ok: false, flaw: 'blurry', flawLabel: '快门手抖虚焦，边缘重影' },
  { id: 'p11', code: '#11', title: '牛皮腰带扣饰', item: 'belt', accent: '#99643d', ok: true },
  { id: 'p12', code: '#12', title: '羊毛贝雷帽', item: 'hat', accent: '#a65d66', ok: true },
  { id: 'p13', code: '#13', title: '棉麻长袖衬衫', item: 'shirt', accent: '#6e8c9e', ok: true },
  { id: 'p14', code: '#14', title: '拼接帆布袋 · 切边', item: 'bag', accent: '#94866d', ok: false, flaw: 'cropped', flawLabel: '构图严重歪斜，商品被裁掉半边' },
  { id: 'p15', code: '#15', title: '廓形风衣细节', item: 'coat', accent: '#a18661', ok: true },
  { id: 'p16', code: '#16', title: '羊绒披肩纹理', item: 'scarf', accent: '#82719e', ok: true },
]

export function evaluateSelection(selectedIds) {
  const set = selectedIds instanceof Set ? selectedIds : new Set(selectedIds || [])
  const picked = GALLERY_PHOTOS.filter(p => set.has(p.id))
  const bad = picked.filter(p => !p.ok)
  const okCount = picked.length - bad.length
  const pass = bad.length === 0 && okCount === TARGET_DELIVER
  let hint = `已挑选合格商品图 ${okCount} / ${TARGET_DELIVER} 张`
  if (bad.length > 0) {
    hint = `发现废片 ${bad[0].code}：${bad[0].flawLabel}，请点击取消勾选`
  } else if (okCount === TARGET_DELIVER) {
    hint = '✓ 12 张合格商品图已选齐，可进入结算'
  }
  return { count: picked.length, okCount, bad, pass, hint }
}

// 轻量安全四则计算器状态机（仅支持整数/小数基础运算，无 eval）
export const CALC_INIT = Object.freeze({
  display: '0',
  acc: null,
  op: null,
  fresh: true,
  expr: '',
  lastResult: null,
})

function compute(a, op, b) {
  if (op === '+') return a + b
  if (op === '-') return a - b
  if (op === '×') return a * b
  if (op === '÷') return b === 0 ? 0 : Math.round((a / b) * 100) / 100
  return b
}

export function calcStep(state, key) {
  if (key === 'C') return { ...CALC_INIT }
  if (key === '⌫') {
    if (state.fresh) return state
    const next = state.display.length <= 1 ? '0' : state.display.slice(0, -1)
    return { ...state, display: next, fresh: next === '0' }
  }
  if (/^\d$/.test(key)) {
    const base = state.fresh || state.display === '0' ? key : (state.display.length < 8 ? state.display + key : state.display)
    return { ...state, display: base, fresh: false }
  }
  if (['+', '-', '×', '÷'].includes(key)) {
    const cur = Number(state.display)
    if (state.acc !== null && state.op && !state.fresh) {
      const mid = compute(state.acc, state.op, cur)
      return { display: String(mid), acc: mid, op: key, fresh: true, expr: `${mid} ${key}`, lastResult: mid }
    }
    return { ...state, acc: cur, op: key, fresh: true, expr: `${cur} ${key}` }
  }
  if (key === '=') {
    const cur = Number(state.display)
    if (state.acc === null || !state.op) {
      return { ...state, fresh: true, expr: `${cur} =`, lastResult: cur }
    }
    const res = compute(state.acc, state.op, cur)
    return {
      display: String(res),
      acc: null,
      op: null,
      fresh: true,
      expr: `${state.acc} ${state.op} ${cur} =`,
      lastResult: res,
    }
  }
  return state
}

// 兼容快捷填入整个数字（例如手机点击 "12" / "90" / "240" 芯片）
export function calcInsertNumber(state, numStr) {
  return { ...state, display: String(numStr), fresh: false }
}

export function settlementFeedback(choiceIdx, correctIdx, choices) {
  if (choiceIdx === correctIdx) {
    return { ok: true, msg: '✓ 账目核对无误：12 × ¥90 − ¥240 = 净收入 ¥840' }
  }
  const label = choices?.[choiceIdx] || ''
  if (label.includes('1,080') || label.includes('1080')) {
    return { ok: false, msg: '¥1,080 是毛收入（12 × ¥90），还要扣除 ¥240 器材与道具成本。' }
  }
  return { ok: false, msg: '数额有偏差：先算 12 × 90 = 1080，再减 240 器材成本试试。' }
}
