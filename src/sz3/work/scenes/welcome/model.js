// 福田站迎宾（step:welcome）纯数据与交互规则，独立于 UI，便于单测验证。

export const FALLBACK_STEPS = [
  {
    name: '福田站 · 南侧出站口',
    title: '核对换乘卡',
    brief: '第一批旅客要从福田站去会展中心。桌上有三叠卡片，你会带哪一叠？',
    choices: ['机场出发须知', '会展中心换乘指南', '退票流程'],
    correct: 1,
  },
  {
    name: '益田路口 · 引导台',
    title: '交接引导台',
    brief: '沿南侧人行道向东，把换乘卡交给戴工牌的同事。',
    choices: ['清点并登记交接', '放在路边就走'],
    correct: 0,
  },
]

export const STEP_META = [
  {
    place: '福田站 · 南侧出站口',
    badge: '环节 1 / 2 · 备卡核对',
    introLine: '早高峰的人流从闸机涌出，服务台上三叠卡片等你核对。',
    substeps: ['翻看选卡', '抽检剔废', '捆扎出发'],
  },
  {
    place: '益田路口 · 引导台',
    badge: '环节 2 / 2 · 路口交接',
    introLine: '沿深南大道南侧人行道向东，找到戴工牌的同事点清签收。',
    substeps: ['寻找同事', '确认交接', '清点数量', '签字盖章'],
  },
]

export function resolveStep(scene) {
  const index = scene?.index === 1 ? 1 : 0
  const fallback = FALLBACK_STEPS[index]
  const raw = scene?.step
  const choices = Array.isArray(raw?.choices) && raw.choices.length > 0 ? raw.choices : fallback.choices
  const correct = Number.isInteger(raw?.correct) && raw.correct >= 0 && raw.correct < choices.length
    ? raw.correct
    : Math.min(fallback.correct, choices.length - 1)
  return {
    index,
    meta: STEP_META[index],
    step: {
      name: raw?.name || fallback.name,
      title: raw?.title || fallback.title,
      brief: raw?.brief || fallback.brief,
      choices,
      correct,
    },
  }
}

// 环节 0：服务台三叠卡片的视觉与内页说明。标题始终取自 scene.step.choices[i]。
const STACK_THEMES = [
  {
    key: 'airport',
    code: 'FT-AIR · 橙色叠',
    accent: '#e88b3a',
    soft: '#fff4e8',
    tag: '11号线机场快线',
    route: '福田站 → 宝安机场 T3',
    bullets: ['国内值机请提前 90 分钟', '11 号线快车约 33 分钟直达', '行李托运窗口：东侧扶梯上行'],
    wrongTip: '这叠写的是去宝安机场的快线，但第一批旅客是要去会展中心，再翻翻另外两叠。',
  },
  {
    key: 'expo',
    code: 'FT-EXP · 青绿叠',
    accent: '#0ea89d',
    soft: '#e8fbf8',
    tag: '1/4号线 · 步行直达',
    route: '福田站南口 → 会展中心北门 / D口',
    bullets: ['地铁 1/4 号线仅 1 站直达会展中心', '步行沿益田路向南约 8 分钟即到', '附早高峰入馆分流提示与引导台位置'],
    wrongTip: '再核对一下现场任务需求。',
  },
  {
    key: 'refund',
    code: 'FT-RFD · 珊瑚叠',
    accent: '#d95b66',
    soft: '#ffeff1',
    tag: '票务退改窗',
    route: '人工售票处 / 12306 在线办理',
    bullets: ['开车前 8 天以上免收退票费', '改签请在 2 号服务窗排队', '电子报销凭证 180 天内可领'],
    wrongTip: '这叠是退票流程卡，旅客是赶去会展中心的，不需要退票，换一叠看看。',
  },
]

export function buildCardStacks(choices, correct) {
  return choices.map((label, idx) => {
    const theme = STACK_THEMES[idx] || STACK_THEMES[idx % STACK_THEMES.length]
    return {
      idx,
      label,
      isCorrect: idx === correct,
      ...theme,
    }
  })
}

// 环节 0 第二段：抽检 4 张样本卡，留用清晰新版、挑出过期或印歪的废卡。
export const SAMPLE_CARDS = [
  {
    id: 's1',
    serial: 'NO.014',
    version: '2025 秋季新版',
    headline: '福田站 → 会展中心',
    routeLine: '地铁 1 / 4 号线 · 1 站直达 D 口',
    walkNote: '南侧出站沿益田路向南 680 米',
    ok: true,
    defect: null,
    keepMsg: '版面清晰、线路准确，留用！',
    rejectMsg: '这张是清晰新版，不用挑出作废，留着给旅客吧。',
  },
  {
    id: 's2',
    serial: 'NO.015',
    version: '旧版 2023 · 已停用',
    headline: '福田站 → 会展中心',
    routeLine: '旧提示：B 口施工封闭（已过期）',
    walkNote: '边角折损 · 信息与现行出入口不符',
    ok: false,
    defect: 'outdated',
    keepMsg: '等等，这张印着「2023 旧版 · B 口封闭」，会误导旅客，得挑出来作废。',
    rejectMsg: '眼尖！旧版过期卡已经挑进废卡盒。',
  },
  {
    id: 's3',
    serial: 'NO.016',
    version: '2025 秋季新版',
    headline: '会展中心北门换乘',
    routeLine: '益田路口设有出行引导台',
    walkNote: '附中英文双语标识 · 印刷清晰',
    ok: true,
    defect: null,
    keepMsg: '信息完整，中英双语很清晰，留用！',
    rejectMsg: '这张印刷很工整，信息也没错，留着吧。',
  },
  {
    id: 's4',
    serial: 'NO.017',
    version: '油墨重影 · 错版',
    headline: '福田站 → 会展中心',
    routeLine: '套印错位 · 二维码模糊难扫',
    walkNote: '印刷歪斜，不适合发给来宾',
    ok: false,
    defect: 'smudge',
    keepMsg: '这张套印重影、字迹发虚，别发给旅客，挑进废卡盒吧。',
    rejectMsg: '挑出来了！错版卡已隔离，这批质量稳妥。',
  },
]

export function evaluateSampleDecision(card, action) {
  const pass = (action === 'keep' && card.ok) || (action === 'reject' && !card.ok)
  return {
    pass,
    message: action === 'keep' ? card.keepMsg : card.rejectMsg,
  }
}

export const PACK_STEPS = [
  { id: 'tie', title: '束带捆扎', detail: '把 35 张核验卡理齐扎紧', doneLabel: '已捆扎整齐' },
  { id: 'bag', title: '装入迎宾袋', detail: '放进蓝色防雨斜挎袋', doneLabel: '已装袋背好' },
  { id: 'greet', title: '递给首班旅客', detail: '给柜台前问路的旅客递 1 张', doneLabel: '旅客已致谢' },
]

// 环节 1：深南大道南侧人行道上的 4 位路人，只有戴工牌的陈工是交接对象。
export const STREET_PEOPLE = [
  {
    id: 'commuter',
    name: '戴耳机的上班族',
    role: '赶早班地铁',
    x: 16,
    isColleague: false,
    shirt: '#4c6385',
    accent: '#c9d7ea',
    prop: 'coffee',
    reply: '不好意思，我赶着去平安楼上开早会，不是引导台的。',
  },
  {
    id: 'rider',
    name: '外卖骑手',
    role: '看单等红灯',
    x: 39,
    isColleague: false,
    shirt: '#2a85e5',
    accent: '#ffd04b',
    prop: 'helmet',
    reply: '兄弟我送早餐单的！你要找的引导台同事就在前头遮阳棚那边，胸前挂着工牌呢。',
  },
  {
    id: 'colleague',
    name: '陈工 · 路口引导员',
    role: '胸前佩戴福田站工牌',
    x: 66,
    isColleague: true,
    shirt: '#0ea89d',
    accent: '#ffffff',
    prop: 'badge',
    reply: '嗨！我就是益田路口引导台的陈工，换乘卡送来啦？快到台前点一点。',
  },
  {
    id: 'tourist',
    name: '拎相机的游客',
    role: '翻看景点折页',
    x: 87,
    isColleague: false,
    shirt: '#d97a54',
    accent: '#ffe3b3',
    prop: 'map',
    reply: '请问市民广场是往东直走吗？我也正找戴工牌的工作人员问路呢。',
  },
]

// 环节 1 第三段：4 捆换乘卡逐捆移入托盘清点，总数 35 张。
export const COUNT_PACKETS = [
  { id: 'p1', label: '第 1 捆', qty: 10 },
  { id: 'p2', label: '第 2 捆', qty: 10 },
  { id: 'p3', label: '第 3 捆', qty: 10 },
  { id: 'p4', label: '余卡小扎', qty: 5 },
]

export const COUNT_OPTIONS = [30, 35, 40]

export function countedTotal(movedIds) {
  const set = movedIds instanceof Set ? movedIds : new Set(movedIds)
  return COUNT_PACKETS.reduce((sum, p) => sum + (set.has(p.id) ? p.qty : 0), 0)
}

export function expectedTotal() {
  return COUNT_PACKETS.reduce((sum, p) => sum + p.qty, 0)
}

export function isCountConfirmed(picked) {
  return picked === expectedTotal()
}

export function strokeLength(strokes) {
  let len = 0
  for (const pts of strokes || []) {
    for (let i = 1; i < pts.length; i++) {
      const dx = pts[i][0] - pts[i - 1][0]
      const dy = pts[i][1] - pts[i - 1][1]
      len += Math.hypot(dx, dy)
    }
  }
  return len
}

export function isSignatureReady(strokes, quickSigned) {
  return Boolean(quickSigned) || strokeLength(strokes) >= 24
}

export function buildStepSummary(index, mistakes) {
  const clean = mistakes === 0
  if (index === 0) {
    return {
      bonus: clean ? 8 : 0,
      perfect: clean,
      title: '换乘卡备齐 · 准备出发',
      note: clean
        ? '一次选中「会展中心换乘指南」，剔除 2 张废卡并零失误捆扎，首班旅客已顺利上路。'
        : '已备齐 35 张清晰的「会展中心换乘指南」并装袋，沿南侧人行道向东去益田路口交接。',
      stats: [
        { label: '备齐指南', value: '35 张' },
        { label: '剔除废卡', value: '2 张' },
        { label: '核验评价', value: clean ? '零失误' : '已复核' },
      ],
    }
  }
  return {
    bonus: clean ? 10 : 0,
    perfect: clean,
    title: '益田路口交接归档',
    note: clean
      ? '迅速找到戴工牌的陈工，35 张换乘卡当面清点无误并签字盖章，早高峰引导即刻运转！'
      : '35 张换乘卡已当面点清并由双方签字盖章归档，益田路口引导台顺利投入服务。',
    stats: [
      { label: '清点入账', value: '35 张' },
      { label: '交接凭证', value: '已签章' },
      { label: '交接评价', value: clean ? '满分效率' : '规范完成' },
    ],
  }
}
