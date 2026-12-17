// 游戏内模拟。时段跟游戏时钟走，限制和递减只用真实时间（毫秒）。
const HOURS = { weekdays: 5, start: 8 * 60, end: 19 * 60 }
const MINUTE = 60_000
export const DECAY_MS = 24 * 60 * MINUTE
const LOCK_MINUTES = [0, 0, 0, 5, 15, 30, 60]
export const HISTORY_LIMIT = 40
export const MAX_POINTS = 12
export const FINE_POINTS = 1
export const LOCK_POINTS = 3
const FINE_LIMIT = 200
export const SIDEWALK_FINE = 20
const REASONS = {
  pedestrian: '撞到行人',
  flee: '撞人后逃逸',
  red: '闯红灯',
  wrongWay: '逆行',
  speeding: '超速',
  sidewalk: '驶入步行区',
  tree: '撞到树木',
  facility: '撞到公共设施',
  drift: '在人群附近漂移',
  repeatedCrash: '反复撞车',
}

export function strictHours(state) {
  const { day, minute } = state ?? {}
  return Number.isSafeInteger(day) && day > 0 && (day - 1) % 7 < HOURS.weekdays
    && Number.isFinite(minute) && minute >= HOURS.start && minute < HOURS.end
}

const known = kind => typeof kind === 'string' && Object.hasOwn(REASONS, kind)
const natural = n => Number.isSafeInteger(n) && n >= 0
export const isPedestrianOffense = kind => kind === 'pedestrian' || kind === 'flee'
const weight = kind => kind === 'flee' ? 2 : 1
const lockMinutes = count => LOCK_MINUTES[Math.min(count, LOCK_MINUTES.length - 1)]

// 开发期先关掉撞人停驾。正式上线前把 DRIVE_LOCK_IN_BUILD 改回 true；
// 开发包里想临时体验停驾，在地址栏加 ?lock=1。Node 单测没有 import.meta.env，
// 停驾照常生效，原有断言不受影响。
const DRIVE_LOCK_IN_BUILD = false
export function driveLockEnabled() {
  if (!import.meta.env || DRIVE_LOCK_IN_BUILD) return true
  return typeof location !== 'undefined' && /[?&]lock=1(?:&|$)/.test(location.search || '')
}

// 仅用于驾驶与上车判断。下车、步行和步行导航不受影响。
export function isRestricted(state, now = Date.now()) {
  if (!driveLockEnabled()) return false
  const law = state?.law
  if (!isPedestrianOffense(law?.reason) || !natural(law.lockedUntil) || law.lockedUntil <= now) return false
  if (!natural(law.ordinaryCount) && law.history?.length) {
    return restoreLaw(state, now).lockedUntil > now
  }
  return true
}

// 仅保存白名单标量。旧明细没有扣分字段，不能按现行规则反推。
function historyEntry(entry) {
  if (!known(entry?.kind) || !natural(entry.at) || !natural(entry.count) || !entry.count) return null
  const { kind, at, count, day, minute, fine } = entry
  const result = {
    kind, at, count,
    day: natural(day) ? day : 0,
    minute: Number.isFinite(minute) && minute >= 0 && minute < 1440 ? Math.floor(minute) : 0,
    fine: natural(fine) ? Math.min(fine, FINE_LIMIT) : 0,
    lockMinutes: isPedestrianOffense(kind) ? lockMinutes(count) : 0,
  }
  for (const key of ['speedKmh', 'limitKmh']) {
    if (Number.isFinite(entry[key]) && entry[key] >= 0) result[key] = Math.round(entry[key])
  }
  if (natural(entry.deducted)) {
    const max = result.lockMinutes ? LOCK_POINTS : result.fine ? FINE_POINTS : 0
    result.deducted = Math.min(entry.deducted, max)
  }
  return result
}

function decay(count, decayFrom, now) {
  count = natural(count) ? count : 0
  decayFrom = natural(decayFrom) ? Math.min(now, decayFrom) : now
  const days = Math.floor((now - decayFrom) / DECAY_MS)
  count = Math.max(0, count - days)
  return { count, decayFrom: count ? decayFrom + days * DECAY_MS : 0 }
}

// 分数只用于展示。独立恢复已扣分，避免历史截断、换档或次数降级改变余额。
function restoreLicense(saved, now) {
  if (!natural(saved?.points) || saved.points > MAX_POINTS || !natural(saved.recoverFrom)) {
    return { points: MAX_POINTS, recoverFrom: 0 }
  }
  const debt = decay(MAX_POINTS - saved.points, saved.recoverFrom, now)
  return { points: MAX_POINTS - debt.count, recoverFrom: debt.decayFrom }
}

export function nextDecayAt(law) {
  const from = Math.min(
    law?.count ? law.decayFrom : Infinity,
    law?.ordinaryCount ? law.ordinaryDecayFrom : Infinity,
    law?.license?.points < MAX_POINTS ? law.license.recoverFrom : Infinity,
  )
  return from + DECAY_MS
}

// 旧档只有混合次数。按可核实的历史从早到晚重放，两类各自递减，不重扣旧罚金。
function migrate(history, now) {
  const hits = { count: 0 }, ordinary = { count: 0 }
  for (let i = history.length - 1; i >= 0; i--) {
    const entry = history[i]
    // 树木提醒与步行区单次罚单都不计入两个阶梯。旧档不补罚。
    if (entry.kind === 'tree' || entry.kind === 'sidewalk') continue
    const track = isPedestrianOffense(entry.kind) ? hits : ordinary
    const at = Math.min(now, entry.at)
    track.count = decay(track.count, track.decayFrom, at).count + weight(entry.kind)
    track.decayFrom = at
    entry.count = track.count
    entry.lockMinutes = track === hits ? lockMinutes(track.count) : 0
  }
  return { ...hits, ordinaryCount: ordinary.count, ordinaryDecayFrom: ordinary.decayFrom }
}

// 入参为完整存档。逐个扣除完整的 24 小时，刷新不重置不足一天的余量。
export function restoreLaw(raw, now = Date.now()) {
  const saved = raw?.law
  const history = Array.isArray(saved?.history)
    ? saved.history.slice(0, HISTORY_LIMIT).map(historyEntry).filter(Boolean) : []
  const legacy = !natural(saved?.ordinaryCount)
  const tracks = legacy ? migrate(history, now) : saved
  const hits = decay(tracks.count, tracks.decayFrom, now)
  const ordinary = decay(tracks.ordinaryCount, tracks.ordinaryDecayFrom, now)
  // 老档可能由普通违规把第一次撞人推到第三级。已有历史时一并校正。
  const valid = isPedestrianOffense(saved?.reason) && natural(saved.lockedUntil) && saved.lockedUntil > now
    && (!legacy || !history.length || tracks.count >= 3)
  const lockedUntil = valid ? Math.min(saved.lockedUntil, now + lockMinutes(6) * MINUTE) : 0
  return {
    ...hits, ordinaryCount: ordinary.count, ordinaryDecayFrom: ordinary.decayFrom,
    license: restoreLicense(saved?.license, now),
    lockedUntil, reason: lockedUntil ? saved.reason : null, history,
  }
}

// 同角色多页各有自己的时钟。先按同一时刻递减，再选一份完整记录，
// 不拼接重复事件，也不让旧页的高次数抵消已经发生的递减。
export function mergeLaw(current, raw, now = Date.now()) {
  const elapsed = !Array.isArray(current?.history) || !natural(current.ordinaryCount)
    || (current.lockedUntil && !isRestricted({ law: current }, now))
    || !current.license || now >= nextDecayAt(current)
  const local = elapsed ? restoreLaw({ law: current }, now) : current
  if (!raw?.law) return local
  const other = restoreLaw(raw, now)
  if (other.lockedUntil !== local.lockedUntil) {
    return other.lockedUntil > local.lockedUntil ? other : local
  }
  const event = law => Math.min(now, law.history[0]?.at ?? Math.max(law.decayFrom, law.ordinaryDecayFrom))
  const newer = event(other) - event(local)
  // 同一毫秒可能连续记分。相同状态沿用对象，以免重置已挂载的递减定时器。
  return (newer || other.count - local.count || other.ordinaryCount - local.ordinaryCount
    || other.history.length - local.history.length) > 0
    ? other : local
}

export function reasonText(kind) {
  return known(kind) ? REASONS[kind] : '交通违规'
}

// 上游已判定并去重，每次调用对应一个独立事件。逃逸只留一条记录，加升一级。
export function assessOffense(state, kind, details = {}, now = Date.now()) {
  if (kind === 'facility' && details?.kind === 'tree') kind = 'tree'
  if (!known(kind)) return null
  const label = reasonText(kind)
  if (kind === 'tree') return { message: label + ' · 仅提醒，请注意避让', reminder: kind }
  const hit = isPedestrianOffense(kind)
  const sidewalk = kind === 'sidewalk'
  if (sidewalk && details?.blocked) {
    return { message: '步行区前有站台 · 仅提醒，请避让行人', reminder: kind }
  }
  if (!hit && !strictHours(state)) {
    if (sidewalk) return { message: label + ' · 非执法时段，请避让行人（仅提醒）', reminder: kind }
    return { message: label + ' · 非执法时段，仅提醒' }
  }
  const previous = restoreLaw(state, now)
  const prior = hit ? previous.count : previous.ordinaryCount
  const count = sidewalk ? 1 : Math.min(Number.MAX_SAFE_INTEGER, prior + weight(kind))
  const balance = natural(state.money) ? state.money : 0
  const gradedFine = hit ? count === 2 : count >= 2
  const fine = sidewalk ? Math.min(balance, SIDEWALK_FINE)
    : gradedFine ? Math.min(balance, FINE_LIMIT, Math.max(50, Math.round(balance / 10))) : 0
  const entry = historyEntry({
    kind, at: now, count, fine, day: state.day, minute: state.minute,
    speedKmh: details?.speedKmh, limitKmh: sidewalk ? undefined : details?.limitKmh,
  })
  const lockOff = !driveLockEnabled()
  if (lockOff) entry.lockMinutes = 0
  const duration = entry.lockMinutes
  const law = {
    ...previous,
    history: [entry, ...previous.history.slice(0, HISTORY_LIMIT - 1)],
  }
  if (hit) {
    law.count = count
    law.decayFrom = now
  } else if (!sidewalk) {
    law.ordinaryCount = count
    law.ordinaryDecayFrom = now
  }
  const suspended = duration > 0 && now + duration * MINUTE > law.lockedUntil
  if (suspended) {
    law.lockedUntil = now + duration * MINUTE
    law.reason = kind
  }
  // 以实际扣款或新增停驾时间为准。警告、余额不足未扣款不打断恢复。
  const cost = suspended ? LOCK_POINTS : fine ? FINE_POINTS : 0
  entry.deducted = Math.min(cost, previous.license.points)
  if (cost) law.license = { points: previous.license.points - entry.deducted, recoverFrom: now }
  const action = !sidewalk && count === 1 ? '警告，请注意安全'
    : duration ? '暂停驾驶 ' + duration + ' 分钟'
    : fine ? '罚款 ¥' + fine
    : lockOff && hit ? '开发期不停驾，请注意避让' : '余额为零，未扣款'
  const message = label + (kind === 'flee' ? '（加重）' : '') + ' · ' + action + (sidewalk ? '，请避让行人' : '')
  return { law, fine, message }
}
