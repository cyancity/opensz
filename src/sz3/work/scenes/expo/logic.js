// 展会签到与引导 · 纯规则与环节数据（无 DOM/React 依赖，便于单测）

export const FALLBACK_STEPS = [
  {
    name: '会展中心站 · D 口',
    title: '接收电子名单',
    brief: '主办方已提供签到系统，临时工作人员需要准备什么？',
    choices: ['把名单发到群里', '登录分配的临时账号'],
    correct: 1,
  },
  {
    name: '会展中心 · 北门',
    title: '布置入口',
    brief: '预约观众和现场登记的来宾同时抵达。',
    choices: ['分成预约与登记两列', '全部堵在一个闸机前'],
    correct: 0,
  },
  {
    name: '会展中心 · 服务台',
    title: '收班交接',
    brief: '还有三名来宾尚未签到。',
    choices: ['替他们勾选到场', '注销账号并提交实际人数'],
    correct: 1,
  },
]

export function resolveStep(scene) {
  const rawIndex = Number.isInteger(scene?.index) ? scene.index : 0
  const index = Math.max(0, Math.min(2, rawIndex))
  const fallback = FALLBACK_STEPS[index]
  const st = scene?.step
  return {
    index,
    name: st?.name || fallback.name,
    title: st?.title || fallback.title,
    brief: st?.brief || fallback.brief,
    choices: Array.isArray(st?.choices) && st.choices.length ? st.choices : fallback.choices,
    correct: Number.isInteger(st?.correct) ? st.correct : fallback.correct,
  }
}

export function isChoiceCorrect(step, choiceIndex) {
  return choiceIndex === step.correct
}

// ---- 环节 0：平板登录与同步名单（纯模拟临时账号，不采集真实信息）----
export const TEMP_ACCOUNTS = [
  { id: 'EXPO-019', tag: '昨日已失效', valid: false },
  { id: 'EXPO-042', tag: '本班次分配', valid: true },
  { id: 'GUEST-00', tag: '游客演示', valid: false },
]
export const EXPECTED_ACCOUNT = 'EXPO-042'
export const EXPECTED_PIN = '7391'

export const HALL_BATCHES = [
  { id: 'hallA', name: '主论坛 A 厅', count: 12, code: 'A01–A12' },
  { id: 'hallB', name: '智能硬件 B 厅', count: 18, code: 'B01–B18' },
  { id: 'hallC', name: '设计沙龙 C 厅', count: 12, code: 'C01–C12' },
]

export function checkTempLogin(accountId, pin) {
  if (accountId !== EXPECTED_ACCOUNT) {
    return { ok: false, reason: '请核对工牌，选择本班次临时工号 EXPO-042' }
  }
  if (pin !== EXPECTED_PIN) {
    return { ok: false, reason: '动态口令不符，请照工牌输入 7391' }
  }
  return { ok: true, reason: '临时账号验证通过' }
}

export function syncedGuestTotal(syncedMap) {
  return HALL_BATCHES.reduce((sum, h) => sum + (syncedMap[h.id] ? h.count : 0), 0)
}

// ---- 环节 1：入口隔离带布置 + 观众分流 ----
export const GATE_PROPS = [
  { id: 'leftBelt', label: '左列伸缩隔离带', lane: '划出预约快速通道' },
  { id: 'rightBelt', label: '右列伸缩隔离带', lane: '划出登记填表通道' },
  { id: 'signBoard', label: '点亮分流导视牌', lane: '亮起「预约← | 登记→」指引' },
]

// 预约走 lane 1，现场登记走 lane 2（延续 rules.js 的 021–024 票号风格）
export const EXPO_VISITORS = [
  { id: '021', label: '已预约 · 021', detail: '出示电子预约码', lane: 1, tag: '电子票' },
  { id: '022', label: '未预约 · 022', detail: '需要现场登记领证', lane: 2, tag: '待登记' },
  { id: '023', label: '未预约 · 023', detail: '临时到访无预约号', lane: 2, tag: '待登记' },
  { id: '024', label: '已预约 · 024', detail: 'VIP 邀请码已核验', lane: 1, tag: '电子票' },
  { id: '025', label: '已预约 · 025', detail: '参展商提前报备', lane: 1, tag: '电子票' },
]

export function checkVisitorLane(visitor, chosenLane) {
  if (!visitor) return { ok: false, msg: '' }
  if (visitor.lane === chosenLane) {
    return {
      ok: true,
      msg: chosenLane === 1
        ? `${visitor.label} 扫码通过预约闸机，通行顺畅！`
        : `${visitor.label} 进入登记台领证，不堵主闸机！`,
    }
  }
  return {
    ok: false,
    msg: visitor.lane === 1
      ? `${visitor.label} 已经预约过了，请引导去左侧「预约列」快通！`
      : `${visitor.label} 还没预约，走预约闸机会卡住队伍，请引导去「现场登记列」！`,
  }
}

export function computeFlowScore(passed, mistakes) {
  const base = 52 + Math.round((passed / EXPO_VISITORS.length) * 48)
  return Math.max(35, Math.min(100, base - mistakes * 6))
}

// ---- 环节 2：收班清点未签到人数、提交与注销 ----
export const CLOSING_TOTAL = 42
export const CLOSING_ARRIVED = 39
export const CLOSING_ABSENT = 3

// 尾批核验样本（9 位来宾中正好 3 位未到场，对应「还有三名来宾尚未签到」）
export const CLOSING_ROSTER = [
  { id: 'A-06', name: '陈思远', hall: 'A 厅', arrived: true },
  { id: 'A-08', name: '周明', hall: 'A 厅', arrived: false },
  { id: 'A-11', name: '赵嘉宁', hall: 'A 厅', arrived: true },
  { id: 'B-09', name: '吴启帆', hall: 'B 厅', arrived: true },
  { id: 'B-15', name: '林悦', hall: 'B 厅', arrived: false },
  { id: 'B-18', name: '何致远', hall: 'B 厅', arrived: true },
  { id: 'C-02', name: '许漫漫', hall: 'C 厅', arrived: true },
  { id: 'C-04', name: '陈峰', hall: 'C 厅', arrived: false },
  { id: 'C-10', name: '苏景川', hall: 'C 厅', arrived: true },
]

export function absentCount(markedIds) {
  const set = new Set(markedIds)
  return CLOSING_ROSTER.filter(g => !g.arrived && set.has(g.id)).length
}

export function buildFinishPayload(index, mistakes) {
  const clean = mistakes === 0
  const bonus = clean ? 15 : 0
  if (index === 0) {
    return {
      title: '接收电子名单 · 完成',
      note: clean
        ? '零失误！已用临时账号 EXPO-042 安全登录，42 位来宾名单全部同步就绪。'
        : '已使用临时账号 EXPO-042 登录签到系统，42 位来宾名单已同步。',
      bonus,
      mistakes,
      stepIndex: 0,
    }
  }
  if (index === 1) {
    return {
      title: '布置入口 · 双列畅通',
      note: clean
        ? '零失误！预约与登记双通道隔离带已拉齐，观众入场一路畅通。'
        : '双列隔离带与导视牌已就位，两类观众分流顺畅通过。',
      bonus,
      mistakes,
      stepIndex: 1,
    }
  }
  return {
    title: '收班交接 · 完成',
    note: clean
      ? '零失误！已如实提交 39 人实到 / 3 人未签，临时账号已注销并归还工牌。'
      : '已清点 3 名未签到人数、提交真实报表并注销临时账号 EXPO-042。',
    bonus,
    mistakes,
    stepIndex: 2,
  }
}
