// 环节 0：签订拍摄单（购物公园品牌店前台）
// 交互：1. 核对并勾选拍摄范围条款（排除肖像/越界红线）→ 2. 店长口头确认原题选项 → 3. 签字盖章生效
import { useEffect, useRef, useState } from 'react'
import { CONTRACT_ITEMS, checkContractClauses } from './logic.js'
import { playCheck, playErr, playStamp, playTap } from './sound.js'

export default function StepContract({ scene, finish, reduced }) {
  const step = scene?.step || {}
  const choices = step.choices || ['直接拍顾客试穿', '确认商品和用途，避开顾客面部']
  const correctIdx = typeof step.correct === 'number' ? step.correct : 1

  const [checked, setChecked] = useState({})
  const [stage, setStage] = useState(0) // 0: 勾选条款, 1: 店长确认原题, 2: 签字盖章
  const [wrongChoice, setWrongChoice] = useState(-1)
  const [choiceOk, setChoiceOk] = useState(false)
  const [stamped, setStamped] = useState(false)
  const [warnShake, setWarnShake] = useState(false)
  const timerRef = useRef(null)

  useEffect(() => () => clearTimeout(timerRef.current), [])

  const clauseState = checkContractClauses(checked)
  const badCustomer = !!checked.customer
  const goodsOk = !!checked.goods
  const privacyOk = !!checked.privacy && !badCustomer
  const usageOk = !!checked.usage

  function toggleItem(item) {
    if (stamped) return
    const nextVal = !checked[item.id]
    const next = { ...checked, [item.id]: nextVal }
    setChecked(next)
    if (nextVal && !item.required) {
      playErr()
      setWarnShake(true)
      setTimeout(() => setWarnShake(false), 380)
    } else if (nextVal) {
      const st = checkContractClauses(next)
      if (st.pass) playCheck()
      else playTap()
    } else {
      playTap()
    }
  }

  function nextToConfirm() {
    if (!clauseState.pass) {
      playErr()
      return
    }
    playCheck()
    setStage(1)
  }

  function pickChoice(i) {
    if (stamped) return
    if (i === correctIdx) {
      playCheck()
      setWrongChoice(-1)
      setChoiceOk(true)
      setStage(2)
    } else {
      playErr()
      setWrongChoice(i)
    }
  }

  function doStamp() {
    if (stamped) return
    setStamped(true)
    playStamp()
    timerRef.current = setTimeout(() => {
      finish({
        title: '拍摄单已签署生效',
        note: '明确仅拍店内商品与用途，全程避开顾客面部。',
      })
    }, reduced ? 280 : 920)
  }

  return (
    <div className="sph-wrap sph-split">
      {/* 左侧/顶部：品牌店前台互动插画 */}
      <section className="sph-visual" aria-label="购物公园品牌店前台场景">
        <div className="sph-scene-badge">
          <span>购物公园 · 品牌店前台</span>
          <b>步骤 {stage + 1} / 3</b>
        </div>
        <svg className="sph-svg" viewBox="0 0 540 360" preserveAspectRatio="xMidYMid meet">
          <defs>
            <linearGradient id="sphCounterBg" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#1b2333" />
              <stop offset="70%" stopColor="#282634" />
              <stop offset="100%" stopColor="#191822" />
            </linearGradient>
            <radialGradient id="sphWarmGlow" cx="50%" cy="20%" r="65%">
              <stop offset="0%" stopColor="#ffe5ad" stopOpacity="0.45" />
              <stop offset="100%" stopColor="#ffe5ad" stopOpacity="0" />
            </radialGradient>
          </defs>
          <rect width="540" height="360" fill="url(#sphCounterBg)" />
          <ellipse cx="145" cy="95" rx="120" ry="90" fill="url(#sphWarmGlow)" />
          <ellipse cx="410" cy="95" rx="115" ry="90" fill="url(#sphWarmGlow)" />

          {/* 左侧：当季商品展示区 */}
          <g>
            <rect x="28" y="54" width="186" height="148" rx="10" fill="#212838" stroke={goodsOk ? '#6ee6b0' : '#404c63'} strokeWidth={goodsOk ? '2.5' : '1.5'} />
            <line x1="48" y1="84" x2="194" y2="84" stroke="#c8a878" strokeWidth="3.5" />
            {/* 三件陈列商品 */}
            <path d="M62 94 L76 84 L90 94 L94 156 L58 156 Z" fill="#7c5f8d" />
            <path d="M106 94 L120 84 L134 94 L138 156 L102 156 Z" fill="#4f6c91" />
            <rect x="150" y="114" width="34" height="38" rx="6" fill="#bd7d4d" />
            <path d="M159 114 C159 101 175 101 175 114" fill="none" stroke="#e4b082" strokeWidth="3" />
            <text x="121" y="188" textAnchor="middle" fill={goodsOk ? '#86f2c2' : '#9aa9be'} fontSize="12" fontWeight="700">
              {goodsOk ? '✓ 纳入拍摄范围 · 商品陈列' : '当季服饰与包袋陈列区'}
            </text>
          </g>

          {/* 右侧：店内顾客区（肖像保护状态实时可视化） */}
          <g className={warnShake ? 'sph-shake' : ''}>
            <rect
              x="236" y="54" width="176" height="148" rx="10"
              fill={badCustomer ? 'rgba(196, 56, 56, 0.22)' : '#1e2534'}
              stroke={badCustomer ? '#ff7474' : privacyOk ? '#6ee6b0' : '#404c63'}
              strokeWidth={badCustomer || privacyOk ? '2.5' : '1.5'}
              strokeDasharray={privacyOk ? '6 4' : undefined}
            />
            {/* 两位逛店顾客剪影 */}
            <g opacity={privacyOk ? 0.35 : 0.88}>
              <circle cx="294" cy="102" r="14" fill="#d2b49d" />
              <path d="M274 166 C274 134 314 134 314 166 Z" fill="#52647d" />
              <circle cx="352" cy="108" r="13" fill="#d8beaa" />
              <path d="M333 166 C333 138 371 138 371 166 Z" fill="#6b5e7a" />
            </g>
            {/* 避让/警告徽章 */}
            {badCustomer && (
              <g>
                <rect x="252" y="122" width="144" height="28" rx="6" fill="#b82f2f" />
                <text x="324" y="140" textAnchor="middle" fill="#fff" fontSize="11.5" fontWeight="700">! 未获顾客肖像授权</text>
              </g>
            )}
            {privacyOk && (
              <g>
                <rect x="256" y="122" width="136" height="28" rx="6" fill="rgba(26, 114, 78, 0.9)" />
                <text x="324" y="140" textAnchor="middle" fill="#c8ffea" fontSize="11.5" fontWeight="700">✓ 已避开顾客面部</text>
              </g>
            )}
            <text x="324" y="188" textAnchor="middle" fill={badCustomer ? '#ff9d9d' : privacyOk ? '#86f2c2' : '#9aa9be'} fontSize="11.5">
              店内逛店顾客（非授权区）
            </text>
          </g>

          {/* 右边缘：品牌店长立绘 */}
          <g transform="translate(432, 64)">
            <circle cx="42" cy="36" r="20" fill="#e5c4a8" />
            <path d="M24 28 C26 10 58 10 60 28 C52 20 32 20 24 28 Z" fill="#2c2426" />
            <circle cx="36" cy="36" r="2.2" fill="#241e20" />
            <circle cx="48" cy="36" r="2.2" fill="#241e20" />
            <path d={choiceOk ? 'M36 45 Q42 51 48 45' : 'M37 46 L47 46'} fill="none" stroke="#6c453a" strokeWidth="2" strokeLinecap="round" />
            <path d="M12 138 C12 80 72 80 72 138 Z" fill="#2d3b52" />
            <rect x="31" y="96" width="22" height="10" rx="3" fill="#e2c284" />
            <text x="42" y="152" textAnchor="middle" fill="#c7d5e8" fontSize="11">品牌店长</text>
          </g>

          {/* 底部：木质前台与实时同步的《拍摄授权单》 */}
          <rect x="0" y="216" width="540" height="144" fill="#231d26" />
          <rect x="0" y="214" width="540" height="7" fill="#b89463" />

          <g transform="translate(115, 228)">
            <rect x="0" y="0" width="310" height="118" rx="9" fill="#f7f1e3" stroke="#d5c3a3" strokeWidth="2" />
            <text x="18" y="24" fill="#232f42" fontSize="13.5" fontWeight="800">商业产品拍摄委托单</text>
            <text x="292" y="24" textAnchor="end" fill="#738096" fontSize="10.5">12 张 · 购物公园店</text>
            <line x1="16" y1="33" x2="294" y2="33" stroke="#ddd0b6" strokeWidth="1.5" />

            <g fontSize="11.5">
              <text x="18" y="53" fill={goodsOk ? '#1f7a53' : '#7b8798'}>{goodsOk ? '☑' : '☐'} 仅拍陈列商品与面料特写</text>
              <text x="18" y="72" fill={usageOk ? '#1f7a53' : '#7b8798'}>{usageOk ? '☑' : '☐'} 电商详情页与门店展示用途</text>
              <text x="18" y="91" fill={privacyOk ? '#1f7a53' : badCustomer ? '#c73434' : '#7b8798'}>
                {badCustomer ? '✕ 含未授权顾客肖像风险！' : privacyOk ? '☑ 严禁拍摄顾客面部' : '☐ 顾客肖像保护声明'}
              </text>
            </g>

            {/* 签字与红色印章（盖章后显现） */}
            {stamped && (
              <g>
                <path className="sph-sig-path" d="M198 86 Q210 68 222 84 T248 76 T266 84" fill="none" stroke="#1c3f73" strokeWidth="2.8" strokeLinecap="round" />
                <g className="sph-stamp-drop" transform="translate(260, 74)">
                  <circle r="24" fill="rgba(214, 56, 48, 0.14)" stroke="#d63830" strokeWidth="2.6" />
                  <text x="0" y="-2" textAnchor="middle" fill="#d63830" fontSize="8.5" fontWeight="800">摄影工作室</text>
                  <text x="0" y="10" textAnchor="middle" fill="#d63830" fontSize="9" fontWeight="800">授权生效</text>
                </g>
              </g>
            )}
          </g>
        </svg>
      </section>

      {/* 右侧/下方：3 步交互区 */}
      <section className="sph-panel">
        <div className="sph-steps-bar" aria-label="签订进度">
          <span data-active={stage === 0 || undefined} data-done={stage > 0 || undefined}>1. 勾选范围</span>
          <span data-active={stage === 1 || undefined} data-done={stage > 1 || undefined}>2. 店长确认</span>
          <span data-active={stage === 2 || undefined} data-done={stamped || undefined}>3. 签字盖章</span>
        </div>

        {stage === 0 && (
          <div className="sph-block">
            <h3>核对《拍摄授权单》范围</h3>
            <p className="sph-sub">本次委托只包含店内商品图，店方未授权拍摄顾客。请勾选合规条款，避开越界红线。</p>
            <div className="sph-check-list">
              {CONTRACT_ITEMS.map(item => {
                const on = !!checked[item.id]
                const isBad = on && !item.required
                return (
                  <button
                    key={item.id}
                    type="button"
                    className="sph-check-item"
                    data-on={on || undefined}
                    data-bad={isBad || undefined}
                    aria-pressed={on}
                    onClick={() => toggleItem(item)}
                  >
                    <span className="sph-checkbox" aria-hidden="true">{on ? (isBad ? '!' : '✓') : ''}</span>
                    <span className="sph-check-text">
                      <b>{item.label}</b>
                      <small>{isBad ? item.warn : item.note || '请谨慎判断是否符合委托范围'}</small>
                    </span>
                  </button>
                )
              })}
            </div>
            <div className="sph-status" data-kind={clauseState.badItems.length ? 'err' : clauseState.pass ? 'ok' : 'info'}>
              {clauseState.hint}
            </div>
            <button
              type="button"
              className="sph-btn-primary"
              disabled={!clauseState.pass}
              onClick={nextToConfirm}
            >
              条款核对完毕，找店长确认 ({clauseState.selectedValid}/{clauseState.totalRequired})
            </button>
          </div>
        )}

        {stage === 1 && (
          <div className="sph-block">
            <h3>店长最后口头确认</h3>
            <div className="sph-quote">
              <b>品牌店长：</b>“{step.brief || '本次委托只包含店内商品图，店方尚未授权拍摄顾客。'}咱们开拍前最后对一遍执行口径？”
            </div>
            <div className="sph-choices">
              {choices.map((text, i) => (
                <button
                  key={text}
                  type="button"
                  className="sph-choice-btn"
                  data-miss={wrongChoice === i || undefined}
                  onClick={() => pickChoice(i)}
                >
                  <span className="sph-choice-key">{String.fromCharCode(65 + i)}</span>
                  <span>{text}</span>
                </button>
              ))}
            </div>
            {wrongChoice >= 0 && (
              <div className="sph-status" data-kind="err">
                店长摇头：“顾客没有签肖像授权书，不能直接拍试穿正脸，请按商品拍摄口径来。”
              </div>
            )}
            <button type="button" className="sph-btn-ghost" onClick={() => { playTap(); setStage(0) }}>
              ← 返回查看条款
            </button>
          </div>
        )}

        {stage === 2 && (
          <div className="sph-block">
            <h3>签署委托单并加盖工作室印章</h3>
            <div className="sph-summary-card">
              <div><span>委托方</span><b>购物公园品牌店</b></div>
              <div><span>交付数量</span><b>12 张商品图（¥90 / 张）</b></div>
              <div><span>肖像约定</span><b className="sph-ok-txt">仅拍商品与用途 · 避开顾客面部</b></div>
            </div>
            <p className="sph-sub">双方口径一致，点击下方盖章按钮完成签署，立刻进棚布光。</p>
            <button
              type="button"
              className="sph-btn-stamp"
              disabled={stamped}
              onClick={doStamp}
            >
              {stamped ? '✓ 已签字盖章，正在归档…' : '✍ 工作室签字并盖章生效'}
            </button>
          </div>
        )}
      </section>
    </div>
  )
}
