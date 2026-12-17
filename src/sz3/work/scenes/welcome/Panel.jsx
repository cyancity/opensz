// 福田站迎宾 · 动手干活交互舞台（环节 0：服务台翻卡选叠+抽检+捆扎；环节 1：人行道寻人+选交接+清点+签字盖章）
import { useEffect, useRef, useState } from 'react'
import {
  buildCardStacks,
  buildStepSummary,
  COUNT_OPTIONS,
  COUNT_PACKETS,
  countedTotal,
  evaluateSampleDecision,
  isCountConfirmed,
  isSignatureReady,
  PACK_STEPS,
  resolveStep,
  SAMPLE_CARDS,
  STREET_PEOPLE,
} from './model.js'
import { sfxComplete, sfxCorrect, sfxCount, sfxFlip, sfxPen, sfxStamp, sfxTick, sfxWrong } from './sfx.js'

// ----------------- 共用进度条 -----------------
function ProgressRail({ steps, current, place }) {
  return (
    <div className="wlc-rail">
      <div className="wlc-steps" role="list" aria-label="任务进度">
        {steps.map((label, i) => {
          const state = i < current ? 'done' : i === current ? 'active' : 'todo'
          return (
            <div key={label} role="listitem" className={`wlc-step is-${state}`}>
              <span className="wlc-step-dot">{i < current ? '✓' : i + 1}</span>
              <span>{label}</span>
            </div>
          )
        })}
      </div>
      <span className="wlc-place-chip">{place}</span>
    </div>
  )
}

// ----------------- 卡片图标 -----------------
function StackGlyph({ kind, color }) {
  if (kind === 'airport') {
    return (
      <svg viewBox="0 0 48 48" className="wlc-glyph" aria-hidden="true">
        <circle cx="24" cy="24" r="22" fill={color} opacity="0.16" />
        <path d="M11 27 L22 22 L25 11 L29 11 L28 21 L38 19 L40 22 L28 26 L26 34 L30 36 L30 38 L24 37 L18 38 L18 36 L22 34 L21 27 L12 30 Z" fill={color} />
      </svg>
    )
  }
  if (kind === 'expo') {
    return (
      <svg viewBox="0 0 48 48" className="wlc-glyph" aria-hidden="true">
        <circle cx="24" cy="24" r="22" fill={color} opacity="0.16" />
        <path d="M8 29 L24 14 L40 29 Z" fill={color} opacity="0.88" />
        <rect x="13" y="29" width="22" height="10" rx="2" fill={color} />
        <rect x="17" y="32" width="4" height="7" fill="#ffffff" />
        <rect x="27" y="32" width="4" height="7" fill="#ffffff" />
      </svg>
    )
  }
  return (
    <svg viewBox="0 0 48 48" className="wlc-glyph" aria-hidden="true">
      <circle cx="24" cy="24" r="22" fill={color} opacity="0.16" />
      <rect x="11" y="16" width="26" height="16" rx="4" fill="none" stroke={color} strokeWidth="3" />
      <path d="M19 24 L29 24 M23 20 L19 24 L23 28" stroke={color} strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" fill="none" />
    </svg>
  )
}

// ----------------- 环节 0：福田站出行服务台 -----------------
function StationCounterBackdrop({ travelerMood, travelerLine, packed }) {
  return (
    <div className="wlc-scene-banner">
      <svg viewBox="0 0 960 215" className="wlc-banner-svg" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
        <defs>
          <linearGradient id="wlcDeskBg" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#122b42" />
            <stop offset="100%" stopColor="#1c3f5c" />
          </linearGradient>
        </defs>
        <rect width="960" height="215" fill="url(#wlcDeskBg)" />
        {/* 穹顶采光条与柱廊 */}
        <g opacity="0.22" fill="#89e5ff">
          <rect x="70" y="0" width="90" height="215" />
          <rect x="430" y="0" width="110" height="215" />
          <rect x="790" y="0" width="90" height="215" />
        </g>
        {/* 地铁导向灯箱 */}
        <rect x="260" y="16" width="440" height="44" rx="8" fill="#0b1e30" stroke="#25b8c2" strokeWidth="2" />
        <rect x="270" y="24" width="76" height="28" rx="5" fill="#0ea89d" />
        <text x="308" y="43" textAnchor="middle" fill="#fff" fontSize="14" fontWeight="800">福田站</text>
        <text x="360" y="43" fill="#e2f7ff" fontSize="15" fontWeight="700">南侧出站口 · 往会展中心 →</text>

        {/* 远景通勤剪影 */}
        <g opacity="0.28" fill="#9cd2eb">
          <circle cx="118" cy="118" r="11" />
          <rect x="106" y="132" width="24" height="46" rx="8" />
          <circle cx="842" cy="120" r="11" />
          <rect x="830" y="134" width="24" height="44" rx="8" />
        </g>

        {/* 柜台前的首班旅客 */}
        <g transform="translate(150,74)">
          <circle cx="48" cy="30" r="20" fill="#f5cca8" />
          <path d="M28 26 Q48 4 68 26 Z" fill="#2c3e55" />
          <circle cx="41" cy="30" r="2.3" fill="#1b2633" />
          <circle cx="55" cy="30" r="2.3" fill="#1b2633" />
          {travelerMood === 'happy' ? (
            <path d="M40 38 Q48 46 56 38" stroke="#b34a3a" strokeWidth="2.5" fill="none" strokeLinecap="round" />
          ) : travelerMood === 'confused' ? (
            <line x1="42" y1="40" x2="54" y2="39" stroke="#8a4d42" strokeWidth="2.4" strokeLinecap="round" />
          ) : (
            <path d="M42 39 Q48 42 54 39" stroke="#8a4d42" strokeWidth="2.2" fill="none" strokeLinecap="round" />
          )}
          <path d="M20 55 Q48 47 76 55 L82 118 L14 118 Z" fill="#4f74a3" />
          {/* 登机箱 */}
          <rect x="88" y="68" width="32" height="50" rx="6" fill="#2e4866" stroke="#8ec8e8" strokeWidth="2" />
          <line x1="104" y1="44" x2="104" y2="68" stroke="#8ec8e8" strokeWidth="3" />
          {packed?.greet && (
            <g transform="translate(66,64) rotate(-12)">
              <rect width="26" height="18" rx="3" fill="#aef7f0" stroke="#0ea89d" strokeWidth="2" />
              <line x1="5" y1="7" x2="21" y2="7" stroke="#0c6e78" strokeWidth="2" />
              <line x1="5" y1="12" x2="16" y2="12" stroke="#0c6e78" strokeWidth="2" />
            </g>
          )}
        </g>

        {/* 服务台右侧台牌 + 迎宾斜挎袋预览 */}
        <g transform="translate(690,118)">
          <rect x="0" y="16" width="128" height="48" rx="7" fill="#0d2336" stroke="#22c0b7" strokeWidth="2" />
          <text x="64" y="45" textAnchor="middle" fill="#82f5ec" fontSize="14" fontWeight="800">出行服务台 03</text>
          <g transform="translate(142,-6)" opacity={packed?.bag ? 1 : 0.72}>
            <path d="M12 18 Q32 -14 52 18" stroke="#62d7cf" strokeWidth="4" fill="none" />
            <rect x="6" y="18" width="52" height="52" rx="8" fill="#14658c" stroke="#5bd4e0" strokeWidth="2" />
            <text x="32" y="48" textAnchor="middle" fill="#d9fbff" fontSize="11" fontWeight="700">迎宾袋</text>
            {packed?.bag && (
              <rect x="14" y="8" width="36" height="14" rx="3" fill="#9bf5eb" stroke="#0ea89d" strokeWidth="2" />
            )}
          </g>
        </g>

        {/* 木纹服务台台面 */}
        <rect x="0" y="186" width="960" height="29" fill="#d7be9b" />
        <rect x="0" y="186" width="960" height="4" fill="#f0dfc3" />
      </svg>

      <div className={`wlc-bubble is-${travelerMood}`} role="status">
        <b>首班旅客：</b>{travelerLine}
      </div>
    </div>
  )
}

function WelcomeStep0({ step, meta, finish, reduced }) {
  const stacks = buildCardStacks(step.choices, step.correct)
  const [stage, setStage] = useState('pick') // pick -> inspect -> pack
  const [openedIdx, setOpenedIdx] = useState(null)
  const [viewed, setViewed] = useState(() => new Set())
  const [rejectedStacks, setRejectedStacks] = useState(() => new Set())
  const [feedback, setFeedback] = useState({ kind: 'info', text: step.brief })
  const [shakeKey, setShakeKey] = useState(0)
  const [mistakes, setMistakes] = useState(0)

  // 抽检状态
  const [sampleIdx, setSampleIdx] = useState(0)
  const [keptCount, setKeptCount] = useState(0)
  const [trashCount, setTrashCount] = useState(0)
  const [sampleLocked, setSampleLocked] = useState(false)

  // 捆扎装袋状态
  const [packed, setPacked] = useState({ tie: false, bag: false, greet: false })
  const timers = useRef([])
  const finishOnce = useRef(false)

  const later = (fn, ms) => {
    const id = setTimeout(fn, reduced ? Math.min(ms, 220) : ms)
    timers.current.push(id)
  }

  useEffect(() => () => timers.current.forEach(clearTimeout), [])

  const openStack = idx => {
    sfxFlip()
    setOpenedIdx(idx)
    setViewed(prev => {
      const next = new Set(prev)
      next.add(idx)
      return next
    })
    const st = stacks[idx]
    setFeedback({
      kind: 'info',
      text: `正在翻看「${st.label}」——${st.route}。核对清楚后可拿起这叠。`,
    })
  }

  const pickOpenedStack = () => {
    if (openedIdx === null) return
    const st = stacks[openedIdx]
    if (st.isCorrect) {
      sfxCorrect()
      setFeedback({ kind: 'ok', text: `选中「${st.label}」！出发前先抽检 4 张样本卡，挑出旧版或印歪的废卡。` })
      later(() => { setShakeKey(0); setStage('inspect') }, 480)
    } else {
      sfxWrong()
      setMistakes(m => m + 1)
      setShakeKey(k => k + 1)
      setRejectedStacks(prev => new Set(prev).add(openedIdx))
      setFeedback({ kind: 'err', text: st.wrongTip })
    }
  }

  const decideSample = action => {
    if (sampleLocked) return
    const card = SAMPLE_CARDS[sampleIdx]
    const res = evaluateSampleDecision(card, action)
    if (!res.pass) {
      sfxWrong()
      setMistakes(m => m + 1)
      setShakeKey(k => k + 1)
      setFeedback({ kind: 'err', text: res.message })
      return
    }
    setSampleLocked(true)
    if (action === 'keep') {
      sfxCorrect()
      setKeptCount(c => c + 1)
    } else {
      sfxFlip()
      setTrashCount(c => c + 1)
    }
    setFeedback({ kind: 'ok', text: res.message })
    later(() => {
      if (sampleIdx + 1 < SAMPLE_CARDS.length) {
        setShakeKey(0)
        setSampleIdx(i => i + 1)
        setSampleLocked(false)
      } else {
        setShakeKey(0)
        setStage('pack')
        setFeedback({ kind: 'info', text: '质量抽检通过！最后把 35 张卡片扎紧装袋，并递给首班旅客 1 张。' })
      }
    }, 520)
  }

  const doPackAction = id => {
    if (packed[id]) return
    if (id === 'bag' && !packed.tie) {
      sfxWrong()
      setFeedback({ kind: 'err', text: '先用束带把卡片捆扎整齐，再装进迎宾袋。' })
      return
    }
    if (id === 'greet' && !packed.bag) {
      sfxWrong()
      setFeedback({ kind: 'err', text: '先把整叠卡片装进迎宾袋，再递 1 张给首班旅客。' })
      return
    }
    const next = { ...packed, [id]: true }
    setPacked(next)
    if (id === 'tie') {
      sfxTick()
      setFeedback({ kind: 'ok', text: '蓝白束带扎紧啦，整齐不散！接下来放进迎宾斜挎袋。' })
    } else if (id === 'bag') {
      sfxTick()
      setFeedback({ kind: 'ok', text: '已装进防雨斜挎袋。最后顺手递 1 张给服务台前的首班旅客！' })
    } else if (id === 'greet') {
      sfxComplete()
      setFeedback({ kind: 'ok', text: '首班旅客拿好指南笑着出发了！备卡完成，准备去益田路口。' })
      if (!finishOnce.current) {
        finishOnce.current = true
        later(() => finish(buildStepSummary(0, mistakes)), 720)
      }
    }
  }

  const stepIndex = stage === 'pick' ? 0 : stage === 'inspect' ? 1 : 2
  const openedStack = openedIdx !== null ? stacks[openedIdx] : null
  const currentSample = SAMPLE_CARDS[sampleIdx]

  const travelerMood = packed.greet
    ? 'happy'
    : feedback.kind === 'err'
      ? 'confused'
      : stage !== 'pick'
        ? 'happy'
        : 'ask'
  const travelerLine = packed.greet
    ? '线路写得太清楚了，谢谢你！我这就去会展中心！'
    : stage === 'pack'
      ? '麻烦好了的话也给我一张呀，谢谢！'
      : stage === 'inspect'
        ? '你们核对得真细心，我在台前稍微等一下。'
        : feedback.kind === 'err'
          ? '咦，我要去的是会展中心呀，再帮我看看另外几叠？'
          : openedStack?.isCorrect
            ? '对对，就是去会展中心的换乘指南！'
            : '你好！请问从福田站去会展中心怎么走最方便？'

  return (
    <div className="wlc-panel" data-reduced={reduced || undefined}>
      <ProgressRail steps={meta.substeps} current={stepIndex} place={step.name} />
      <StationCounterBackdrop travelerMood={travelerMood} travelerLine={travelerLine} packed={packed} />

      <div className={`wlc-feedback is-${feedback.kind}`} role="status" aria-live="polite">
        {feedback.text}
      </div>

      {/* 阶段 1：翻看三叠卡片并选出正确的一叠 */}
      {stage === 'pick' && (
        <div className="wlc-workarea wlc-pick-layout">
          <div className="wlc-stacks" role="group" aria-label="服务台上的三叠卡片">
            {stacks.map(st => {
              const isOpen = openedIdx === st.idx
              const isWrong = rejectedStacks.has(st.idx)
              const isSeen = viewed.has(st.idx)
              return (
                <button
                  key={st.idx}
                  type="button"
                  className={`wlc-stack-btn${isOpen ? ' is-open' : ''}${isWrong ? ' is-wrong' : ''}`}
                  style={{ '--stk': st.accent, '--stk-soft': st.soft }}
                  onClick={() => openStack(st.idx)}
                >
                  <span className="wlc-stack-layers" aria-hidden="true">
                    <i />
                    <i />
                    <span className="wlc-stack-face">
                      <StackGlyph kind={st.key} color={st.accent} />
                      <small>{st.code}</small>
                      <strong>{st.label}</strong>
                    </span>
                  </span>
                  <span className="wlc-stack-meta">
                    {isWrong ? '✕ 与去向不符' : isOpen ? '正在翻看' : isSeen ? '已翻看 · 点按再看' : '点击翻看内页'}
                  </span>
                </button>
              )
            })}
          </div>

          <div className={`wlc-inspector${shakeKey ? ' wlc-shake' : ''}`} key={shakeKey}>
            {openedStack ? (
              <div className="wlc-card-preview" style={{ '--stk': openedStack.accent, '--stk-soft': openedStack.soft }}>
                <div className="wlc-preview-head">
                  <StackGlyph kind={openedStack.key} color={openedStack.accent} />
                  <div>
                    <span className="wlc-preview-tag">{openedStack.tag}</span>
                    <h3>{openedStack.label}</h3>
                    <p>{openedStack.route}</p>
                  </div>
                </div>
                <ul className="wlc-preview-list">
                  {openedStack.bullets.map(b => <li key={b}>{b}</li>)}
                </ul>
                <div className="wlc-preview-actions">
                  <button type="button" className="wlc-btn-ghost" onClick={() => setOpenedIdx(null)}>
                    放回桌面
                  </button>
                  <button type="button" className="wlc-btn-primary" onClick={pickOpenedStack}>
                    拿起「{openedStack.label}」
                  </button>
                </div>
              </div>
            ) : (
              <div className="wlc-inspector-empty">
                <p>先点桌面上的三叠卡片翻看内页说明，确认无误后再拿起出发。</p>
                <small>已翻看 {viewed.size} / {stacks.length} 叠</small>
              </div>
            )}
          </div>
        </div>
      )}

      {/* 阶段 2：抽检 4 张样本卡 */}
      {stage === 'inspect' && currentSample && (
        <div className="wlc-workarea wlc-inspect-layout">
          <div className="wlc-inspect-stats">
            <span>抽检进度 <b>{sampleIdx + 1} / {SAMPLE_CARDS.length}</b></span>
            <span className="is-ok">✓ 合格留用 {keptCount}</span>
            <span className="is-bad">✕ 废卡盒 {trashCount}</span>
          </div>

          <div
            key={`${currentSample.id}-${shakeKey}`}
            className={`wlc-sample-card${currentSample.defect ? ` is-${currentSample.defect}` : ''}${shakeKey ? ' wlc-shake' : ''}`}
          >
            <div className="wlc-sample-top">
              <span className="wlc-sample-ver">{currentSample.version}</span>
              <span className="wlc-sample-no">{currentSample.serial}</span>
            </div>
            <div className="wlc-sample-body">
              <div className="wlc-sample-text">
                <h4>{currentSample.headline}</h4>
                <p>{currentSample.routeLine}</p>
                <small>{currentSample.walkNote}</small>
              </div>
              <div className="wlc-sample-qr" aria-hidden="true">
                <svg viewBox="0 0 54 54">
                  <rect width="54" height="54" rx="6" fill="#eefaf8" stroke="#0ea89d" strokeWidth="2" />
                  <rect x="8" y="8" width="14" height="14" fill="#0c5460" />
                  <rect x="32" y="8" width="14" height="14" fill="#0c5460" />
                  <rect x="8" y="32" width="14" height="14" fill="#0c5460" />
                  <rect x="26" y="26" width="8" height="8" fill="#0ea89d" />
                  <rect x="38" y="34" width="8" height="10" fill="#0c5460" />
                  {currentSample.defect === 'smudge' && (
                    <g opacity="0.65" transform="translate(5,3)">
                      <rect x="8" y="8" width="14" height="14" fill="#e14953" />
                      <line x1="4" y1="24" x2="50" y2="30" stroke="#222" strokeWidth="4" />
                    </g>
                  )}
                </svg>
              </div>
            </div>
            {currentSample.defect === 'outdated' && (
              <div className="wlc-defect-stamp">2023 旧版 · 出口已改</div>
            )}
            {currentSample.defect === 'smudge' && (
              <div className="wlc-defect-ghost" aria-hidden="true">{currentSample.headline} · 重影错版</div>
            )}
          </div>

          <div className="wlc-inspect-actions">
            <button
              type="button"
              className="wlc-btn-keep"
              disabled={sampleLocked}
              onClick={() => decideSample('keep')}
            >
              ✓ 印刷清晰 · 留用
            </button>
            <button
              type="button"
              className="wlc-btn-reject"
              disabled={sampleLocked}
              onClick={() => decideSample('reject')}
            >
              ✕ 旧版 / 错版 · 挑出废卡
            </button>
          </div>
        </div>
      )}

      {/* 阶段 3：束带捆扎 → 装入迎宾袋 → 递给首班旅客 */}
      {stage === 'pack' && (
        <div className="wlc-workarea wlc-pack-layout">
          <div className="wlc-pack-bench">
            <svg viewBox="0 0 420 156" className="wlc-pack-svg" aria-hidden="true">
              {/* 卡片叠 */}
              <g transform={packed.bag ? 'translate(215,34) scale(0.76)' : 'translate(42,46)'} className="wlc-pack-move">
                <rect x="6" y="34" width="110" height="44" rx="8" fill="#0b7b78" />
                <rect x="3" y="22" width="110" height="44" rx="8" fill="#0ea89d" />
                <rect x="0" y="10" width="110" height="44" rx="8" fill="#aef7f0" stroke="#0d7c75" strokeWidth="2.5" />
                <text x="55" y="36" textAnchor="middle" fill="#0b464c" fontSize="13" fontWeight="800">换乘指南 ×35</text>
                {packed.tie && (
                  <g>
                    <rect x="44" y="6" width="22" height="74" rx="3" fill="#ffffff" stroke="#1b8dd4" strokeWidth="2" />
                    <text x="55" y="48" textAnchor="middle" fill="#1467a3" fontSize="10" fontWeight="800">已扎</text>
                  </g>
                )}
              </g>
              {/* 迎宾斜挎袋 */}
              <g transform="translate(218,24)">
                <path d="M22 36 Q66 -12 110 36" stroke="#4cc4dc" strokeWidth="6" fill="none" />
                <rect x="10" y="34" width="112" height="84" rx="14" fill="#135d85" stroke="#5bd4e0" strokeWidth="3" />
                <rect x="24" y="54" width="84" height="32" rx="7" fill="#0b3b57" />
                <text x="66" y="75" textAnchor="middle" fill="#b7f4ff" fontSize="14" fontWeight="800">深圳出行袋</text>
                {packed.bag && (
                  <circle cx="112" cy="40" r="14" fill="#23c993" stroke="#fff" strokeWidth="2.5" />
                )}
                {packed.bag && (
                  <text x="112" y="45" textAnchor="middle" fill="#fff" fontSize="14" fontWeight="900">✓</text>
                )}
              </g>
            </svg>
          </div>

          <div className="wlc-pack-steps">
            {PACK_STEPS.map((ps, idx) => {
              const done = packed[ps.id]
              const ready = idx === 0 || packed[PACK_STEPS[idx - 1].id]
              return (
                <button
                  key={ps.id}
                  type="button"
                  className={`wlc-pack-btn${done ? ' is-done' : ''}${ready && !done ? ' is-next' : ''}`}
                  disabled={done}
                  onClick={() => doPackAction(ps.id)}
                >
                  <span className="wlc-pack-num">{done ? '✓' : idx + 1}</span>
                  <span className="wlc-pack-copy">
                    <b>{done ? ps.doneLabel : ps.title}</b>
                    <small>{ps.detail}</small>
                  </span>
                </button>
              )
            })}
          </div>
        </div>
      )}
    </div>
  )
}

// ----------------- 环节 1：深南大道人行道 → 益田路口引导台 -----------------
function StreetPersonFigure({ person, asked, found }) {
  return (
    <svg viewBox="0 0 92 132" className="wlc-person-svg" aria-hidden="true">
      {/* 影子 */}
      <ellipse cx="46" cy="124" rx="24" ry="6" fill="#0e2236" opacity="0.28" />
      {/* 腿 */}
      <rect x="33" y="88" width="10" height="32" rx="4" fill="#24374d" />
      <rect x="49" y="88" width="10" height="32" rx="4" fill="#24374d" />
      {/* 身体 */}
      <path d="M22 50 Q46 42 70 50 L74 94 L18 94 Z" fill={person.shirt} />
      {/* 头 */}
      <circle cx="46" cy="28" r="16" fill="#f5cca8" />
      <path d="M30 24 Q46 8 62 24 Z" fill="#223142" />
      <circle cx="41" cy="28" r="2" fill="#18222e" />
      <circle cx="51" cy="28" r="2" fill="#18222e" />
      <path d="M41 35 Q46 39 51 35" stroke="#8e473b" strokeWidth="2" fill="none" strokeLinecap="round" />

      {/* 角色专属特征道具 */}
      {person.prop === 'coffee' && (
        <g>
          {/* 降噪耳机 + 冰美式 */}
          <path d="M29 28 Q29 10 46 10 Q63 10 63 28" stroke="#d9e4f2" strokeWidth="3.5" fill="none" />
          <rect x="25" y="23" width="6" height="12" rx="3" fill="#d9e4f2" />
          <rect x="61" y="23" width="6" height="12" rx="3" fill="#d9e4f2" />
          <rect x="69" y="64" width="12" height="16" rx="2" fill="#e8d6c0" stroke="#7d563c" strokeWidth="1.5" />
        </g>
      )}
      {person.prop === 'helmet' && (
        <g>
          {/* 外卖黄头盔 */}
          <path d="M28 24 Q46 4 64 24 Z" fill="#ffca3a" stroke="#c98e0b" strokeWidth="2" />
          <rect x="34" y="18" width="24" height="5" rx="2" fill="#3b4d63" />
        </g>
      )}
      {person.prop === 'badge' && (
        <g>
          {/* 青白反光条 + 胸前显眼工牌与挂绳 */}
          <rect x="20" y="76" width="52" height="5" fill="#d9fffa" opacity="0.7" />
          <path d="M35 49 L46 62 L57 49" stroke="#e4fbff" strokeWidth="2.6" fill="none" />
          <rect x="36" y="60" width="20" height="24" rx="3.5" fill="#ffffff" stroke="#085966" strokeWidth="2" className="wlc-badge-glint" />
          <rect x="39" y="64" width="14" height="5" rx="1" fill="#0ea89d" />
          <line x1="40" y1="74" x2="52" y2="74" stroke="#5c7b91" strokeWidth="2" />
          <line x1="40" y1="79" x2="49" y2="79" stroke="#5c7b91" strokeWidth="2" />
          {/* 挥手 */}
          <path d="M68 58 Q84 44 84 26" stroke={person.shirt} strokeWidth="9" strokeLinecap="round" fill="none" />
          <circle cx="84" cy="23" r="6" fill="#f5cca8" />
        </g>
      )}
      {person.prop === 'map' && (
        <g>
          {/* 折叠纸地图 */}
          <polygon points="10,64 24,58 34,64 20,78 10,74" fill="#fff0cc" stroke="#c98a38" strokeWidth="1.6" />
          <circle cx="64" cy="64" r="6" fill="#2a394a" stroke="#99b3cc" strokeWidth="1.5" />
        </g>
      )}
      {found && <circle cx="46" cy="10" r="8" fill="#22c993" stroke="#fff" strokeWidth="2" />}
      {asked && !person.isColleague && <circle cx="76" cy="18" r="7" fill="#5e728a" opacity="0.85" />}
    </svg>
  )
}

function WelcomeStep1({ step, meta, finish, reduced }) {
  const [stage, setStage] = useState('find') // find -> method -> count -> sign
  const [askedIds, setAskedIds] = useState(() => new Set())
  const [activePersonId, setActivePersonId] = useState(null)
  const [feedback, setFeedback] = useState({ kind: 'info', text: '沿深南大道南侧人行道向东走，先点按路人找到戴工牌的引导台同事。' })
  const [mistakes, setMistakes] = useState(0)
  const [windGust, setWindGust] = useState(false)
  const [shakeKey, setShakeKey] = useState(0)

  // 清点状态
  const [movedIds, setMovedIds] = useState(() => new Set())
  const [countConfirmed, setCountConfirmed] = useState(false)

  // 签字盖章状态
  const [strokes, setStrokes] = useState([])
  const [quickSigned, setQuickSigned] = useState(false)
  const [stamped, setStamped] = useState(false)
  const drawingRef = useRef(false)
  const padRef = useRef(null)
  const timers = useRef([])
  const finishOnce = useRef(false)

  const later = (fn, ms) => {
    const id = setTimeout(fn, reduced ? Math.min(ms, 220) : ms)
    timers.current.push(id)
  }

  useEffect(() => () => timers.current.forEach(clearTimeout), [])

  const talkToPerson = person => {
    setActivePersonId(person.id)
    setAskedIds(prev => new Set(prev).add(person.id))
    if (person.isColleague) {
      sfxCorrect()
      setFeedback({ kind: 'ok', text: `找到了！${person.name}：「${person.reply}」` })
      later(() => {
        setStage('method')
        setFeedback({ kind: 'info', text: step.brief + ' 请选择现场交接方式。' })
      }, 780)
    } else {
      sfxTick()
      setFeedback({ kind: 'info', text: `${person.name}：「${person.reply}」` })
    }
  }

  const chooseMethod = idx => {
    if (idx === step.correct) {
      sfxCorrect()
      setFeedback({ kind: 'ok', text: '做法规范！把袋子里的 4 捆换乘卡逐捆点入陈工托盘吧。' })
      later(() => { setShakeKey(0); setStage('count') }, 420)
    } else {
      sfxWrong()
      setMistakes(m => m + 1)
      setWindGust(true)
      setShakeKey(k => k + 1)
      setFeedback({ kind: 'err', text: '一阵风把路边卡片吹偏了！陈工喊住你：「放路边会吹散，服务台要对账，咱们得当面点清登记！」' })
      later(() => setWindGust(false), 900)
    }
  }

  const movePacket = packet => {
    if (movedIds.has(packet.id)) return
    const next = new Set(movedIds)
    next.add(packet.id)
    setMovedIds(next)
    sfxCount(next.size - 1)
    const total = countedTotal(next)
    if (next.size < COUNT_PACKETS.length) {
      setFeedback({ kind: 'info', text: `已移入「${packet.label}（${packet.qty} 张）」，托盘累计 ${total} 张，继续清点剩余捆。` })
    } else {
      setFeedback({ kind: 'ok', text: `4 捆全部点入托盘！请在下方勾选实际总数写入交接单。` })
    }
  }

  const confirmTotal = picked => {
    if (countConfirmed) return
    if (isCountConfirmed(picked)) {
      sfxCorrect()
      setCountConfirmed(true)
      setFeedback({ kind: 'ok', text: `核对无误：共 ${picked} 张！最后在交接单上签字并加盖交接章。` })
      later(() => { setShakeKey(0); setStage('sign') }, 520)
    } else {
      sfxWrong()
      setMistakes(m => m + 1)
      setShakeKey(k => k + 1)
      setFeedback({ kind: 'err', text: `陈工提醒：「再看一眼托盘计数，10 + 10 + 10 + 5 是多少张？」` })
    }
  }

  // SVG 签字板坐标转换
  const toPadPoint = e => {
    const svg = padRef.current
    if (!svg) return [0, 0]
    const rect = svg.getBoundingClientRect()
    const x = ((e.clientX - rect.left) / Math.max(1, rect.width)) * 320
    const y = ((e.clientY - rect.top) / Math.max(1, rect.height)) * 96
    return [Math.round(x * 10) / 10, Math.round(y * 10) / 10]
  }

  const onPadDown = e => {
    if (stamped) return
    e.currentTarget.setPointerCapture?.(e.pointerId)
    drawingRef.current = true
    const pt = toPadPoint(e)
    setStrokes(prev => [...prev, [pt]])
    sfxPen()
  }

  const onPadMove = e => {
    if (!drawingRef.current || stamped) return
    const pt = toPadPoint(e)
    setStrokes(prev => {
      if (!prev.length) return [[pt]]
      const copy = prev.slice()
      copy[copy.length - 1] = [...copy[copy.length - 1], pt]
      return copy
    })
    sfxPen()
  }

  const onPadUp = () => {
    drawingRef.current = false
  }

  const clearSignature = () => {
    if (stamped) return
    sfxTick()
    setStrokes([])
    setQuickSigned(false)
  }

  const applyQuickSign = () => {
    if (stamped) return
    sfxPen()
    setQuickSigned(true)
    setStrokes([
      [[56, 62], [78, 34], [96, 56], [116, 40], [134, 62]],
      [[154, 48], [176, 44], [192, 58], [216, 38], [248, 56], [268, 52]],
    ])
    setFeedback({ kind: 'ok', text: '已落款签字，点按下方红色印章按钮完成交接！' })
  }

  const stampAndFinish = () => {
    if (stamped || !isSignatureReady(strokes, quickSigned)) return
    setStamped(true)
    sfxStamp()
    setFeedback({ kind: 'ok', text: '红章落定！陈工挥手致谢：「辛苦啦，早高峰引导立刻开张！」' })
    later(() => {
      sfxComplete()
      if (!finishOnce.current) {
        finishOnce.current = true
        finish(buildStepSummary(1, mistakes))
      }
    }, 780)
  }

  const stepIndex = stage === 'find' ? 0 : stage === 'method' ? 1 : stage === 'count' ? 2 : 3
  const currentTotal = countedTotal(movedIds)
  const allMoved = movedIds.size === COUNT_PACKETS.length
  const canStamp = isSignatureReady(strokes, quickSigned) && !stamped
  const activePerson = STREET_PEOPLE.find(p => p.id === activePersonId)

  return (
    <div className="wlc-panel" data-reduced={reduced || undefined}>
      <ProgressRail steps={meta.substeps} current={stepIndex} place={step.name} />

      <div className={`wlc-feedback is-${feedback.kind}`} role="status" aria-live="polite">
        {feedback.text}
      </div>

      {/* 阶段 1：沿深南大道人行道找到戴工牌的同事 */}
      {stage === 'find' && (
        <div className="wlc-workarea wlc-street-stage">
          <div className="wlc-street-scene">
            <svg viewBox="0 0 960 320" className="wlc-street-bg" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
              <defs>
                <linearGradient id="wlcStSky" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#1e62a0" />
                  <stop offset="68%" stopColor="#69b5e6" />
                  <stop offset="100%" stopColor="#d2f0ff" />
                </linearGradient>
              </defs>
              <rect width="960" height="320" fill="url(#wlcStSky)" />
              {/* 远景楼群 + 平安中心 */}
              <g fill="#2d5f8d" opacity="0.58">
                <rect x="26" y="72" width="66" height="122" />
                <rect x="114" y="54" width="76" height="140" />
                <path d="M236 194 L236 48 L254 24 L274 24 L292 48 L292 194 Z" />
                <rect x="262" y="4" width="4" height="22" />
                <rect x="348" y="64" width="90" height="130" />
                <rect x="466" y="46" width="84" height="148" />
                <rect x="590" y="74" width="94" height="120" />
                <rect x="720" y="56" width="82" height="138" />
                <rect x="830" y="82" width="100" height="112" />
              </g>
              {/* 绿化带与椰树 */}
              <rect x="0" y="182" width="960" height="24" fill="#2c8d67" />
              {[82, 412, 874].map(px => (
                <g key={px} transform={`translate(${px},94)`}>
                  <path d="M0 92 Q5 48 2 0" stroke="#5b4d3e" strokeWidth="6" fill="none" />
                  <path d="M2 2 Q-30 -10 -46 14 M2 2 Q32 -12 48 12 M2 0 Q-16 -24 -36 -10 M2 0 Q18 -24 38 -10" stroke="#229068" strokeWidth="5.5" fill="none" strokeLinecap="round" />
                </g>
              ))}
              {/* 绿底路牌 */}
              <g transform="translate(26,104)">
                <rect x="64" y="42" width="6" height="60" fill="#4f667a" />
                <rect x="0" y="0" width="136" height="46" rx="6" fill="#137a4e" stroke="#eafff5" strokeWidth="2" />
                <text x="68" y="21" textAnchor="middle" fill="#fff" fontSize="13" fontWeight="800">深南大道 · 南侧</text>
                <text x="68" y="37" textAnchor="middle" fill="#c7f6e0" fontSize="10.5">益田路口引导台 →</text>
              </g>
              {/* 引导台遮阳棚（陈工所在处） */}
              <g transform="translate(555,112)">
                <rect x="14" y="36" width="6" height="84" fill="#4f677d" />
                <rect x="150" y="36" width="6" height="84" fill="#4f677d" />
                <path d="M-8 38 L85 8 L178 38 Z" fill="#0c8e8a" />
                <rect x="-8" y="36" width="186" height="18" rx="3" fill="#096b73" />
                <text x="85" y="49" textAnchor="middle" fill="#e6fffd" fontSize="11" fontWeight="800">益田路口引导台</text>
              </g>
              {/* 人行道与盲道 */}
              <rect x="0" y="204" width="960" height="116" fill="#cbd5e1" />
              <rect x="0" y="266" width="960" height="14" fill="#e7be43" />
            </svg>

            {/* 4 位可点选的街边人物 */}
            <div className="wlc-people-row" role="group" aria-label="深南大道人行道上的行人">
              {STREET_PEOPLE.map(person => {
                const asked = askedIds.has(person.id)
                const active = activePersonId === person.id
                return (
                  <button
                    key={person.id}
                    type="button"
                    className={`wlc-person-btn${active ? ' is-active' : ''}${asked && !person.isColleague ? ' is-asked' : ''}${person.isColleague && active ? ' is-found' : ''}`}
                    style={{ left: `${person.x}%` }}
                    onClick={() => talkToPerson(person)}
                  >
                    <StreetPersonFigure person={person} asked={asked} found={person.isColleague && active} />
                    <span className="wlc-person-tag">
                      {person.isColleague && active ? '✓ ' : ''}{person.name}
                    </span>
                  </button>
                )
              })}
            </div>
          </div>

          <div className="wlc-street-tip">
            {activePerson ? (
              <span><b>{activePerson.name}：</b>「{activePerson.reply}」</span>
            ) : (
              <span>观察人行道上 4 位行人，点按佩戴<b>青蓝马甲与胸前工牌</b>的引导台同事。</span>
            )}
          </div>
        </div>
      )}

      {/* 阶段 2：在引导台选择交接方式（保留 scene.step.choices / correct） */}
      {stage === 'method' && (
        <div className="wlc-workarea wlc-method-layout">
          <div className={`wlc-booth-hero${windGust ? ' is-wind' : ''}`} key={shakeKey}>
            <svg viewBox="0 0 820 200" className="wlc-booth-svg" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
              <rect width="820" height="200" fill="#133149" />
              <rect x="0" y="142" width="820" height="58" fill="#1e3c54" />
              {/* 左侧：戴工牌的陈工 + 交接台 */}
              <g transform="translate(88,28)">
                <rect x="0" y="90" width="250" height="58" rx="8" fill="#0d5b68" stroke="#36cdc5" strokeWidth="2" />
                <rect x="-8" y="80" width="266" height="14" rx="5" fill="#e9f3f8" />
                <circle cx="96" cy="30" r="18" fill="#f5cca8" />
                <path d="M78 26 Q96 8 114 26 Z" fill="#1f2e40" />
                <path d="M72 52 Q96 44 120 52 L124 82 L68 82 Z" fill="#0ea89d" />
                <rect x="88" y="58" width="16" height="19" rx="2.5" fill="#fff" stroke="#085966" strokeWidth="1.5" />
                {/* 手持交接单 */}
                <rect x="148" y="54" width="44" height="30" rx="4" fill="#fff7e3" stroke="#997646" strokeWidth="2" />
                <line x1="156" y1="64" x2="184" y2="64" stroke="#628094" strokeWidth="2" />
                <line x1="156" y1="72" x2="178" y2="72" stroke="#628094" strokeWidth="2" />
                <text x="125" y="124" textAnchor="middle" fill="#a8fff7" fontSize="14" fontWeight="800">陈工 · 引导台登记处</text>
              </g>
              {/* 右侧：有微风吹过的路边台阶 */}
              <g transform="translate(490,46)">
                <rect x="0" y="78" width="240" height="50" rx="8" fill="#4d6073" />
                <rect x="0" y="72" width="240" height="12" rx="3" fill="#8296aa" />
                <path d="M24 38 Q78 26 124 38 T220 34" stroke="#9ad7f5" strokeWidth="2.5" fill="none" strokeDasharray="10 8" className="wlc-breeze" />
                <g className={windGust ? 'wlc-card-blow' : ''} transform="translate(96,46)">
                  <rect width="38" height="24" rx="3" fill="#aef7f0" stroke="#0ea89d" strokeWidth="2" />
                </g>
                <text x="120" y="110" textAnchor="middle" fill="#d5e2ee" fontSize="13" fontWeight="700">路边空台阶（风大无看管）</text>
              </g>
            </svg>
          </div>

          <div className="wlc-method-choices" role="group" aria-label="交接方式选择">
            {step.choices.map((label, idx) => {
              const isDesk = idx === step.correct
              return (
                <button
                  key={label}
                  type="button"
                  className={`wlc-method-btn${isDesk ? ' is-desk' : ' is-curb'}`}
                  onClick={() => chooseMethod(idx)}
                >
                  <span className="wlc-method-tag">{String.fromCharCode(65 + idx)}</span>
                  <span className="wlc-method-copy">
                    <b>{label}</b>
                    <small>{isDesk ? '与戴工牌的陈工核对捆数并签收归档' : '直接搁在路口花坛旁，省事转身离开'}</small>
                  </span>
                </button>
              )
            })}
          </div>
        </div>
      )}

      {/* 阶段 3：逐捆清点换乘卡并确认总数 */}
      {stage === 'count' && (
        <div className="wlc-workarea wlc-count-layout">
          <div className="wlc-count-columns">
            <div className="wlc-count-zone">
              <h4>你的迎宾袋（点按每捆移入托盘）</h4>
              <div className="wlc-packet-grid">
                {COUNT_PACKETS.map(pkt => {
                  const moved = movedIds.has(pkt.id)
                  return (
                    <button
                      key={pkt.id}
                      type="button"
                      disabled={moved}
                      className={`wlc-packet-btn${moved ? ' is-moved' : ''}`}
                      onClick={() => movePacket(pkt)}
                    >
                      <span className="wlc-packet-stack" aria-hidden="true">
                        <i />
                        <i />
                      </span>
                      <b>{pkt.label}</b>
                      <em>{moved ? '已点入托盘' : `${pkt.qty} 张`}</em>
                    </button>
                  )
                })}
              </div>
            </div>

            <div className="wlc-count-zone is-tray">
              <h4>陈工的清点托盘</h4>
              <div className="wlc-tray-box">
                <div className="wlc-tray-piles">
                  {COUNT_PACKETS.filter(p => movedIds.has(p.id)).map(p => (
                    <span key={p.id} className="wlc-tray-chip">{p.label} · {p.qty}张</span>
                  ))}
                  {movedIds.size === 0 && <span className="wlc-tray-empty">点左侧卡片捆开始逐捆清点</span>}
                </div>
                <div className="wlc-tray-meter">
                  <span>托盘当前计数</span>
                  <strong>{currentTotal} <em>张</em></strong>
                  <small>已移入 {movedIds.size} / {COUNT_PACKETS.length} 捆</small>
                </div>
              </div>
            </div>
          </div>

          <div className={`wlc-count-verify${allMoved ? ' is-ready' : ''}${shakeKey ? ' wlc-shake' : ''}`} key={shakeKey}>
            <span>{allMoved ? '点清完成！勾选实际总数记入交接单：' : '先将全部 4 捆卡片点入托盘后，再核对总数。'}</span>
            <div className="wlc-count-opts">
              {COUNT_OPTIONS.map(num => (
                <button
                  key={num}
                  type="button"
                  disabled={!allMoved || countConfirmed}
                  className="wlc-num-btn"
                  onClick={() => confirmTotal(num)}
                >
                  {num} 张
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* 阶段 4：签字并盖交接章 */}
      {stage === 'sign' && (
        <div className="wlc-workarea wlc-sign-layout">
          <div className={`wlc-slip${stamped ? ' is-stamped' : ''}`}>
            <div className="wlc-slip-head">
              <div>
                <small>FUTIAN STATION · HANDOVER FORM</small>
                <h3>福田站出行服务台 · 物料交接单</h3>
              </div>
              <span className="wlc-slip-no">单号 FT-0901</span>
            </div>

            <div className="wlc-slip-grid">
              <div><label>交接物资</label><b>会展中心换乘指南</b></div>
              <div><label>清点数量</label><b>35 张（已点清）</b></div>
              <div><label>交接地点</label><b>益田路口 · 引导台</b></div>
              <div><label>接收同事</label><b>陈工（工号 FT-082）</b></div>
            </div>

            <div className="wlc-sign-box">
              <div className="wlc-sign-bar">
                <span>交接人签字（手写滑划，或点右侧一键落款）</span>
                <div className="wlc-sign-tools">
                  <button type="button" className="wlc-mini-btn" disabled={stamped} onClick={clearSignature}>
                    重写
                  </button>
                  <button type="button" className="wlc-mini-btn is-fill" disabled={stamped} onClick={applyQuickSign}>
                    一键落款签字
                  </button>
                </div>
              </div>

              <svg
                ref={padRef}
                viewBox="0 0 320 96"
                className="wlc-pad"
                role="img"
                aria-label="签字手写区"
                onPointerDown={onPadDown}
                onPointerMove={onPadMove}
                onPointerUp={onPadUp}
                onPointerCancel={onPadUp}
              >
                <line x1="16" y1="74" x2="304" y2="74" stroke="#cbd5e1" strokeWidth="1.5" strokeDasharray="5 5" />
                {strokes.length === 0 && (
                  <text x="160" y="52" textAnchor="middle" fill="#94a3b8" fontSize="13">在此处拖动签字，或点上方「一键落款签字」</text>
                )}
                {strokes.map((pts, i) => (
                  <polyline
                    key={i}
                    fill="none"
                    stroke="#102a43"
                    strokeWidth="3.2"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    points={pts.map(p => p.join(',')).join(' ')}
                  />
                ))}
              </svg>
            </div>

            {stamped && (
              <div className="wlc-seal" aria-label="已交接印章">
                <span>福田站迎宾</span>
                <b>已交接</b>
                <small>益田路口</small>
              </div>
            )}
          </div>

          <div className="wlc-sign-footer">
            <button
              type="button"
              className="wlc-stamp-btn"
              disabled={!canStamp}
              onClick={stampAndFinish}
            >
              {stamped ? '✓ 已盖章归档' : canStamp ? '加盖红章 · 完成交接' : '请先在上方签字'}
            </button>
          </div>
        </div>
      )}
    </div>
  )
}

export default function Panel({ scene, finish, reduced }) {
  const { index, meta, step } = resolveStep(scene)
  if (index === 0) return <WelcomeStep0 step={step} meta={meta} finish={finish} reduced={reduced} />
  return <WelcomeStep1 step={step} meta={meta} finish={finish} reduced={reduced} />
}
