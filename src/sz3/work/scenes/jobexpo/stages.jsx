// 会展中心 · 展会兼职：三个动手交互环节（入口核验分流 → 搬运展品归位 → 高峰节奏发袋）
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import {
  BAG_NEED_TOTAL,
  BAG_WAVE,
  BOOTHS,
  CRATES,
  LANES,
  buildGateQueue,
  checkCrateBooth,
  checkLane,
  judgeBagWindow,
} from './data.js'
import { CrateIcon, VisitorAvatar } from './art.jsx'
import { playDrop, playMiss, playOk, playPerfect, playPick } from './sound.js'

// ==================== 阶段 1：入口核验 · 贴手环分流 ====================
export function GateStage({ reduced, onComplete, onStreak }) {
  const queue = useMemo(() => buildGateQueue(8), [])
  const [idx, setIdx] = useState(0)
  const [mood, setMood] = useState('idle') // idle | happy | confused
  const [appliedColor, setAppliedColor] = useState(null)
  const [feedback, setFeedback] = useState(null) // { ok, text }
  const [locked, setLocked] = useState(false)
  const [timerPct, setTimerPct] = useState(100)

  const statsRef = useRef({ firstTry: 0, triedCurrent: false, timedOutCurrent: false })
  const nextTimerRef = useRef(null)
  const current = queue[idx]
  const limitMs = reduced ? 9000 : 6200

  // 当前观众限时条（超时不卡死，只提示加急并扣一次过标记）
  useEffect(() => {
    if (!current || locked) return
    const started = performance.now()
    let rafId = 0
    const tick = (now) => {
      const left = Math.max(0, 1 - (now - started) / limitMs)
      setTimerPct(Math.round(left * 100))
      if (left <= 0) {
        if (!statsRef.current.timedOutCurrent) {
          statsRef.current.timedOutCurrent = true
          statsRef.current.triedCurrent = true
          setFeedback({ ok: false, text: '后面排起长队啦，快按证件颜色放行！' })
          onStreak(0)
        }
        return
      }
      rafId = requestAnimationFrame(tick)
    }
    rafId = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(rafId)
  }, [idx, locked, current, limitMs, onStreak])

  useEffect(() => () => clearTimeout(nextTimerRef.current), [])

  const pickLane = useCallback((lane) => {
    if (locked || !current) return
    if (checkLane(current, lane.id)) {
      playOk()
      const isFirst = !statsRef.current.triedCurrent
      if (isFirst) statsRef.current.firstTry += 1
      onStreak(isFirst ? 'inc' : 0)
      setMood('happy')
      setAppliedColor(lane.color)
      setLocked(true)
      setFeedback({ ok: true, text: `贴上${lane.band}，${lane.name}放行！` })
      nextTimerRef.current = setTimeout(() => {
        const nextIdx = idx + 1
        if (nextIdx >= queue.length) {
          onComplete({ gateFirstTry: statsRef.current.firstTry, gateTotal: queue.length })
        } else {
          statsRef.current.triedCurrent = false
          statsRef.current.timedOutCurrent = false
          setIdx(nextIdx)
          setMood('idle')
          setAppliedColor(null)
          setFeedback(null)
          setTimerPct(100)
          setLocked(false)
        }
      }, reduced ? 240 : 420)
    } else {
      playMiss()
      statsRef.current.triedCurrent = true
      onStreak(0)
      setMood('confused')
      const rightLane = LANES.find((l) => l.id === current.lane)
      setFeedback({ ok: false, text: `不对哦，这位持「${current.tag}」，应走${rightLane?.name || '对应通道'}！` })
    }
  }, [locked, current, idx, queue.length, onComplete, onStreak, reduced])

  // 键盘 1 / 2 / 3 快捷键
  useEffect(() => {
    const onKey = (e) => {
      if (e.key === '1') pickLane(LANES[0])
      else if (e.key === '2') pickLane(LANES[1])
      else if (e.key === '3') pickLane(LANES[2])
    }
    addEventListener('keydown', onKey)
    return () => removeEventListener('keydown', onKey)
  }, [pickLane])

  if (!current) return null
  const upcoming = queue.slice(idx + 1, idx + 4)
  const rightLaneObj = LANES.find((l) => l.id === current.lane)

  return (
    <div className="jex-stage-wrap jex-gate">
      <div className="jex-gate-scene">
        {/* 左侧等候人流队列 */}
        <div className="jex-queue" aria-hidden="true">
          {upcoming.reverse().map((v, i) => (
            <div key={v.id} className="jex-queue-item" style={{ opacity: 0.45 + i * 0.18 }}>
              <VisitorAvatar coat={v.coat} hair={v.hair} acc={v.acc} scale={0.72 + i * 0.06} />
            </div>
          ))}
          {upcoming.length > 0 && <span className="jex-queue-note">后方等候 {queue.length - idx - 1} 人</span>}
        </div>

        {/* 中央检票闸机前当前观众 */}
        <div className={`jex-active-visitor ${mood === 'happy' ? 'is-pass' : ''} ${mood === 'confused' ? 'is-shake' : ''}`}>
          <div className="jex-bubble">
            <span
              className="jex-ticket-badge"
              style={{ borderColor: rightLaneObj.color, background: rightLaneObj.soft, color: '#fff' }}
            >
              <i className="jex-dot" style={{ background: rightLaneObj.color }} />
              {current.tag}
            </span>
            <p>{current.line}</p>
          </div>
          <div className="jex-avatar-holder">
            <VisitorAvatar
              coat={current.coat}
              hair={current.hair}
              mood={mood}
              bandColor={appliedColor}
              acc={current.acc}
            />
          </div>
          <div className="jex-patience" aria-label="观众等待进度">
            <i style={{ width: `${timerPct}%`, background: timerPct < 30 ? '#f87171' : '#38bdf8' }} />
          </div>
        </div>

        {/* 右侧三色闸机通道视觉 */}
        <div className="jex-turnstiles" aria-hidden="true">
          {LANES.map((l) => {
            const lit = appliedColor === l.color
            return (
              <div
                key={l.id}
                className={`jex-turnstile ${lit ? 'is-lit' : ''}`}
                style={{ '--lane-color': l.color }}
              >
                <span className="jex-ts-led" />
                <b>{l.name}</b>
                <small>{l.band}</small>
              </div>
            )
          })}
        </div>
      </div>

      {/* 反馈条 */}
      <div className={`jex-feedback ${feedback ? (feedback.ok ? 'is-ok' : 'is-err') : ''}`} role="status">
        {feedback ? feedback.text : `第 ${idx + 1} / ${queue.length} 位观众：看清证件类型，点选下方对应手环放行`}
      </div>

      {/* 操作区：三大彩色手环按钮 */}
      <div className="jex-lane-btns">
        {LANES.map((l) => (
          <button
            key={l.id}
            type="button"
            className="jex-lane-btn"
            style={{ '--lane-color': l.color, '--lane-soft': l.soft }}
            disabled={locked}
            onClick={() => pickLane(l)}
          >
            <span className="jex-band-pill" style={{ background: l.color }}>{l.band}</span>
            <strong>{l.name}</strong>
            <small>{l.desc}</small>
            <kbd className="jex-kbd">{l.key}</kbd>
          </button>
        ))}
      </div>
    </div>
  )
}

// ==================== 阶段 2：展前补给 · 搬运展品进对应展位 ====================
export function MoveStage({ reduced, onComplete, onStreak }) {
  const [placed, setPlaced] = useState({}) // crateId -> boothId
  const [selectedId, setSelectedId] = useState(null)
  const [drag, setDrag] = useState(null) // { crate, x, y, hoverBooth }
  const [shakeBooth, setShakeBooth] = useState(null)
  const [feedback, setFeedback] = useState({ ok: true, text: '拖起展品箱放进对应展位，或先点展品再点展位搬过去' })

  const boothRefs = useRef({})
  const mistakesRef = useRef(0)
  const doneTimerRef = useRef(null)

  useEffect(() => () => clearTimeout(doneTimerRef.current), [])

  const remaining = CRATES.filter((c) => !placed[c.id])

  const attemptPlace = useCallback((crate, boothId) => {
    if (!crate || !boothId) return
    if (checkCrateBooth(crate, boothId)) {
      playDrop()
      onStreak('inc')
      const targetBooth = BOOTHS.find((b) => b.id === boothId)
      setPlaced((prev) => {
        if (prev[crate.id]) return prev
        const next = { ...prev, [crate.id]: boothId }
        const count = Object.keys(next).length
        setFeedback({ ok: true, text: `「${crate.name}」稳稳摆进 ${targetBooth?.code} ${targetBooth?.name}！（${count}/${CRATES.length}）` })
        if (count >= CRATES.length) {
          doneTimerRef.current = setTimeout(() => {
            onComplete({ crateTotal: CRATES.length, crateMistakes: mistakesRef.current })
          }, reduced ? 260 : 520)
        }
        return next
      })
      setSelectedId(null)
    } else {
      playMiss()
      mistakesRef.current += 1
      onStreak(0)
      const rightBooth = BOOTHS.find((b) => b.id === crate.booth)
      setShakeBooth(boothId)
      setTimeout(() => setShakeBooth(null), 380)
      setFeedback({ ok: false, text: `放错展位啦！「${crate.code} ${crate.name}」应该送去 ${rightBooth?.code} ${rightBooth?.name}` })
    }
  }, [onComplete, onStreak, reduced])

  // 检测指针落在哪个展位框内
  const hitTestBooth = useCallback((clientX, clientY) => {
    for (const b of BOOTHS) {
      const el = boothRefs.current[b.id]
      if (!el) continue
      const r = el.getBoundingClientRect()
      if (clientX >= r.left && clientX <= r.right && clientY >= r.top && clientY <= r.bottom) {
        return b.id
      }
    }
    return null
  }, [])

  // Pointer 拖拽 + 点击自动识别（兼容鼠标与手机触屏）
  const onCratePointerDown = (crate, e) => {
    if (placed[crate.id]) return
    if (e.button !== undefined && e.button !== 0) return
    e.preventDefault()
    const startX = e.clientX
    const startY = e.clientY
    let dragging = false

    const onMove = (ev) => {
      const dx = ev.clientX - startX
      const dy = ev.clientY - startY
      if (!dragging && Math.hypot(dx, dy) > 8) {
        dragging = true
        playPick()
        setSelectedId(crate.id)
      }
      if (dragging) {
        const hoverBooth = hitTestBooth(ev.clientX, ev.clientY)
        setDrag({ crate, x: ev.clientX, y: ev.clientY, hoverBooth })
      }
    }

    const onUp = (ev) => {
      window.removeEventListener('pointermove', onMove)
      window.removeEventListener('pointerup', onUp)
      window.removeEventListener('pointercancel', onUp)
      if (dragging) {
        const dropBooth = hitTestBooth(ev.clientX, ev.clientY)
        setDrag(null)
        if (dropBooth) attemptPlace(crate, dropBooth)
      } else {
        // 短按切换选中态，方便手机单手点选
        playPick()
        setSelectedId((prev) => (prev === crate.id ? null : crate.id))
      }
    }

    window.addEventListener('pointermove', onMove)
    window.addEventListener('pointerup', onUp)
    window.addEventListener('pointercancel', onUp)
  }

  const onBoothClick = (boothId) => {
    if (!selectedId) return
    const crate = CRATES.find((c) => c.id === selectedId)
    if (crate && !placed[crate.id]) attemptPlace(crate, boothId)
  }

  return (
    <div className="jex-stage-wrap jex-move">
      {/* 上方三座展位陈列架 */}
      <div className="jex-booths">
        {BOOTHS.map((b) => {
          const items = CRATES.filter((c) => placed[c.id] === b.id)
          const isHover = drag?.hoverBooth === b.id
          const isReady = Boolean(selectedId && !drag)
          const isDone = items.length >= 2
          return (
            <button
              key={b.id}
              type="button"
              ref={(el) => { boothRefs.current[b.id] = el }}
              className={`jex-booth ${isHover ? 'is-hover' : ''} ${isReady ? 'is-ready' : ''} ${shakeBooth === b.id ? 'is-shake' : ''} ${isDone ? 'is-done' : ''}`}
              style={{ '--booth-color': b.color, '--booth-tint': b.tint }}
              onClick={() => onBoothClick(b.id)}
            >
              <div className="jex-booth-head">
                <span className="jex-booth-code">{b.code}</span>
                <div className="jex-booth-title">
                  <strong>{b.name}</strong>
                  <small>{b.sub}</small>
                </div>
                <span className="jex-booth-cnt">{items.length}/2</span>
              </div>
              <div className="jex-booth-shelf">
                {[0, 1].map((slot) => {
                  const it = items[slot]
                  return (
                    <div key={slot} className={`jex-slot ${it ? 'is-filled' : ''}`}>
                      {it ? (
                        <>
                          <CrateIcon kind={it.icon} />
                          <span>{it.name}</span>
                        </>
                      ) : (
                        <small>{isHover ? '松手放下' : isReady ? '点此摆放' : '空展位'}</small>
                      )}
                    </div>
                  )
                })}
              </div>
            </button>
          )
        })}
      </div>

      {/* 反馈条 */}
      <div className={`jex-feedback ${feedback.ok ? 'is-ok' : 'is-err'}`} role="status">
        {feedback.text}
      </div>

      {/* 底部物流推车托盘 */}
      <div className="jex-tray">
        <div className="jex-tray-head">
          <span>物料手推车 · 剩余 {remaining.length} 件</span>
          <small>支持拖拽放入，或点选箱子再点展位</small>
        </div>
        <div className="jex-crates">
          {remaining.map((c) => {
            const isSel = selectedId === c.id
            const isDragging = drag?.crate.id === c.id
            return (
              <div
                key={c.id}
                role="button"
                tabIndex={0}
                className={`jex-crate ${isSel ? 'is-sel' : ''} ${isDragging ? 'is-ghost-src' : ''}`}
                onPointerDown={(e) => onCratePointerDown(c, e)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault()
                    playPick()
                    setSelectedId((prev) => (prev === c.id ? null : c.id))
                  }
                }}
              >
                <span className="jex-crate-code">{c.code}</span>
                <CrateIcon kind={c.icon} />
                <b>{c.name}</b>
                <small>{c.weight}</small>
              </div>
            )
          })}
          {remaining.length === 0 && (
            <div className="jex-tray-clear">全部展品已就位！准备迎接开馆人潮…</div>
          )}
        </div>
      </div>

      {/* 拖拽中的跟随浮层 */}
      {drag && (
        <div
          className="jex-drag-float"
          style={{ left: `${drag.x}px`, top: `${drag.y}px` }}
          aria-hidden="true"
        >
          <span className="jex-crate-code">{drag.crate.code}</span>
          <CrateIcon kind={drag.crate.icon} />
          <b>{drag.crate.name}</b>
        </div>
      )}
    </div>
  )
}

// ==================== 阶段 3：开馆高峰 · 节奏派发资料袋 ====================
export function BagStage({ reduced, onComplete, onStreak }) {
  // 每位路过观众的动态状态：{ ...waveItem, pos, status: 'wait'|'walking'|'perfect'|'good'|'wrong'|'missed'|'done' }
  const [walkers, setWalkers] = useState(() =>
    BAG_WAVE.map((w, i) => ({
      ...w,
      pos: i === 0 ? -6 : -100,
      status: i === 0 ? 'walking' : 'wait',
    }))
  )
  const [pop, setPop] = useState(null) // { text, tone, id }
  const [deskPulse, setDeskPulse] = useState(false)

  const walkersRef = useRef(walkers)
  walkersRef.current = walkers

  const statsRef = useRef({ perfect: 0, good: 0, wrong: 0, finished: false })
  const nextSpawnIdxRef = useRef(1)
  const finishTimerRef = useRef(null)

  useEffect(() => () => clearTimeout(finishTimerRef.current), [])

  const triggerPop = useCallback((text, tone) => {
    setPop({ text, tone, id: Math.random() })
  }, [])

  // 主驱动循环：让观众匀速从左向右走过派发台
  useEffect(() => {
    let rafId = 0
    let last = performance.now()
    const baseSpeed = reduced ? 19 : 29 // 每秒移动百分比宽度

    const step = (now) => {
      const dt = Math.min(0.06, Math.max(0.001, (now - last) / 1000))
      last = now

      let list = walkersRef.current
      let changed = false
      let missedNeed = false

      const updated = list.map((w) => {
        if (w.status === 'wait' || w.status === 'done') return w
        const nextPos = w.pos + baseSpeed * w.speed * dt
        changed = true
        let nextStatus = w.status
        // 走出判定区仍未给袋子
        if (w.status === 'walking' && nextPos > (reduced ? 76 : 71)) {
          if (w.need) {
            nextStatus = 'missed'
            missedNeed = true
          }
        }
        if (nextPos > 108) {
          return { ...w, pos: 112, status: 'done' }
        }
        return { ...w, pos: nextPos, status: nextStatus }
      })

      // 控制下一位观众入场间隔（前一位走到 ~36% 以上就放下一位，保持流畅紧凑）
      const spawnIdx = nextSpawnIdxRef.current
      if (spawnIdx < updated.length) {
        const prev = updated[spawnIdx - 1]
        if (prev && (prev.pos >= 34 || prev.status === 'done')) {
          updated[spawnIdx] = { ...updated[spawnIdx], pos: -6, status: 'walking' }
          nextSpawnIdxRef.current = spawnIdx + 1
          changed = true
        }
      }

      if (missedNeed) {
        onStreak(0)
        triggerPop('这位观众擦肩而过啦～', 'err')
      }

      if (changed) {
        walkersRef.current = updated
        setWalkers(updated)
      }

      // 全部走完即完成阶段 3
      const allDone = updated.every((w) => w.status === 'done')
      if (allDone && !statsRef.current.finished) {
        statsRef.current.finished = true
        finishTimerRef.current = setTimeout(() => {
          onComplete({
            bagNeed: BAG_NEED_TOTAL,
            bagPerfect: statsRef.current.perfect,
            bagGood: statsRef.current.good,
            bagWrong: statsRef.current.wrong,
          })
        }, reduced ? 220 : 480)
        return
      }

      rafId = requestAnimationFrame(step)
    }

    rafId = requestAnimationFrame(step)
    return () => cancelAnimationFrame(rafId)
  }, [reduced, onComplete, onStreak, triggerPop])

  // 递出资料袋操作
  const handBag = useCallback(() => {
    if (statsRef.current.finished) return
    setDeskPulse(true)
    setTimeout(() => setDeskPulse(false), 180)

    const list = walkersRef.current
    // 找到仍在 walking 且距离中心 52 最近的观众
    let bestIdx = -1
    let bestDist = Infinity
    list.forEach((w, i) => {
      if (w.status !== 'walking') return
      const d = Math.abs(w.pos - 52)
      if (d < bestDist) {
        bestDist = d
        bestIdx = i
      }
    })

    if (bestIdx < 0) {
      playMiss()
      statsRef.current.wrong += 1
      onStreak(0)
      triggerPop('稍等一下，观众还没走过来！', 'err')
      return
    }

    const target = list[bestIdx]
    const verdict = judgeBagWindow(target.pos, reduced)
    if (verdict === 'miss') {
      playMiss()
      statsRef.current.wrong += 1
      onStreak(0)
      triggerPop(target.pos < 52 ? '出手早了一点，再靠近些！' : '已经走过去啦，盯紧下一位！', 'err')
      return
    }

    const next = list.slice()
    if (!target.need) {
      // 误递给已经双手提满的观众
      playMiss()
      statsRef.current.wrong += 1
      onStreak(0)
      next[bestIdx] = { ...target, status: 'wrong' }
      walkersRef.current = next
      setWalkers(next)
      triggerPop('这位手提满啦，下次看清跳过哦！', 'err')
      return
    }

    if (verdict === 'perfect') {
      playPerfect()
      statsRef.current.perfect += 1
      onStreak('inc')
      next[bestIdx] = { ...target, status: 'perfect' }
      triggerPop('完美递袋！观众点头点赞 ✨', 'gold')
    } else {
      playOk()
      statsRef.current.good += 1
      onStreak('inc')
      next[bestIdx] = { ...target, status: 'good' }
      triggerPop('稳稳接住资料袋！', 'ok')
    }
    walkersRef.current = next
    setWalkers(next)
  }, [reduced, onStreak, triggerPop])

  // 键盘空格 / 回车也可以节奏递袋
  useEffect(() => {
    const onKey = (e) => {
      if (e.code === 'Space' || e.code === 'Enter') {
        e.preventDefault()
        handBag()
      }
    }
    addEventListener('keydown', onKey)
    return () => removeEventListener('keydown', onKey)
  }, [handBag])

  const servedCount = walkers.filter((w) => w.status === 'perfect' || w.status === 'good').length
  const passedCount = walkers.filter((w) => w.status === 'done').length

  return (
    <div className="jex-stage-wrap jex-bag">
      <div className="jex-bag-hud">
        <span>已成功递出：<b>{servedCount}</b> / {BAG_NEED_TOTAL} 份</span>
        <span>人流进度：{Math.min(BAG_WAVE.length, passedCount + 1)} / {BAG_WAVE.length}</span>
      </div>

      {/* 主通道动线舞台（直接点舞台也能递袋） */}
      <div className="jex-conveyor" onClick={handBag} role="presentation">
        {/* 最佳递袋判定窗口 */}
        <div className={`jex-hit-zone ${reduced ? 'is-wide' : ''} ${deskPulse ? 'is-pulse' : ''}`}>
          <div className="jex-hit-core" />
          <span className="jex-hit-label">最佳递袋区</span>
        </div>

        {/* 行进中的观众 */}
        {walkers.map((w) => {
          if (w.status === 'wait' || w.status === 'done') return null
          const gotBag = w.status === 'perfect' || w.status === 'good'
          const mood = !w.need ? 'full' : gotBag ? 'happy' : w.status === 'wrong' || w.status === 'missed' ? 'confused' : 'idle'
          return (
            <div
              key={w.id}
              className={`jex-walker ${gotBag ? 'is-got' : ''}`}
              style={{ left: `${w.pos}%` }}
            >
              <span className={`jex-walker-tag ${!w.need ? 'is-skip' : gotBag ? 'is-done' : ''}`}>
                {!w.need ? '已有袋 · 跳过' : gotBag ? '谢谢！' : '求资料袋'}
              </span>
              <VisitorAvatar
                coat={w.coat}
                hair={w.hair}
                mood={mood}
                hasBag={gotBag}
                acc={w.need ? 'phone' : 'none'}
                scale={0.86}
              />
            </div>
          )
        })}

        {/* 前景派发桌与成摞资料袋 */}
        <div className={`jex-desk ${deskPulse ? 'is-pulse' : ''}`} aria-hidden="true">
          <div className="jex-bag-stack">
            <span /><span /><span />
          </div>
          <b>1 号馆资料派发台</b>
        </div>
      </div>

      {/* 节奏反馈条 */}
      <div
        key={pop?.id || 'init'}
        className={`jex-feedback ${pop ? (pop.tone === 'err' ? 'is-err' : pop.tone === 'gold' ? 'is-gold' : 'is-ok') : ''}`}
        role="status"
      >
        {pop ? pop.text : '观众走入「最佳递袋区」时点下方大按钮（或按空格）；提满袋子的请跳过！'}
      </div>

      {/* 底部超大节奏按钮（手机拇指超顺手） */}
      <div className="jex-bag-action">
        <button type="button" className="jex-hand-btn" onClick={handBag}>
          <span className="jex-hand-icon" aria-hidden="true">🛍</span>
          <span>递出展会资料袋</span>
          <kbd className="jex-kbd">空格</kbd>
        </button>
      </div>
    </div>
  )
}
