// 展会签到与引导（委托 · 3 个环节完整交互场景）
// 环节 0：平板用临时账号登录签到系统并同步名单
// 环节 1：入口拉隔离带、亮导视牌，现场分流两列人流
// 环节 2：收班清点未签到人数、提交真实报表并注销临时账号
import { useRef, useState } from 'react'
import Intro from './Intro.jsx'
import Outro from './Outro.jsx'
import World from './World.jsx'
import { NorthGateArt, ServiceDeskArt, TabletDeskArt } from './SceneArt.jsx'
import {
  CLOSING_ABSENT,
  CLOSING_ARRIVED,
  CLOSING_ROSTER,
  CLOSING_TOTAL,
  EXPECTED_ACCOUNT,
  EXPECTED_PIN,
  EXPO_VISITORS,
  GATE_PROPS,
  HALL_BATCHES,
  TEMP_ACCOUNTS,
  absentCount,
  buildFinishPayload,
  checkTempLogin,
  checkVisitorLane,
  computeFlowScore,
  isChoiceCorrect,
  resolveStep,
  syncedGuestTotal,
} from './logic.js'
import { sfxBelt, sfxOk, sfxStamp, sfxTap, sfxWarn } from './sound.js'
import './expo.css'

export const meta = {
  title: '展会签到与引导',
  place: '会展中心',
  introMs: 2600,
  outroMs: 2000,
  done: '本环节完成',
}

export { Intro, Outro, World }

function SubHeader({ step, subLabels, phase }) {
  return (
    <div className="ex-subbar">
      <div className="ex-subbar-title">
        <span className="ex-step-badge">环节 {step.index + 1} / 3</span>
        <strong>{step.title}</strong>
        <span>{step.name}</span>
      </div>
      <div className="ex-dots" aria-label="当前步骤进度">
        {subLabels.map((label, i) => (
          <span
            key={label}
            className={'ex-dot' + (i < phase ? ' is-done' : i === phase ? ' is-active' : '')}
          >
            {i < phase ? '✓ ' : `${i + 1}. `}{label}
          </span>
        ))}
      </div>
    </div>
  )
}

// ---- 环节 0：接收电子名单（会展中心站 · D 口）----
function Step0Panel({ step, finish, reduced }) {
  const [phase, setPhase] = useState(0) // 0: 规范选择 → 1: 模拟登录 → 2: 同步名单
  const [choiceMiss, setChoiceMiss] = useState(-1)
  const [accountId, setAccountId] = useState('')
  const [acctMiss, setAcctMiss] = useState('')
  const [pin, setPin] = useState('')
  const [pinShake, setPinShake] = useState(false)
  const [synced, setSynced] = useState({})
  const [status, setStatus] = useState({ tone: '', text: '先确认临时工作人员的正确准备方式。' })
  const [mistakes, setMistakes] = useState(0)
  const doneRef = useRef(false)

  const totalSynced = syncedGuestTotal(synced)
  const allSynced = HALL_BATCHES.every(h => synced[h.id])

  const pickChoice = i => {
    if (isChoiceCorrect(step, i)) {
      sfxOk()
      setChoiceMiss(-1)
      setPhase(1)
      setStatus({ tone: 'ok', text: '正确！来宾名单只能在签到平板用临时账号打开，请照工牌登录。' })
    } else {
      sfxWarn()
      setChoiceMiss(i)
      setMistakes(m => m + 1)
      setStatus({ tone: 'warn', text: '来宾名单含隐私信息，严禁外发到聊天群！请选择登录临时账号。' })
    }
  }

  const pickAccount = acc => {
    setAccountId(acc.id)
    if (acc.valid) {
      sfxOk()
      setAcctMiss('')
      setStatus({ tone: 'ok', text: `已选定 ${acc.id}，再按工牌输入 4 位动态口令 ${EXPECTED_PIN}。` })
    } else {
      sfxWarn()
      setAcctMiss(acc.id)
      setMistakes(m => m + 1)
      setStatus({ tone: 'warn', text: `${acc.id}（${acc.tag}）无法使用，请对照工牌选择 ${EXPECTED_ACCOUNT}。` })
    }
  }

  const verifyLogin = (nextAcct, nextPin) => {
    const res = checkTempLogin(nextAcct, nextPin)
    if (res.ok) {
      sfxOk()
      setPhase(2)
      setStatus({ tone: 'ok', text: '登录成功！点按下方三个展厅，拉取并核对电子名单。' })
    } else {
      sfxWarn()
      setMistakes(m => m + 1)
      setPin('')
      setPinShake(true)
      setTimeout(() => setPinShake(false), 320)
      setStatus({ tone: 'warn', text: res.reason })
    }
  }

  const pressDigit = d => {
    if (pin.length >= 4) return
    sfxTap()
    const next = pin + d
    setPin(next)
    if (next.length === 4) {
      verifyLogin(accountId, next)
    }
  }

  const toggleHall = hall => {
    if (synced[hall.id]) return
    sfxOk()
    const next = { ...synced, [hall.id]: true }
    setSynced(next)
    const sum = syncedGuestTotal(next)
    setStatus({
      tone: 'ok',
      text: sum >= 42
        ? '三个场馆共 42 位来宾名单全部同步完成，点击下方按钮确认就绪！'
        : `已同步 ${hall.name}（${hall.count} 人），当前合计 ${sum} / 42 人。`,
    })
  }

  const complete = () => {
    if (doneRef.current || !allSynced) return
    doneRef.current = true
    sfxStamp()
    finish(buildFinishPayload(0, mistakes))
  }

  return (
    <div className={'ex-root' + (reduced ? ' is-reduced' : '')}>
      <SubHeader step={step} subLabels={['确认方式', '平板登录', '同步名单']} phase={phase} />
      <div className="ex-layout">
        <div className="ex-visual">
          <div className="ex-canvas-wrap">
            <TabletDeskArt
              phase={phase}
              choiceMiss={choiceMiss >= 0}
              accountId={accountId}
              pin={pin}
              synced={synced}
              syncedTotal={totalSynced}
              reduced={reduced}
            />
          </div>
          <div className={'ex-status-strip' + (status.tone ? ' is-' + status.tone : '')} role="status">
            {status.text}
          </div>
        </div>

        <div className="ex-console">
          {phase === 0 && (
            <div className="ex-card">
              <div className="ex-card-head">
                <h3>现场准备判断</h3>
                <small>第 1 步 / 共 3 步</small>
              </div>
              <p className="ex-prompt">{step.brief}</p>
              <div className="ex-choices">
                {step.choices.map((c, i) => (
                  <button
                    key={c}
                    type="button"
                    className={'ex-choice' + (choiceMiss === i ? ' is-miss ex-shake' : '')}
                    onClick={() => pickChoice(i)}
                  >
                    <b>{String.fromCharCode(65 + i)}</b>
                    <span>{c}</span>
                  </button>
                ))}
              </div>
            </div>
          )}

          {phase === 1 && (
            <div className="ex-card">
              <div className="ex-card-head">
                <h3>登录签到平板（模拟）</h3>
                <small>不涉及真实个人信息</small>
              </div>
              <div className="ex-badge-hint">
                <span>工牌凭证</span>
                <strong>{EXPECTED_ACCOUNT} · 口令 {EXPECTED_PIN}</strong>
              </div>
              <div className="ex-pill-row" role="group" aria-label="选择临时工号">
                {TEMP_ACCOUNTS.map(acc => (
                  <button
                    key={acc.id}
                    type="button"
                    className={
                      'ex-acct-pill' +
                      (accountId === acc.id ? ' is-sel' : '') +
                      (acctMiss === acc.id ? ' is-miss ex-shake' : '')
                    }
                    onClick={() => pickAccount(acc)}
                  >
                    <span>{acc.id}</span>
                    <small>{acc.tag}</small>
                  </button>
                ))}
              </div>
              <div className={'ex-pin-slots' + (pinShake ? ' ex-shake' : '')} aria-label="已输入的口令">
                {[0, 1, 2, 3].map(i => (
                  <span key={i} className={'ex-pin-slot' + (pin[i] ? ' is-filled' : '')}>
                    {pin[i] || '•'}
                  </span>
                ))}
              </div>
              <div className="ex-keypad" role="group" aria-label="模拟数字键盘">
                {['1', '2', '3', '4', '5', '6', '7', '8', '9'].map(d => (
                  <button key={d} type="button" className="ex-key" onClick={() => pressDigit(d)}>{d}</button>
                ))}
                <button
                  type="button"
                  className="ex-key is-fn"
                  onClick={() => { sfxTap(); setPin('') }}
                >
                  清空
                </button>
                <button type="button" className="ex-key" onClick={() => pressDigit('0')}>0</button>
                <button
                  type="button"
                  className="ex-key is-fn"
                  onClick={() => { sfxTap(); setPin(p => p.slice(0, -1)) }}
                >
                  退格
                </button>
              </div>
            </div>
          )}

          {phase === 2 && (
            <div className="ex-card">
              <div className="ex-card-head">
                <h3>拉取各展厅电子名单</h3>
                <small>{totalSynced} / 42 人</small>
              </div>
              <div className="ex-progress-line">
                <i style={{ width: `${Math.round((totalSynced / 42) * 100)}%` }} />
              </div>
              <p className="ex-prompt">依次点按下方场馆，核验加密签到数据包。</p>
              <div className="ex-list">
                {HALL_BATCHES.map(h => {
                  const done = !!synced[h.id]
                  return (
                    <button
                      key={h.id}
                      type="button"
                      disabled={done}
                      className={'ex-item-btn' + (done ? ' is-done' : '')}
                      onClick={() => toggleHall(h)}
                    >
                      <div className="ex-item-main">
                        <strong>{h.name}</strong>
                        <small>编号 {h.code} · {h.count} 位来宾</small>
                      </div>
                      <span className="ex-item-tag">{done ? '✓ 已同步' : '拉取名单'}</span>
                    </button>
                  )
                })}
              </div>
              <button type="button" className="ex-primary" disabled={!allSynced} onClick={complete}>
                {allSynced ? '确认名单就绪，前往北门' : '请先同步全部三个展厅'}
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  )
}

// ---- 环节 1：布置入口（会展中心 · 北门）----
function Step1Panel({ step, finish, reduced }) {
  const [phase, setPhase] = useState(0) // 0: 分流策略 → 1: 摆隔离带与立牌 → 2: 引导人流
  const [choiceMiss, setChoiceMiss] = useState(-1)
  const [placed, setPlaced] = useState({})
  const [cursor, setCursor] = useState(0)
  const [passed, setPassed] = useState([])
  const [wrongBubble, setWrongBubble] = useState(false)
  const [status, setStatus] = useState({ tone: '', text: '观众正在涌来，先决定北门入口的排队方案。' })
  const [mistakes, setMistakes] = useState(0)
  const doneRef = useRef(false)

  const allPlaced = GATE_PROPS.every(p => placed[p.id])
  const currentVisitor = phase === 2 ? EXPO_VISITORS[cursor] || null : null
  const allGuided = phase === 2 && cursor >= EXPO_VISITORS.length
  const flowScore = phase === 0
    ? (choiceMiss >= 0 ? 28 : 50)
    : phase === 1
      ? 55 + Object.keys(placed).length * 10
      : computeFlowScore(passed.length, mistakes)

  const pickChoice = i => {
    if (isChoiceCorrect(step, i)) {
      sfxOk()
      setChoiceMiss(-1)
      setPhase(1)
      setStatus({ tone: 'ok', text: '方案明确！点左侧画面或右侧按钮，拉开两列隔离带并点亮导视牌。' })
    } else {
      sfxWarn()
      setChoiceMiss(i)
      setMistakes(m => m + 1)
      setStatus({ tone: 'warn', text: '预约和现场登记耗时差很多，全部挤一个闸机口立刻会堵死！' })
    }
  }

  const placeProp = propId => {
    if (placed[propId]) return
    sfxBelt()
    const next = { ...placed, [propId]: true }
    setPlaced(next)
    const count = Object.keys(next).length
    if (count >= GATE_PROPS.length) {
      setStatus({ tone: 'ok', text: '双通道隔离带和导视牌全部就位！点击「开始放行」测试人流。' })
    } else {
      setStatus({ tone: 'ok', text: `已布置 ${count} / ${GATE_PROPS.length} 项入口设施，继续完成剩余项。` })
    }
  }

  const guideToLane = lane => {
    if (!currentVisitor) return
    const res = checkVisitorLane(currentVisitor, lane)
    if (res.ok) {
      sfxOk()
      setWrongBubble(false)
      const nextPassed = [...passed, currentVisitor]
      setPassed(nextPassed)
      const nextCursor = cursor + 1
      setCursor(nextCursor)
      setStatus({
        tone: 'ok',
        text: nextCursor >= EXPO_VISITORS.length
          ? '5 位先导观众全部顺畅分流，两列秩序井然，可以收工！'
          : res.msg,
      })
    } else {
      sfxWarn()
      setWrongBubble(true)
      setMistakes(m => m + 1)
      setStatus({ tone: 'warn', text: res.msg })
    }
  }

  const complete = () => {
    if (doneRef.current || !allGuided) return
    doneRef.current = true
    sfxStamp()
    finish(buildFinishPayload(1, mistakes))
  }

  return (
    <div className={'ex-root' + (reduced ? ' is-reduced' : '')}>
      <SubHeader step={step} subLabels={['分流策略', '摆隔离带', '引导人流']} phase={phase} />
      <div className="ex-layout">
        <div className="ex-visual">
          <div className="ex-canvas-wrap">
            <NorthGateArt
              phase={phase}
              choiceMiss={choiceMiss >= 0}
              placed={placed}
              onPlaceProp={placeProp}
              currentVisitor={currentVisitor}
              passedList={passed}
              wrongBubble={wrongBubble}
              flowScore={flowScore}
              reduced={reduced}
            />
          </div>
          <div className={'ex-status-strip' + (status.tone ? ' is-' + status.tone : '')} role="status">
            {status.text}
          </div>
        </div>

        <div className="ex-console">
          {phase === 0 && (
            <div className="ex-card">
              <div className="ex-card-head">
                <h3>入口分流方案</h3>
                <small>第 1 步 / 共 3 步</small>
              </div>
              <p className="ex-prompt">{step.brief}</p>
              <div className="ex-choices">
                {step.choices.map((c, i) => (
                  <button
                    key={c}
                    type="button"
                    className={'ex-choice' + (choiceMiss === i ? ' is-miss ex-shake' : '')}
                    onClick={() => pickChoice(i)}
                  >
                    <b>{String.fromCharCode(65 + i)}</b>
                    <span>{c}</span>
                  </button>
                ))}
              </div>
            </div>
          )}

          {phase === 1 && (
            <div className="ex-card">
              <div className="ex-card-head">
                <h3>拉隔离带 · 设导视牌</h3>
                <small>{Object.keys(placed).length} / {GATE_PROPS.length}</small>
              </div>
              <p className="ex-prompt">点按下方设施（或直接点画面虚线框），把预约与登记两列彻底分开。</p>
              <div className="ex-list">
                {GATE_PROPS.map(p => {
                  const done = !!placed[p.id]
                  return (
                    <button
                      key={p.id}
                      type="button"
                      disabled={done}
                      className={'ex-item-btn' + (done ? ' is-done' : '')}
                      onClick={() => placeProp(p.id)}
                    >
                      <div className="ex-item-main">
                        <strong>{p.label}</strong>
                        <small>{p.lane}</small>
                      </div>
                      <span className="ex-item-tag">{done ? '✓ 已就位' : '点击布置'}</span>
                    </button>
                  )
                })}
              </div>
              <button
                type="button"
                className="ex-primary"
                disabled={!allPlaced}
                onClick={() => {
                  sfxOk()
                  setPhase(2)
                  setStatus({ tone: 'ok', text: '双通道开放！按来宾凭证引导到对应队列，观察人流顺不顺。' })
                }}
              >
                {allPlaced ? '开放入口，引导早高峰人流' : '先完成三处隔离带与导视牌'}
              </button>
            </div>
          )}

          {phase === 2 && (
            <div className="ex-card">
              <div className="ex-card-head">
                <h3>现场分流实测</h3>
                <small>已放行 {passed.length} / {EXPO_VISITORS.length} 人</small>
              </div>
              <div className="ex-progress-line">
                <i style={{ width: `${Math.round((passed.length / EXPO_VISITORS.length) * 100)}%` }} />
              </div>

              {currentVisitor ? (
                <>
                  <div className={'ex-visitor-card' + (wrongBubble ? ' ex-shake' : '')}>
                    <div className="ex-visitor-top">
                      <strong>{currentVisitor.label}</strong>
                      <span className={'ex-vtag ' + (currentVisitor.lane === 1 ? 'is-book' : 'is-walk')}>
                        {currentVisitor.tag}
                      </span>
                    </div>
                    <p className="ex-prompt">{currentVisitor.detail}</p>
                  </div>
                  <div className="ex-lane-btns">
                    <button type="button" className="ex-lane-btn is-book" onClick={() => guideToLane(1)}>
                      <span>← 预约列</span>
                      <small>扫码快速闸机</small>
                    </button>
                    <button type="button" className="ex-lane-btn is-walk" onClick={() => guideToLane(2)}>
                      <span>现场登记列 →</span>
                      <small>填表领取临时证</small>
                    </button>
                  </div>
                </>
              ) : (
                <>
                  <p className="ex-prompt">
                    两列人流顺畅通行，通畅度 <strong>{flowScore}%</strong>，闸机前零拥堵！
                  </p>
                  <button type="button" className="ex-primary" onClick={complete}>
                    确认入口畅通，交接北门
                  </button>
                </>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  )
}

// ---- 环节 2：收班交接（会展中心 · 服务台）----
function Step2Panel({ step, finish, reduced }) {
  const [phase, setPhase] = useState(0) // 0: 清点未签到 → 1: 收班规范选择 → 2: 提交报表并注销
  const [marked, setMarked] = useState([])
  const [guestMiss, setGuestMiss] = useState('')
  const [choiceMiss, setChoiceMiss] = useState(-1)
  const [submitted, setSubmitted] = useState(false)
  const [loggedOut, setLoggedOut] = useState(false)
  const [status, setStatus] = useState({ tone: '', text: '闭馆前先核对尾批名单，点出尚未签到的 3 位来宾。' })
  const [mistakes, setMistakes] = useState(0)
  const doneRef = useRef(false)

  const counted = absentCount(marked)
  const countReady = counted === CLOSING_ABSENT

  const tapGuest = guest => {
    if (guest.arrived) {
      sfxWarn()
      setGuestMiss(guest.id)
      setMistakes(m => m + 1)
      setStatus({ tone: 'warn', text: `${guest.name}（${guest.id}）已扫码入场，请只点选标有「未到场」的来宾。` })
      setTimeout(() => setGuestMiss(''), 320)
      return
    }
    if (marked.includes(guest.id)) return
    sfxOk()
    const next = [...marked, guest.id]
    setMarked(next)
    const c = absentCount(next)
    setStatus({
      tone: 'ok',
      text: c >= CLOSING_ABSENT
        ? `已核实全部 ${CLOSING_ABSENT} 位未签到人员（实到 ${CLOSING_ARRIVED} / 总计 ${CLOSING_TOTAL}），进入下一步确认！`
        : `已登记 ${guest.name} 为未签到（${c} / ${CLOSING_ABSENT}）。`,
    })
  }

  const pickChoice = i => {
    if (isChoiceCorrect(step, i)) {
      sfxOk()
      setChoiceMiss(-1)
      setPhase(2)
      setStatus({ tone: 'ok', text: '规范无误！请先提交实际签到人数，再注销临时账号并归还工牌。' })
    } else {
      sfxWarn()
      setChoiceMiss(i)
      setMistakes(m => m + 1)
      setStatus({ tone: 'warn', text: '绝不能替未到场来宾补签！会务安保和统计必须以实际到场人数为准。' })
    }
  }

  const submitReport = () => {
    if (submitted) return
    sfxOk()
    setSubmitted(true)
    setStatus({ tone: 'ok', text: `实际报表（实到 ${CLOSING_ARRIVED} / 未签 ${CLOSING_ABSENT}）已归档！最后一步：注销临时账号。` })
  }

  const logoutAccount = () => {
    if (!submitted || loggedOut || doneRef.current) return
    doneRef.current = true
    setLoggedOut(true)
    sfxStamp()
    setStatus({ tone: 'ok', text: '临时账号 EXPO-042 已安全注销，工牌归还到位！' })
    setTimeout(() => {
      finish(buildFinishPayload(2, mistakes))
    }, reduced ? 120 : 520)
  }

  return (
    <div className={'ex-root' + (reduced ? ' is-reduced' : '')}>
      <SubHeader step={step} subLabels={['清点未签', '规范确认', '提交注销']} phase={phase} />
      <div className="ex-layout">
        <div className="ex-visual">
          <div className="ex-canvas-wrap">
            <ServiceDeskArt
              phase={phase}
              countedAbsent={counted}
              choiceMiss={choiceMiss >= 0}
              submitted={submitted}
              loggedOut={loggedOut}
            />
          </div>
          <div className={'ex-status-strip' + (status.tone ? ' is-' + status.tone : '')} role="status">
            {status.text}
          </div>
        </div>

        <div className="ex-console">
          {phase === 0 && (
            <div className="ex-card">
              <div className="ex-card-head">
                <h3>清点未签到人数</h3>
                <small>已标出 {counted} / {CLOSING_ABSENT} 人</small>
              </div>
              <p className="ex-prompt">点选下方所有「未到场」来宾计入未签统计，已到场的不要误标。</p>
              <div className="ex-roster-grid">
                {CLOSING_ROSTER.map(g => {
                  const isMarked = marked.includes(g.id)
                  return (
                    <button
                      key={g.id}
                      type="button"
                      className={
                        'ex-guest-chip' +
                        (g.arrived ? ' is-arrived' : ' is-absent') +
                        (isMarked ? ' is-marked' : '') +
                        (guestMiss === g.id ? ' is-miss ex-shake' : '')
                      }
                      onClick={() => tapGuest(g)}
                    >
                      <strong>{g.name}</strong>
                      <small>{g.id} · {g.arrived ? '已签到' : isMarked ? '✓ 已计未签' : '未到场'}</small>
                    </button>
                  )
                })}
              </div>
              <button
                type="button"
                className="ex-primary is-warm"
                disabled={!countReady}
                onClick={() => {
                  sfxOk()
                  setPhase(1)
                  setStatus({ tone: 'ok', text: '清点无误：实到 39 人、未签 3 人。请确认收班交接做法。' })
                }}
              >
                {countReady ? '确认清点结果（未签 3 人）' : `还差 ${CLOSING_ABSENT - counted} 位未签到人员待点选`}
              </button>
            </div>
          )}

          {phase === 1 && (
            <div className="ex-card">
              <div className="ex-card-head">
                <h3>收班交接处理</h3>
                <small>第 2 步 / 共 3 步</small>
              </div>
              <p className="ex-prompt">{step.brief}</p>
              <div className="ex-choices">
                {step.choices.map((c, i) => (
                  <button
                    key={c}
                    type="button"
                    className={'ex-choice' + (choiceMiss === i ? ' is-miss ex-shake' : '')}
                    onClick={() => pickChoice(i)}
                  >
                    <b>{String.fromCharCode(65 + i)}</b>
                    <span>{c}</span>
                  </button>
                ))}
              </div>
            </div>
          )}

          {phase === 2 && (
            <div className="ex-card">
              <div className="ex-card-head">
                <h3>提交报表并注销账号</h3>
                <small>第 3 步 / 共 3 步</small>
              </div>
              <p className="ex-prompt">按顺序完成收班两项动作，确保数据真实、临时权限不留隐患。</p>
              <div className="ex-list">
                <button
                  type="button"
                  disabled={submitted}
                  className={'ex-item-btn' + (submitted ? ' is-done' : '')}
                  onClick={submitReport}
                >
                  <div className="ex-item-main">
                    <strong>1. 提交实际签到人数报表</strong>
                    <small>总计 {CLOSING_TOTAL} · 实到 {CLOSING_ARRIVED} · 未签 {CLOSING_ABSENT}</small>
                  </div>
                  <span className="ex-item-tag">{submitted ? '✓ 已提交' : '点击提交'}</span>
                </button>
                <button
                  type="button"
                  disabled={!submitted || loggedOut}
                  className={'ex-item-btn' + (loggedOut ? ' is-done' : '')}
                  onClick={logoutAccount}
                >
                  <div className="ex-item-main">
                    <strong>2. 注销临时账号并归还工牌</strong>
                    <small>登出 {EXPECTED_ACCOUNT} · 清空平板本地缓存</small>
                  </div>
                  <span className="ex-item-tag">{loggedOut ? '✓ 已注销' : submitted ? '点击注销' : '先提交报表'}</span>
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  )
}

export function Panel({ scene, finish, reduced }) {
  const step = resolveStep(scene)
  if (step.index === 0) return <Step0Panel key="s0" step={step} finish={finish} reduced={reduced} />
  if (step.index === 1) return <Step1Panel key="s1" step={step} finish={finish} reduced={reduced} />
  return <Step2Panel key="s2" step={step} finish={finish} reduced={reduced} />
}
