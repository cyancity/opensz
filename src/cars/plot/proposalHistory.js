import { ASSETS, layoutIssue, restoreLife } from '../../sz3/life/economy.js'
import { approvedLayout, proposalLayout, sameLayout } from './proposal.js'

// 此模块不写游戏存档。采用和撤回都必须经过原有的 build 交易。
// 只在当前角色名下保留一对四格布局，避免用完整快照回滚余额、车辆和委托。
const fingerprint = s => JSON.stringify([
  proposalLayout(s.layout), s.xp, s.money, s.carId ?? null,
  ASSETS.filter(a => s.owned[a.id] === 1).map(a => a.id),
])
const outdated = '本机存档已有变化，请刷新后重新比较'

export function createProposalDesk({ storage, saveKey, undoKey, getState, act }) {
  let volatile = null, unavailable = false, oldDisk

  function storedFingerprint() {
    let raw
    try { raw = storage().getItem(saveKey) } catch { return undefined }
    if (raw == null) return null
    try {
      const data = JSON.parse(raw)
      return fingerprint({ ...restoreLife(data), money: data.money })
    } catch { return false }
  }

  function previous() {
    if (unavailable) return volatile
    try {
      const data = JSON.parse(storage().getItem(undoKey) || 'null')
      if (data?.v !== 1) return null
      const before = proposalLayout(data.before), after = proposalLayout(data.after)
      return sameLayout(before, after) ? null : { v: 1, before, after }
    } catch { return null }
  }

  function remember(value, memoryOnly = false) {
    volatile = value
    unavailable = memoryOnly
    try {
      if (value && !memoryOnly) storage().setItem(undoKey, JSON.stringify(value))
      else storage().removeItem(undoKey)
    } catch { unavailable = true }
  }

  function guard(s) {
    const disk = storedFingerprint()
    // 禁用存储时，仍可用当前页。能读取但发生了别处改动时绝不覆盖。
    if (disk === undefined || (s.saveError && (disk === oldDisk || disk === null))) return disk
    if (disk !== fingerprint(s)) throw Error(outdated)
    return disk
  }

  function write(s, layout, record) {
    const reason = layoutIssue(s, layout)
    if (reason) throw Error(reason)
    const saved = guard(s)
    if (!act({ type: 'build', layout })) throw Error('未能应用这份布局，请重新比较')
    const current = getState()
    const disk = storedFingerprint()
    const savedGame = disk === fingerprint(current)
    oldDisk = savedGame ? undefined : saved
    remember(record, !savedGame)
    return { memoryOnly: !savedGame || unavailable }
  }

  function apply(plan, selected) {
    const s = getState()
    const after = approvedLayout(s, plan, selected)
    const before = proposalLayout(s.layout)
    return write(s, after, { v: 1, before, after })
  }

  function undo(expected) {
    const s = getState(), latest = previous()
    if (!latest || !expected || !sameLayout(expected.before, latest.before) ||
        !sameLayout(expected.after, latest.after) || !sameLayout(s.layout, latest.after))
      throw Error('布局又改过了，不能覆盖新改动')
    return write(s, latest.before, null)
  }

  // 玩家主动在编辑器里二次改建时，即使稍后又摆成相同布局，也不能撤回旧建议。
  function edited(before) {
    if (sameLayout(getState().layout, before)) return
    const latest = previous()
    if (latest && sameLayout(latest.after, before)) remember(null)
  }

  return { previous, apply, undo, edited, get memoryOnly() { return unavailable } }
}
