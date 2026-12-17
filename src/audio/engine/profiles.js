// 引擎声浪档案库。
// id 与车模型里的 sound 字段一致。每个档案同时承载两层信息：
// 1) EngineSound.js 运行时用的行为参数（rpm 范围、换挡断油、放炮概率、EV 行人提示音等）
// 2) tools/synth_engine.py 按 synth 参数生成 public/audio/engine/loops/ 下的
//    程序合成音档。详见 public/audio/engine/CREDITS.md。
//
// 采样布局：public/audio/engine/loops/<id>/
//   油车：<idx>_<on|off>.ogg —— idx 是 revHz 的下标，on=开油门，off=收油门
//   电车：run_<idx>.ogg（不分油门）+ avas.ogg（低速行人提示音）
//   pops/ 下放炮声 pop1..3.ogg 全档案共用一组加载即可（按 aggression 选子集）。

const R = (rpm, redline) => ({ idle: rpm, redline })

export const ENGINE_PROFILES = {
  // 本田 L15 四缸 + Spoon 全段排气：高转尖啸，VTEC 介入后明显变凶。玩家最在意的一台。
  'fit-spoon': {
    kind: 'ice',
    label: '本田 L15 + Spoon 全段',
    cylinders: 4,
    layout: 'inline4',
    rpm: R(900, 7200),
    vtec: { rpm: 5200 },
    gain: 1.0,
    pitchBend: 0.5,
    revHz: [900, 2400, 4200, 6600],
    volByBand: [0.55, 0.8, 1.0, 1.05],
    shift: { time: 0.12, drop: 0.14, cutMs: 90 },
    pops: { aggression: 0.75, minRpm: 2600, burst: [2, 5], gain: 0.8, chance: 0.5 },
    // 高转层：进气管短促 + Spoon 排气共振；jitter 为点火间隔随机微扰比例(1~3%)
    highRpm: {
      gain: 0.82, resonance: 1.15, whistle: 1.7, airflow: 1.25, jitter: 0.022,
      harmonics: [0.34, 0.24, 0.16], whistleHz: [2200, 5400], airflowHz: [900, 3400],
    },
    // 四缸收油：密集回火噼啪 + 咕噜爆裂
    coast: {
      gain: 0.95, gurgleHz: [230, 760], crackleGapMs: [20, 48],
      popPitch: [0.95, 1.25], continuous: false,
    },
    loopDir: 'fit-spoon',
    synth: {
      cylinders: 4, cycle: 4, even: true, order: 2,
      pulseSharp: 0.75, attackExp: 22, decayExp: 5.5,
      harmonicTilt: -5, metallic: 0.55, rasp: 0.85, raspHz: [1800, 4200],
      filterHz: [650, 5200], filterHzByBand: [[420, 1900], [520, 2600], [640, 3800], [760, 5200]],
      driveOn: 2.4, driveOff: 1.6, noiseMix: 0.22, noiseHpHz: 900,
      lobeScatter: 0.06, vtecBoost: 1.35,
      pops: { shape: 'sharp', lenMs: [120, 300], gapsMs: [35, 90] },
    },
  },

  // 保时捷 992 GT3：4.0 自吸水平对置六缸 + Arrow 短炮直通，9000 转。
  // 比原厂更尖更炸：高频上限拉高、失真加重，收油放炮明显（aggression/chance 上调）。
  'gt3-arrow': {
    kind: 'ice',
    label: '992 GT3 4.0 + Arrow 短炮直通',
    cylinders: 6,
    layout: 'flat6',
    rpm: R(850, 9000),
    gain: 1.0,
    pitchBend: 0.5,
    revHz: [850, 3000, 5600, 8600],
    volByBand: [0.55, 0.8, 1.0, 1.1],
    shift: { time: 0.1, drop: 0.12, cutMs: 80 },
    pops: { aggression: 0.9, minRpm: 3000, burst: [3, 6], gain: 0.85, chance: 0.6 },
    highRpm: {
      gain: 1.0, resonance: 1.1, whistle: 1.0, airflow: 0.9, jitter: 0.018,
      harmonics: [0.34, 0.24, 0.16], whistleHz: [2400, 5800], airflowHz: [1000, 3800],
    },
    coast: {
      gain: 1.05, gurgleHz: [190, 620], crackleGapMs: [32, 75],
      popPitch: [0.85, 1.15], continuous: false,
    },
    loopDir: 'gt3-arrow',
    synth: {
      cylinders: 6, cycle: 4, even: true, order: 3,
      pulseSharp: 0.75, attackExp: 22, decayExp: 5.5,
      harmonicTilt: -3, metallic: 0.8, rasp: 0.7, raspHz: [2800, 7000],
      filterHz: [750, 7200], filterHzByBand: [[480, 2400], [600, 3600], [740, 5400], [880, 7200]],
      driveOn: 2.8, driveOff: 2.0, noiseMix: 0.2, noiseHpHz: 1200,
      lobeScatter: 0.05,
      pops: { shape: 'sharp', lenMs: [90, 240], gapsMs: [30, 85] },
    },
  },

  // 964 风冷水平对置六缸：机械感强、风冷风扇噪声底色、声线粗粝。
  '964-flat6': {
    kind: 'ice',
    label: '964 风冷水平对置六缸',
    cylinders: 6,
    layout: 'flat6',
    rpm: R(900, 6600),
    gain: 1.0,
    pitchBend: 0.5,
    revHz: [900, 2400, 4200, 6200],
    volByBand: [0.6, 0.8, 1.0, 1.05],
    shift: { time: 0.16, drop: 0.16, cutMs: 110 },
    pops: { aggression: 0.5, minRpm: 2800, burst: [1, 4], gain: 0.65, chance: 0.35 },
    highRpm: {
      gain: 0.9, resonance: 1.0, whistle: 0.6, airflow: 1.0, jitter: 0.025,
      harmonics: [0.3, 0.22, 0.15], whistleHz: [1900, 4300], airflowHz: [800, 3000],
    },
    coast: {
      gain: 0.75, gurgleHz: [170, 540], crackleGapMs: [50, 115],
      popPitch: [0.78, 1.05], continuous: false,
    },
    loopDir: '964-flat6',
    synth: {
      cylinders: 6, cycle: 4, even: true, order: 3,
      pulseSharp: 0.5, attackExp: 14, decayExp: 4.5,
      harmonicTilt: -6, metallic: 0.8, rasp: 0.35, raspHz: [1200, 3000],
      fanNoise: 0.3,
      filterHz: [500, 4200], filterHzByBand: [[380, 1700], [450, 2400], [540, 3300], [620, 4200]],
      driveOn: 2.6, driveOff: 1.8, noiseMix: 0.26, noiseHpHz: 700,
      lobeScatter: 0.12,
      pops: { shape: 'hollow', lenMs: [130, 320], gapsMs: [45, 110] },
    },
  },

  // BMW S55 直六双涡轮：涡轮压制高频、中低频浑厚，放炮多是招牌。
  'm4-f82': {
    kind: 'ice',
    label: 'BMW S55 直六双涡轮',
    cylinders: 6,
    layout: 'inline6',
    rpm: R(750, 7600),
    gain: 1.0,
    pitchBend: 0.5,
    revHz: [750, 2500, 4600, 7000],
    volByBand: [0.6, 0.85, 1.0, 1.05],
    shift: { time: 0.1, drop: 0.13, cutMs: 70 },
    pops: { aggression: 1.0, minRpm: 3000, burst: [3, 7], gain: 1.0, chance: 0.65 },
    highRpm: {
      gain: 0.95, resonance: 0.95, whistle: 0.8, airflow: 1.1, jitter: 0.018,
      harmonics: [0.3, 0.22, 0.15], whistleHz: [2100, 4800], airflowHz: [1000, 3600],
    },
    coast: {
      gain: 1.5, gurgleHz: [180, 580], crackleGapMs: [28, 70],
      popPitch: [0.7, 0.95], continuous: false,
    },
    loopDir: 'm4-f82',
    synth: {
      cylinders: 6, cycle: 4, even: true, order: 3,
      pulseSharp: 0.6, attackExp: 16, decayExp: 5.0,
      harmonicTilt: -8, metallic: 0.3, rasp: 0.5, raspHz: [1400, 3400],
      turboHiss: 0.35,
      filterHz: [420, 3400], filterHzByBand: [[330, 1500], [400, 2100], [480, 2900], [560, 3600]],
      driveOn: 2.8, driveOff: 2.0, noiseMix: 0.24, noiseHpHz: 600,
      lobeScatter: 0.07,
      pops: { shape: 'boom', lenMs: [150, 380], gapsMs: [30, 80] },
    },
  },

  // 兰博基尼 Aventador SVJ：6.5 V12 自吸，点火密、声线连贯的撕裂感尖啸。
  'svj': {
    kind: 'ice',
    label: '兰博基尼 6.5 V12 自吸',
    cylinders: 12,
    layout: 'v12',
    rpm: R(850, 8700),
    gain: 1.0,
    pitchBend: 0.5,
    revHz: [850, 3000, 5500, 8300],
    volByBand: [0.6, 0.85, 1.0, 1.15],
    shift: { time: 0.09, drop: 0.12, cutMs: 70 },
    pops: { aggression: 0.8, minRpm: 3600, burst: [2, 5], gain: 0.9, chance: 0.5 },
    highRpm: {
      gain: 1.1, resonance: 1.15, whistle: 0.95, airflow: 0.9, jitter: 0.015,
      harmonics: [0.38, 0.28, 0.19], whistleHz: [2300, 5600], airflowHz: [1000, 3600],
    },
    // V12 收油：更低沉连续，低频轰鸣为主，不爱高频噼啪机枪
    coast: {
      gain: 1.05, gurgleHz: [110, 340], crackleGapMs: [70, 160],
      popPitch: [0.48, 0.7], continuous: true, rumbleGain: 2.1, rumbleHz: 110,
    },
    loopDir: 'svj',
    synth: {
      cylinders: 12, cycle: 4, even: true, order: 6,
      pulseSharp: 0.7, attackExp: 20, decayExp: 5.5,
      harmonicTilt: -5, metallic: 0.5, rasp: 0.75, raspHz: [2000, 5500],
      filterHz: [600, 5800], filterHzByBand: [[420, 2000], [520, 3000], [640, 4400], [760, 5800]],
      driveOn: 2.5, driveOff: 1.7, noiseMix: 0.2, noiseHpHz: 1000,
      lobeScatter: 0.05,
      pops: { shape: 'sharp', lenMs: [110, 280], gapsMs: [35, 85] },
    },
  },

  // Revuelto 只合成混动系统的 6.5 L V12 声部。最高采样点取原厂峰值
  // 功率转速 9250 rpm。怠速、各频段及换挡包络为游戏调音参数。
  'revuelto': {
    kind: 'ice',
    label: 'Revuelto 6.5 V12 混动 · 内燃机',
    cylinders: 12,
    layout: 'v12',
    rpm: R(900, 9500),
    gain: 0.96,
    pitchBend: 0.65,
    revHz: [900, 2050, 4400, 9250],
    volByBand: [0.55, 0.78, 0.98, 1.08],
    shift: { time: 0.075, drop: 0.10, cutMs: 55 },
    pops: { aggression: 0.5, minRpm: 4300, burst: [1, 3], gain: 0.66, chance: 0.34 },
    highRpm: {
      gain: 1.02, resonance: 1.16, whistle: 0.84, airflow: 0.88, jitter: 0.012,
      harmonics: [0.42, 0.26, 0.14], whistleHz: [2550, 6150], airflowHz: [1250, 4300],
    },
    coast: {
      gain: 0.93, gurgleHz: [135, 390], crackleGapMs: [95, 185],
      popPitch: [0.56, 0.76], continuous: true, rumbleGain: 1.65, rumbleHz: 120,
    },
    loopDir: 'revuelto',
    synth: {
      cylinders: 12, cycle: 4, even: true, order: 6,
      pulseSharp: 0.77, attackExp: 22, decayExp: 5.8,
      harmonicTilt: -4.6, metallic: 0.63, rasp: 0.52, raspHz: [2450, 6200],
      filterHz: [560, 6600], filterHzByBand: [[320, 1800], [410, 2700], [530, 4250], [710, 6600]],
      driveOn: 2.24, driveOff: 1.5, noiseMix: 0.16, noiseHpHz: 1220,
      lobeScatter: 0.035,
      pops: { shape: 'dry', lenMs: [80, 205], gapsMs: [60, 118] },
    },
  },

  // 路特斯 Emira：丰田 2GR-FE 3.5 V6 + 机械增压，带一点机增啸叫。
  'emira-v6': {
    kind: 'ice',
    label: '丰田 2GR V6 机械增压',
    cylinders: 6,
    layout: 'v6',
    rpm: R(750, 6800),
    gain: 1.0,
    pitchBend: 0.5,
    revHz: [750, 2400, 4400, 6600],
    volByBand: [0.55, 0.8, 1.0, 1.05],
    shift: { time: 0.12, drop: 0.14, cutMs: 90 },
    pops: { aggression: 0.45, minRpm: 3200, burst: [1, 3], gain: 0.55, chance: 0.3 },
    highRpm: {
      gain: 0.95, resonance: 0.95, whistle: 0.85, airflow: 0.95, jitter: 0.02,
      harmonics: [0.32, 0.23, 0.15], whistleHz: [2200, 5000], airflowHz: [900, 3300],
    },
    coast: {
      gain: 0.75, gurgleHz: [180, 580], crackleGapMs: [45, 105],
      popPitch: [0.75, 1.0], continuous: false,
    },
    loopDir: 'emira-v6',
    synth: {
      cylinders: 6, cycle: 4, even: true, order: 3,
      pulseSharp: 0.55, attackExp: 16, decayExp: 5.0,
      harmonicTilt: -6, metallic: 0.4, rasp: 0.45, raspHz: [1600, 4000],
      superchargerWhine: 0.5,
      filterHz: [500, 4200], filterHzByBand: [[380, 1700], [460, 2500], [560, 3400], [640, 4400]],
      driveOn: 2.3, driveOff: 1.6, noiseMix: 0.2, noiseHpHz: 800,
      lobeScatter: 0.08,
      pops: { shape: 'dry', lenMs: [100, 240], gapsMs: [45, 100] },
    },
  },

  // 雅马哈 YZF-R1M：998cc 横置四缸十字曲轴（不等间隔点火）+ 天蝎全段。摩托，转速高。
  'r1m-akra': {
    kind: 'ice',
    label: '雅马哈 R1M 十字曲轴 + 天蝎',
    cylinders: 4,
    layout: 'crossplane4',
    rpm: R(1400, 14500),
    gain: 0.9,
    pitchBend: 0.5,
    revHz: [1400, 5000, 9500, 13800],
    volByBand: [0.5, 0.8, 1.0, 1.1],
    shift: { time: 0.07, drop: 0.1, cutMs: 50 },
    pops: { aggression: 0.7, minRpm: 5000, burst: [2, 5], gain: 0.75, chance: 0.5 },
    highRpm: {
      gain: 1.05, resonance: 1.15, whistle: 1.5, airflow: 1.25, jitter: 0.025,
      harmonics: [0.38, 0.28, 0.19], whistleHz: [2800, 6600], airflowHz: [1400, 4600],
    },
    coast: {
      gain: 1.05, gurgleHz: [260, 820], crackleGapMs: [16, 42],
      popPitch: [1.05, 1.35], continuous: false,
    },
    loopDir: 'r1m-akra',
    synth: {
      cylinders: 4, cycle: 4, even: false, order: 2,
      crossplane: true, // 270-180-90-180 不等间隔点火
      pulseSharp: 0.8, attackExp: 24, decayExp: 6.0,
      harmonicTilt: -4, metallic: 0.6, rasp: 0.8, raspHz: [2500, 6500],
      filterHz: [700, 6800], filterHzByBand: [[500, 2400], [620, 3800], [760, 5400], [880, 6800]],
      driveOn: 2.2, driveOff: 1.5, noiseMix: 0.18, noiseHpHz: 1300,
      lobeScatter: 0.05,
      pops: { shape: 'sharp', lenMs: [90, 220], gapsMs: [30, 75] },
    },
  },

  // 宝马 S1000RR：999cc 直四跑车（等间隔）+ 天蝎全段。比 R1 更密、更尖。
  's1000rr-akra': {
    kind: 'ice',
    label: '宝马 S1000RR 直四 + 天蝎',
    cylinders: 4,
    layout: 'inline4',
    rpm: R(1300, 14600),
    gain: 0.9,
    pitchBend: 0.5,
    revHz: [1300, 5200, 9800, 14000],
    volByBand: [0.5, 0.8, 1.0, 1.1],
    shift: { time: 0.06, drop: 0.1, cutMs: 45 },
    pops: { aggression: 0.65, minRpm: 5200, burst: [2, 5], gain: 0.7, chance: 0.45 },
    highRpm: {
      gain: 1.1, resonance: 1.15, whistle: 1.25, airflow: 1.05, jitter: 0.022,
      harmonics: [0.38, 0.28, 0.19], whistleHz: [2900, 6800], airflowHz: [1500, 4800],
    },
    coast: {
      gain: 1.05, gurgleHz: [270, 840], crackleGapMs: [14, 38],
      popPitch: [1.05, 1.4], continuous: false,
    },
    loopDir: 's1000rr-akra',
    synth: {
      cylinders: 4, cycle: 4, even: true, order: 2,
      pulseSharp: 0.85, attackExp: 26, decayExp: 6.5,
      harmonicTilt: -3, metallic: 0.65, rasp: 0.9, raspHz: [3000, 7500],
      filterHz: [750, 7500], filterHzByBand: [[520, 2600], [660, 4200], [800, 6000], [920, 7500]],
      driveOn: 2.1, driveOff: 1.4, noiseMix: 0.16, noiseHpHz: 1500,
      lobeScatter: 0.04,
      pops: { shape: 'sharp', lenMs: [80, 200], gapsMs: [28, 70] },
    },
  },

  // 雅马哈 YZF-R6：599cc 直四，16000+ 转红线，小排量高转极致尖啸 + 天蝎全段。
  'r6-akra': {
    kind: 'ice',
    label: '雅马哈 R6 600cc 直四 + 天蝎',
    cylinders: 4,
    layout: 'inline4',
    rpm: R(1500, 16500),
    gain: 0.85,
    pitchBend: 0.5,
    revHz: [1500, 6000, 11500, 15800],
    volByBand: [0.45, 0.75, 1.0, 1.15],
    shift: { time: 0.06, drop: 0.09, cutMs: 40 },
    pops: { aggression: 0.6, minRpm: 6000, burst: [2, 4], gain: 0.65, chance: 0.45 },
    highRpm: {
      gain: 1.15, resonance: 1.15, whistle: 1.3, airflow: 1.1, jitter: 0.024,
      harmonics: [0.4, 0.29, 0.2], whistleHz: [3100, 7000], airflowHz: [1600, 5000],
    },
    coast: {
      gain: 1.05, gurgleHz: [280, 860], crackleGapMs: [13, 36],
      popPitch: [1.1, 1.45], continuous: false,
    },
    loopDir: 'r6-akra',
    synth: {
      cylinders: 4, cycle: 4, even: true, order: 2,
      pulseSharp: 0.9, attackExp: 28, decayExp: 7.0,
      harmonicTilt: -2, metallic: 0.7, rasp: 0.95, raspHz: [3500, 8500],
      filterHz: [800, 8500], filterHzByBand: [[560, 2800], [700, 4600], [860, 6600], [980, 8500]],
      driveOn: 2.0, driveOff: 1.4, noiseMix: 0.15, noiseHpHz: 1700,
      lobeScatter: 0.04,
      pops: { shape: 'sharp', lenMs: [70, 180], gapsMs: [25, 65] },
    },
  },

  // 特斯拉 Model Y：电机啸叫 + 低速行人提示音（AVAS）。
  'modely-ev': {
    kind: 'ev',
    label: '特斯拉 Model Y 电机',
    rpm: R(0, 15000),
    gain: 0.8,
    pitchBend: 0.5,
    revHz: [5000, 11000],
    avas: { maxSpeed: 30, gain: 0.5 },
    loopDir: 'modely-ev',
    synth: {
      ev: true, whineOrder: 12, whineTilt: -9, carrier: 0.5, hiss: 0.12,
      filterHz: [900, 7500],
    },
  },

  // 路特斯 Evija：四电机 hypercar，啸叫更尖更响，带未来感。
  'evija-ev': {
    kind: 'ev',
    label: '路特斯 Evija 四电机',
    rpm: R(0, 17000),
    gain: 0.9,
    pitchBend: 0.5,
    revHz: [6000, 12500],
    avas: { maxSpeed: 30, gain: 0.55 },
    loopDir: 'evija-ev',
    synth: {
      ev: true, whineOrder: 16, whineTilt: -7, carrier: 0.7, hiss: 0.1,
      filterHz: [1100, 9000],
    },
  },
}

export function getEngineProfile(id) {
  return ENGINE_PROFILES[id] || null
}
