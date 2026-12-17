// 会展中心 · 展会兼职完整任务场景（开场过场 + 三环节动手交互 + 收工卡 + 3D 现场道具）
import { useCallback, useEffect, useRef, useState } from 'react'
import { PAY_BASE, calcExpoResult } from './data.js'
import { HallBackdrop, IntroSvg, OutroSvg } from './art.jsx'
import { BagStage, GateStage, MoveStage } from './stages.jsx'
import { WorldProp } from './WorldProp.jsx'
import { isMuted, playFinish, playStageClear, setMuted } from './sound.js'
import './jobexpo.css'

export const meta = {
  title: '展会兼职',
  place: '会展中心 · 1 号馆',
  intro: ['展馆顶灯一排排亮起，挂好 STAFF 证，今天 1 号馆开馆就靠你了。'],
  done: '展会兼职 · 顺利收工',
  introMs: 2800,
  outroMs: 2600,
}

const STEPS = [
  { id: 0, label: '核验贴手环' },
  { id: 1, label: '展品入展位' },
  { id: 2, label: '高峰发资料袋' },
]

const INTERLUDES = {
  1: {
    badge: '入口分流顺畅 ✓',
    title: '下一项：搬运展品进对应展位',
    desc: '开馆前最后一批样机和盲盒刚拉到，按展位编号帮展商摆到位！',
  },
  2: {
    badge: '布展全部就位 ✓',
    title: '最后一棒：主通道高峰发资料袋',
    desc: '1 号馆正式开馆！观众走入「最佳递袋区」时趁手递上资料袋，手提满的记得跳过。',
  },
}

// ==================== 1. 开场过场 ====================
export function Intro({ reduced }) {
  return (
    <div className="jex-intro">
      <IntroSvg reduced={reduced} />
      <div className="jex-intro-caption">
        <span className="jex-intro-place">{meta.place}</span>
        <h2>{meta.title}</h2>
        <p>{meta.intro[0]}</p>
      </div>
    </div>
  )
}

// ==================== 2. 工作场景 Panel ====================
export function Panel({ finish, reduced }) {
  const [stage, setStage] = useState(0) // 0: 贴手环 | 1: 搬展品 | 2: 发资料袋
  const [interlude, setInterlude] = useState(null) // 1 | 2 | null
  const [streak, setStreak] = useState(0)
  const [muted, setMutedState] = useState(() => isMuted())

  const statsRef = useRef({
    gateFirstTry: 0,
    gateTotal: 8,
    crateTotal: 6,
    crateMistakes: 0,
    bagNeed: 8,
    bagPerfect: 0,
    bagGood: 0,
    bagWrong: 0,
  })
  const interludeTimerRef = useRef(null)

  useEffect(() => () => clearTimeout(interludeTimerRef.current), [])

  const onStreak = useCallback((op) => {
    setStreak((s) => (op === 'inc' ? s + 1 : 0))
  }, [])

  const toggleMute = () => {
    const next = !muted
    setMuted(next)
    setMutedState(next)
  }

  const moveToStage = useCallback((nextStage) => {
    playStageClear()
    setInterlude(nextStage)
    clearTimeout(interludeTimerRef.current)
    interludeTimerRef.current = setTimeout(() => {
      setInterlude(null)
      setStage(nextStage)
    }, reduced ? 450 : 1250)
  }, [reduced])

  const handleGateDone = useCallback((res) => {
    statsRef.current.gateFirstTry = res.gateFirstTry
    statsRef.current.gateTotal = res.gateTotal
    moveToStage(1)
  }, [moveToStage])

  const handleMoveDone = useCallback((res) => {
    statsRef.current.crateTotal = res.crateTotal
    statsRef.current.crateMistakes = res.crateMistakes
    moveToStage(2)
  }, [moveToStage])

  const handleBagDone = useCallback((res) => {
    statsRef.current.bagNeed = res.bagNeed
    statsRef.current.bagPerfect = res.bagPerfect
    statsRef.current.bagGood = res.bagGood
    statsRef.current.bagWrong = res.bagWrong
    playFinish()
    const result = calcExpoResult(statsRef.current)
    finish(result)
  }, [finish])

  return (
    <div className="jex-panel">
      {/* 顶部三段流程条 + 连击 + 静音 */}
      <div className="jex-topbar">
        <div className="jex-steps" role="list" aria-label="兼职流程">
          {STEPS.map((st) => {
            const done = stage > st.id
            const active = stage === st.id
            return (
              <span
                key={st.id}
                role="listitem"
                className={`jex-step ${done ? 'is-done' : ''} ${active ? 'is-active' : ''}`}
              >
                <i>{done ? '✓' : st.id + 1}</i>
                {st.label}
              </span>
            )
          })}
        </div>
        <div className="jex-top-meta">
          {streak >= 2 && <span className="jex-streak">🔥 连击 ×{streak}</span>}
          <button
            type="button"
            className="jex-mute-btn"
            onClick={toggleMute}
            aria-label={muted ? '开启音效' : '关闭音效'}
          >
            {muted ? '🔇 静音' : '🔊 音效'}
          </button>
        </div>
      </div>

      {/* 展馆背景 + 当前交互环节 */}
      <div className="jex-arena">
        <div className="jex-bg-wrap">
          <HallBackdrop stage={stage} />
        </div>

        {stage === 0 && (
          <GateStage reduced={reduced} onComplete={handleGateDone} onStreak={onStreak} />
        )}
        {stage === 1 && (
          <MoveStage reduced={reduced} onComplete={handleMoveDone} onStreak={onStreak} />
        )}
        {stage === 2 && (
          <BagStage reduced={reduced} onComplete={handleBagDone} onStreak={onStreak} />
        )}

        {/* 阶段衔接短过场 */}
        {interlude && INTERLUDES[interlude] && (
          <div className="jex-interlude" role="status">
            <div className="jex-interlude-card">
              <span>{INTERLUDES[interlude].badge}</span>
              <h3>{INTERLUDES[interlude].title}</h3>
              <p>{INTERLUDES[interlude].desc}</p>
            </div>
          </div>
        )}
      </div>
    </div>
  )
}

// ==================== 3. 收工画面 Outro ====================
export function Outro({ result }) {
  const r = result || {}
  const bd = r.breakdown || {}
  const bonus = Number(r.bonus || 0)

  return (
    <div className="jex-outro">
      <div className="jex-outro-hero">
        <OutroSvg />
        <div className="jex-stamp" aria-label={`展务考核评级 ${r.grade || 'A'}`}>
          <b>{r.grade || 'A'}</b>
          <small>考核评级</small>
        </div>
      </div>
      <div className="jex-outro-body">
        <h2>{r.title || meta.done}</h2>
        <p className="jex-outro-summary">{r.summary || '今日 1 号馆值班顺利结束，辛苦啦！'}</p>
        <div className="jex-outro-stats">
          <div className="jex-outro-stat">
            <small>入口一次过</small>
            <b>{bd.gateFirstTry ?? 8} / {bd.gateTotal ?? 8}</b>
          </div>
          <div className="jex-outro-stat">
            <small>展品归位</small>
            <b>{bd.crateTotal ?? 6} / {bd.crateTotal ?? 6}</b>
          </div>
          <div className="jex-outro-stat">
            <small>派发资料袋</small>
            <b>{bd.deliveredBags ?? 8} / {bd.bagNeed ?? 8}</b>
          </div>
        </div>
        <div className="jex-outro-pay">
          <span>本次结算（会展中心 · 1 号馆）</span>
          <strong>
            底薪 ¥{PAY_BASE}{bonus > 0 ? ` + 表现奖 ¥${bonus}` : ''}
          </strong>
        </div>
      </div>
    </div>
  )
}

// ==================== 4. Canvas 3D 现场道具 ====================
export const World = WorldProp
