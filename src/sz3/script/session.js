// 同一角色的草稿、授权、离页时间分别写入。编辑和离页都没有改写授权的路径。
// 语言语义不兼容时递增，存储键中的 v1 不是语言版本。
const LANGUAGE = 1
const isId = value => typeof value === 'string' && value.length > 0
const newId = () => Array.from(crypto.getRandomValues(new Uint32Array(4))).join('-')

function read(storage, key) {
  const raw = storage.getItem(key)
  if (raw === null) return null
  const value = JSON.parse(raw)
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw Error()
  return value
}

export function createSession({
  key, storage, locks, now = Date.now, id = newId,
  update, parse, createDriver, settle, log,
}) {
  // key 已按角色分档。分隔符不出现在编码后的角色名里。
  const authKey = key + '/run'
  const exitKey = key + '/exit'
  const page = id()
  let base = null
  let current = null
  let driver = null
  let leaving = false
  const pendingControls = new Set()

  function draft() {
    const data = read(storage, key)
    if (data && (typeof data.script !== 'string' || (data.v != null && data.v !== 1)
      || (data.scriptSlot != null && !isId(data.scriptSlot)))) throw Error()
    return data
  }

  function loadDraft() {
    try {
      base = draft()
      return base?.script ?? ''
    } catch {
      update({ draftError: '草稿无法读取，原档已保留' })
      return ''
    }
  }

  // 只在面板关闭且没有未保存编辑时调用，避免用空值或坏档覆盖内存文本。
  function refreshDraft() {
    try {
      const next = draft()
      if (!next) return
      base = next
      update({ script: next.script, errors: [] })
    } catch { update({ draftError: '草稿无法读取，原档已保留' }) }
  }

  // 同步小文本写入，关闭页面无需再用旧缓存回写。并发编辑时保留另一页的版本。
  function saveDraft(script) {
    try {
      const data = draft()
      if (script !== data?.script && (data?.script !== base?.script || data?.scriptSlot !== base?.scriptSlot)) {
        update({ draftError: '别页已改稿，本页未保存，请复制保留' })
        return false
      }
      const next = { ...data, script, scriptSlot: data?.scriptSlot ?? id(), idleActive: false }
      storage.setItem(key, JSON.stringify(next))
      base = next
      update({ draftError: '' })
      return true
    } catch {
      update({ draftError: '草稿未保存，请复制保留' })
      return false
    }
  }

  function readRun() {
    const run = read(storage, authKey)
    if (!run) return null
    if (run.v !== 1 || run.language !== LANGUAGE || 'away' in run || !isId(run.slot)
      || !isId(run.id) || !isId(run.owner) || !isId(run.revision)
      || typeof run.code !== 'string' || !run.code.trim()
      || typeof run.offline !== 'boolean' || typeof run.paused !== 'boolean') throw Error()
    if (run.slot !== draft()?.scriptSlot) return null
    if (run.paused) return run
    const exit = read(storage, exitKey)
    if (exit?.revision !== run.revision) return run
    if (!run.offline) return null
    if (!Number.isSafeInteger(exit.at) || exit.at <= 0) throw Error()
    return { ...run, away: exit.at }
  }

  function detach() {
    const old = driver
    driver = null
    old?.stop()
  }

  // 接收通知只同步状态。即使新记录看似可运行，也不在这里启动或结算。
  function reflect(run, sessionError = '') {
    if (!run || run.away || run.owner !== page || run.id !== current?.id
      || run.code !== current?.code || run.offline !== current?.offline) detach()
    else if (run.paused) driver?.pause()
    current = run
    update({
      running: !!run, paused: !!(run?.paused || run?.away), restart: !driver && !!(run?.paused || run?.away),
      remote: !!run && run.owner !== page && !run.away, away: !!run?.away,
      confirmed: run?.code ?? '', offline: run?.offline ?? false,
      revision: run?.revision, sessionError,
    })
  }

  function failed() {
    reflect(null, '无法同步挂机，已停止本页执行，请检查存档')
    return false
  }

  function sync() {
    try { reflect(readRun()) } catch { failed() }
  }

  // Web Locks 串行化同档控制与结算。无锁环境仍核对操作时看到的版本和写入结果。
  function change(action, urgent = false) {
    const perform = () => {
      if (urgent && !pendingControls.delete(perform)) return false
      if (leaving) return false
      try { return action(readRun()) } catch { return failed() }
    }
    if (urgent) pendingControls.add(perform)
    if (!locks) return perform()
    return locks.request(authKey, perform).catch(() => {
      pendingControls.delete(perform)
      return failed()
    })
  }

  function matches(run, revision) {
    if (run && run.revision === revision && run.code === current?.code &&
      run.id === current.id && run.offline === current.offline) return true
    reflect(run)
    return false
  }

  function commit(run) {
    // 解析期间别页可能已停止、暂停或启动另一份脚本。
    const prior = readRun()
    if (prior?.revision !== run.revision) { reflect(prior); return false }
    const next = { ...run, revision: id() }
    storage.setItem(authKey, JSON.stringify(next))
    const saved = readRun()
    reflect(saved)
    return saved?.revision === next.revision
  }

  function stop(revision) {
    return change(run => {
      if (!matches(run, revision)) return false
      storage.removeItem(authKey)
      reflect(null)
      return true
    }, true)
  }

  function pause(revision) {
    return change(run => {
      if (!matches(run, revision) || run.paused) return false
      const { away, ...auth } = run
      return commit({ ...auth, paused: true })
    }, true)
  }

  function launch(run) {
    const ast = parse(run.code)
    if (!ast) {
      reflect(run, '已确认的脚本无法解析，请停止后修改')
      return false
    }
    const { away, ...auth } = run
    const elapsed = away ? now() - away : 0
    if (elapsed < 0) {
      reflect(run, '请检查系统时间')
      return false
    }
    // 先领取此次离线记录，写入失败时不能改变角色。
    if (!commit({ ...auth, owner: page, paused: false })) return false
    const revision = current.revision
    const stillCurrent = () => !leaving && readRun()?.revision === revision
    if (away && auth.offline && elapsed >= 180000) {
      const gameMinutes = Math.floor(Math.min(elapsed / 60000, 12 * 60) * 120)
      settle(ast, gameMinutes, stillCurrent)
      if (!stillCurrent()) { sync(); return false }
    }
    if (driver) driver.resume()
    else {
      const live = createDriver(ast, {
        onPause(reason) {
          if (driver !== live) return
          log('已暂停：' + reason)
          pause(current.revision)
        },
        onEnd(reason) {
          if (driver !== live) return
          log('挂机结束：' + reason)
          stop(current.revision)
        },
      })
      driver = live
      live.start()
    }
    return true
  }

  function start(code, offline) {
    if (!code.trim() || typeof offline !== 'boolean' || !saveDraft(code)) return false
    const slot = base.scriptSlot
    return change(run => {
      if (run) { reflect(run); return false }
      if (draft()?.scriptSlot !== slot) return false
      return launch({ v: 1, language: LANGUAGE, slot, id: id(), code, offline })
    })
  }

  function resume(revision) {
    return change(run => {
      if (!matches(run, revision) || !(run.paused || run.away)) return false
      return launch(run)
    })
  }

  function boot() {
    leaving = false
    return change(run => {
      if (run?.away) return launch(run)
      reflect(run)
      return false
    })
  }

  function hide() {
    // pagehide 之后不保证异步锁回调还会执行。先完成已点下的停止或暂停。
    for (const perform of pendingControls) perform()
    leaving = true
    if (!driver) return
    detach()
    if (current.paused) return
    try {
      // 只写本页实际持有的运行版本。旧页的离开事件不能恢复授权。
      const revision = current.revision
      if (readRun()?.revision === revision) {
        storage.setItem(exitKey, JSON.stringify({ revision, at: now() }))
      }
    } catch { failed() }
  }

  function storageChanged(event) {
    if (event.key === null || [key, authKey, exitKey].includes(event.key)) sync()
  }

  return { loadDraft, refreshDraft, saveDraft, start, stop, pause, resume, boot, hide, storageChanged, sync }
}
