import { getState, set, saveNow, syncLaw, toast } from '../store.js'
import { moneyChange } from '../life/economy.js'
import { assessOffense, nextDecayAt, reasonText, restoreLaw } from './law.js'

// 两类降级与驾照恢复共用一个计时器。换档或收到新事件后，旧计时器不能覆盖新记录。
export function scheduleDecay(law) {
  const next = nextDecayAt(law)
  if (!Number.isFinite(next)) return
  const delay = Math.max(0, next - Date.now())
  const timer = setTimeout(() => {
    const current = getState()
    if (current.law === law) set({ law: restoreLaw(current) })
  }, delay)
  return () => clearTimeout(timer)
}

// 传感器负责区分车道与步行区。额外合并六秒内反复擦过边界的同类事件。
// 非执法时段的提醒不能吞掉下一次执法时段的独立罚单。
const lastContact = new Map()
const REMINDER_GAP = 6000

export function recordOffense(kind, details = {}) {
  syncLaw()
  const state = getState()
  const now = Date.now()
  const result = assessOffense(state, kind, details, now)
  if (!result) return null
  const { law, fine, message, reminder } = result
  const contact = reminder || (kind === 'sidewalk' ? 'sidewalk-fine' : null)
  if (contact) {
    const elapsed = now - lastContact.get(contact)
    lastContact.set(contact, now)
    if (elapsed >= 0 && elapsed < REMINDER_GAP) return null
  }
  if (law) {
    // 钱包变更会触发同步保存，和处罚同一次写入。纯警告或锁定也须立即落盘。
    if (fine) {
      set({ law, ...moneyChange(state, -fine, '游戏罚款 · ' + reasonText(kind)) })
    } else {
      set({ law })
      saveNow()
    }
  }
  toast(message)
  return result
}
