// 城市脚本：运行时胶水（UI 唯一对接口）
//  面板状态 / 启停 / 校验 / 试运行 / 离线收益结算，全部走这里的 rt；useRT 给 React 订阅。
import { useSyncExternalStore } from 'react'
import { getState, set } from '../store'
import { parse } from './parser'
import { simulate } from './simenv'
import { createLiveDriver } from './liveenv'
import { createSession } from './session.js'
import { teleport } from './autopilot'

import { scopedKey } from '../life/profiles.js'
import { moneyChange } from '../life/economy.js'
const KEY = scopedKey('opensz-script-v1')
const clamp = (v, a, b) => Math.max(a, Math.min(b, v))

// ---- 响应式运行时状态（仿 store.js 的迷你发布订阅）----
let state = {
  script: '',
  running: false,
  paused: false,
  open: false,
  report: null,
  log: [],    // [{day,minute,text,level}] 上限 300
  errors: [], // [{line,msg}]
}
const listeners = new Set()
function setRT(patch) {
  state = { ...state, ...patch }
  listeners.forEach((f) => f())
}
const subscribe = (f) => { listeners.add(f); return () => listeners.delete(f) }
export function useRT() { return useSyncExternalStore(subscribe, () => state) }

// ---- 日志 ----
function pushLog(entry) {
  const s = getState()
  const line = { day: s.day, minute: Math.floor(s.minute), text: entry.text, level: entry.level || 'info' }
  const log = state.log.concat(line)
  if (log.length > 300) log.splice(0, log.length - 300)
  setRT({ log })
}

const snapNow = () => {
  const s = getState()
  return { money: s.money, satiety: s.satiety, stamina: s.stamina, mood: s.mood, minute: s.minute, day: s.day }
}

function validateInternal(text) {
  try {
    const ast = parse(text)
    return { errors: [], ast }
  } catch (err) {
    const line = (err && err.line) || 0
    const msg = (err && err.message) || String(err)
    return { errors: [{ line, msg }], ast: null }
  }
}

function settle(ast, gameMinutes, stillCurrent) {
  const report = simulate(ast, snapNow(), { gameMinutes })
  if (!stillCurrent()) return
  setRT({ report })
  // 落地模拟终态到真实 store（数值钳 0-100，时间进位规范化）
  const es = report.endState || {}
  const s = getState()
  const patch = {}
  if (es.money != null) Object.assign(patch, moneyChange(s, Math.max(0,Math.round(es.money))-s.money, '脚本离线净额'))
  if (es.satiety != null) patch.satiety = clamp(es.satiety, 0, 100)
  if (es.stamina != null) patch.stamina = clamp(es.stamina, 0, 100)
  if (es.mood != null) patch.mood = clamp(es.mood, 0, 100)
  if (es.minute != null) {
    let minute = es.minute
    let day = es.day != null ? es.day : s.day
    while (minute >= 1440) { minute -= 1440; day += 1 }
    patch.minute = minute
    patch.day = day
  } else if (es.day != null) {
    patch.day = es.day
  }
  if (Object.keys(patch).length) set(patch)
  if (Array.isArray(es.pos) && es.pos.length === 2) teleport(es.pos[0], es.pos[1])
}

const session = createSession({
  key: KEY,
  storage: {
    getItem: key => localStorage.getItem(key),
    setItem: (key, value) => localStorage.setItem(key, value),
    removeItem: key => localStorage.removeItem(key),
  },
  locks: globalThis.navigator?.locks,
  update: setRT,
  parse: code => validateInternal(code).ast,
  createDriver: (ast, hooks) => createLiveDriver(ast, { ...hooks, log: pushLog, snapNow }),
  log: text => pushLog({ text }),
  settle,
})
state.script = session.loadDraft()

// 面板关闭后仍须响应跨页控制。BFCache 恢复不会重新挂载 React。
if (typeof window !== 'undefined') {
  window.addEventListener('storage', session.storageChanged)
  window.addEventListener('pagehide', session.hide)
  window.addEventListener('pageshow', event => { if (event.persisted) session.boot() })
  window.addEventListener('focus', session.sync)
}

export const rt = {
  setScript(text) {
    setRT({ script: text })
    session.saveDraft(text)
  },
  getScript() { return state.script },

  openPanel() {
    if (!state.open && !state.draftError) session.refreshDraft()
    session.sync()
    setRT({ open: true })
  },
  closePanel() { setRT({ open: false }) },

  // 校验：能收集多少错就收集多少（parser 目前抛首个错，行号取自 err.line）
  validate(text) {
    const r = validateInternal(text)
    setRT({ errors: r.errors })
    return r
  },

  async start({ offline = false, script = state.script } = {}) {
    if (script !== state.script || !script.trim() || !rt.validate(script).ast) return false
    const started = await session.start(script, offline)
    if (started) pushLog({ text: '开始挂机' })
    return started
  },
  pause: (revision = state.revision) => session.pause(revision),
  resume: (revision = state.revision) => session.resume(revision),
  stop: (revision = state.revision) => session.stop(revision),

  // 试运行一天：从当前状态快速模拟 1440 游戏分钟，不进报告弹窗
  trial(text) {
    const { errors, ast } = validateInternal(text)
    setRT({ errors })
    if (!ast) return null
    try {
      return simulate(ast, snapNow(), { gameMinutes: 1440 })
    } catch (err) {
      pushLog({ level: 'problem', text: `试运行出错：${(err && err.message) || err}` })
      return null
    }
  },

  clearReport() { setRT({ report: null }) },

  bootOfflineCheck: session.boot,
}
