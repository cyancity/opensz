// 环节 2：选片与结算（平安金融中心对接区 · 16选12灯箱 + 实体财务计算器）
// 交互：阶段 1 挑出 12 张合格商品图（剔除 4 张废片）→ 阶段 2 用计算器算出净收入并核对原题结算项。
import { useState } from 'react'
import {
  CALC_INIT,
  GALLERY_PHOTOS,
  GEAR_COST,
  GROSS_PAY,
  NET_PAY,
  TARGET_DELIVER,
  UNIT_PRICE,
  calcInsertNumber,
  calcStep,
  evaluateSelection,
  settlementFeedback,
} from './logic.js'
import { playCash, playCheck, playErr, playTap } from './sound.js'

function ProductThumb({ photo }) {
  const { item, accent, flaw } = photo
  const over = flaw === 'overexposed'
  const blurry = flaw === 'blurry'
  const cropped = flaw === 'cropped'
  const customer = flaw === 'customer'

  const renderItem = (dx = 0, dy = 0, op = 1) => (
    <g transform={`translate(${dx},${dy})`} opacity={op}>
      {item === 'jacket' && (
        <path d="M22 18 L34 12 L46 12 L58 18 L63 54 L51 56 L49 32 L49 58 L31 58 L31 32 L29 56 L17 54 Z" fill={accent} />
      )}
      {item === 'coat' && (
        <path d="M24 14 L56 14 L62 60 L18 60 Z M34 14 L40 34 L46 14" fill={accent} stroke="rgba(255,255,255,0.22)" strokeWidth="1.5" />
      )}
      {item === 'shirt' && (
        <path d="M20 20 L34 13 L46 13 L60 20 L55 34 L49 31 L49 58 L31 58 L31 31 L25 34 Z" fill={accent} />
      )}
      {item === 'bag' && (
        <g>
          <path d="M31 24 C31 12 49 12 49 24" fill="none" stroke="#e4c298" strokeWidth="3" />
          <rect x="22" y="23" width="36" height="34" rx="5" fill={accent} />
          <line x1="22" y1="33" x2="58" y2="33" stroke="rgba(0,0,0,0.22)" strokeWidth="2" />
        </g>
      )}
      {item === 'scarf' && (
        <g>
          <path d="M22 18 Q40 28 58 18 L54 44 Q40 36 26 44 Z" fill={accent} />
          <rect x="44" y="34" width="12" height="24" rx="3" fill={accent} opacity="0.85" />
        </g>
      )}
      {item === 'knit' && (
        <path d="M18 22 L33 14 L47 14 L62 22 L57 56 L48 56 L48 33 L32 33 L32 56 L23 56 Z" fill={accent} stroke="rgba(255,255,255,0.2)" strokeDasharray="3 2" />
      )}
      {item === 'shoe' && (
        <path d="M16 46 L24 30 L42 30 L50 38 Q64 40 64 48 L64 52 L16 52 Z" fill={accent} />
      )}
      {item === 'skirt' && (
        <path d="M28 16 L52 16 L60 56 L20 56 Z" fill={accent} />
      )}
      {item === 'cuff' && (
        <g>
          <circle cx="31" cy="36" r="11" fill={accent} stroke="#dce6f2" strokeWidth="2" />
          <circle cx="50" cy="38" r="11" fill={accent} stroke="#dce6f2" strokeWidth="2" />
        </g>
      )}
      {item === 'belt' && (
        <g>
          <ellipse cx="40" cy="36" rx="22" ry="14" fill="none" stroke={accent} strokeWidth="7" />
          <rect x="52" y="29" width="12" height="14" rx="2" fill="#e5c17d" />
        </g>
      )}
      {item === 'hat' && (
        <g>
          <ellipse cx="40" cy="40" rx="24" ry="13" fill={accent} />
          <ellipse cx="40" cy="48" rx="18" ry="5" fill="rgba(0,0,0,0.3)" />
        </g>
      )}
    </g>
  )

  return (
    <svg className="sph-thumb-svg" viewBox="0 0 80 68" aria-hidden="true">
      <rect width="80" height="68" fill="#232c3b" />
      {/* 合格图的柔和侧光光晕 */}
      {!over && <ellipse cx="26" cy="24" rx="34" ry="26" fill="#ffe7b5" opacity="0.1" />}
      <g transform={cropped ? 'translate(28, 12) rotate(24)' : undefined}>
        {blurry && renderItem(-4, -2, 0.35)}
        {blurry && renderItem(4, 2, 0.35)}
        {renderItem(0, 0, blurry ? 0.58 : 1)}
      </g>
      {/* 4 类肉眼可见废片视觉特征 */}
      {over && (
        <g>
          <rect width="80" height="68" fill="#ffffff" opacity="0.7" />
          <text x="40" y="38" textAnchor="middle" fill="#a84332" fontSize="9.5" fontWeight="800">过曝泛白</text>
        </g>
      )}
      {customer && (
        <g>
          <circle cx="62" cy="26" r="8" fill="#f0c8a8" stroke="#ff6b6b" strokeWidth="1.6" />
          <path d="M50 56 C50 38 74 38 74 56 Z" fill="#465872" />
          <rect x="46" y="14" width="30" height="44" rx="3" fill="none" stroke="#ff6b6b" strokeWidth="1.6" strokeDasharray="3 2" />
        </g>
      )}
      {blurry && (
        <text x="40" y="62" textAnchor="middle" fill="#ffb685" fontSize="8.5" fontWeight="700">虚焦重影</text>
      )}
      {cropped && (
        <text x="26" y="61" textAnchor="middle" fill="#ffb685" fontSize="8.5" fontWeight="700">裁切出框</text>
      )}
    </svg>
  )
}

const CALC_KEYS = [
  ['7', '8', '9', '÷'],
  ['4', '5', '6', '×'],
  ['1', '2', '3', '-'],
  ['C', '0', '⌫', '+'],
]

export default function StepSelect({ scene, finish }) {
  const step = scene?.step || {}
  const choices = step.choices || ['¥1,080', '¥940', '¥840']
  const correctIdx = typeof step.correct === 'number' ? step.correct : 2

  const [phase, setPhase] = useState(0) // 0: 挑片12张, 1: 计算器结算
  const [selected, setSelected] = useState(() => new Set())
  const [inspectPhoto, setInspectPhoto] = useState(null)
  const [calc, setCalc] = useState(CALC_INIT)
  const [wrongChoice, setWrongChoice] = useState(-1)
  const [choiceMsg, setChoiceMsg] = useState('')

  const selState = evaluateSelection(selected)
  const calcNum = Number(calc.display)
  const calcHitNet = calc.lastResult === NET_PAY || calcNum === NET_PAY
  const calcHitGross = calc.lastResult === GROSS_PAY

  function togglePhoto(photo) {
    const next = new Set(selected)
    const adding = !next.has(photo.id)
    if (adding) next.add(photo.id)
    else next.delete(photo.id)
    setSelected(next)
    setInspectPhoto(photo)

    if (adding && !photo.ok) {
      playErr()
    } else if (adding) {
      const st = evaluateSelection(next)
      if (st.pass) playCheck()
      else playTap()
    } else {
      playTap()
    }
  }

  function enterCalcPhase() {
    if (!selState.pass) {
      playErr()
      return
    }
    playCheck()
    setPhase(1)
  }

  function pressKey(k) {
    const next = calcStep(calc, k)
    setCalc(next)
    if (k === '=' && next.lastResult === NET_PAY) {
      playCheck()
    } else {
      playTap()
    }
  }

  function quickFill(num) {
    playTap()
    setCalc(c => calcInsertNumber(c, num))
  }

  function chooseAnswer(idx) {
    const fb = settlementFeedback(idx, correctIdx, choices)
    if (fb.ok) {
      playCash()
      finish({
        title: '成片交付 · 结算完成',
        note: `12 张商品图签收完毕，毛收入 ¥${GROSS_PAY.toLocaleString('zh-CN')} − 成本 ¥${GEAR_COST} = 净收入 ¥${NET_PAY}。`,
      })
    } else {
      playErr()
      setWrongChoice(idx)
      setChoiceMsg(fb.msg)
    }
  }

  return (
    <div className="sph-wrap sph-select-root">
      {/* 顶部简洁进度与场景标 */}
      <div className="sph-top-strip">
        <div className="sph-place-pill">平安金融中心 · 品牌对接桌</div>
        <div className="sph-steps-bar">
          <span data-active={phase === 0 || undefined} data-done={phase > 0 || undefined}>
            1. 选片 ({selState.okCount}/{TARGET_DELIVER})
          </span>
          <span data-active={phase === 1 || undefined}>
            2. 计算器算净收入
          </span>
        </div>
      </div>

      {phase === 0 ? (
        <div className="sph-lightbox-stage">
          <div className="sph-lb-head">
            <div>
              <h3>从 16 张成片里挑出 {TARGET_DELIVER} 张合格商品图</h3>
              <p className="sph-sub">剔除过曝、顾客入镜、虚焦和裁切废片，点按即可勾选或取消。</p>
            </div>
            <div className="sph-lb-counter" data-ok={selState.pass || undefined}>
              <b>{selState.okCount}</b> / {TARGET_DELIVER} 张
            </div>
          </div>

          <div className="sph-photo-grid" role="group" aria-label="16张商品图灯箱">
            {GALLERY_PHOTOS.map(p => {
              const on = selected.has(p.id)
              const badOn = on && !p.ok
              return (
                <button
                  key={p.id}
                  type="button"
                  className="sph-photo-card"
                  data-on={on || undefined}
                  data-bad={badOn || undefined}
                  aria-pressed={on}
                  onClick={() => togglePhoto(p)}
                >
                  <ProductThumb photo={p} />
                  <span className="sph-photo-code">{p.code}</span>
                  {on && <span className="sph-photo-tick">{badOn ? '!' : '✓'}</span>}
                  <span className="sph-photo-name">{p.title}</span>
                </button>
              )
            })}
          </div>

          <div className="sph-lb-foot">
            <div className="sph-status" data-kind={selState.bad.length ? 'err' : selState.pass ? 'ok' : 'info'}>
              {selState.bad.length > 0
                ? selState.hint
                : inspectPhoto
                  ? `${inspectPhoto.code} ${inspectPhoto.title} · ${inspectPhoto.ok ? '侧光清晰，符合交付标准' : inspectPhoto.flawLabel}`
                  : selState.hint}
            </div>
            <button
              type="button"
              className="sph-btn-primary sph-lb-next"
              disabled={!selState.pass}
              onClick={enterCalcPhase}
            >
              {selState.pass ? '✓ 打包 12 张成片，进入财务结算 →' : `还需选齐 ${TARGET_DELIVER} 张合格图`}
            </button>
          </div>
        </div>
      ) : (
        <div className="sph-calc-layout">
          {/* 左侧：结算单明细 + 原题确认项 */}
          <div className="sph-ledger">
            <div className="sph-ledger-card">
              <div className="sph-ledger-head">
                <b>商铺产品拍摄 · 结算单</b>
                <span>12 张已签收</span>
              </div>
              <div className="sph-ledger-rows">
                <div><span>交付商品图</span><b>{TARGET_DELIVER} 张</b></div>
                <div><span>合同单价</span><b>¥{UNIT_PRICE} / 张</b></div>
                <div><span>器材与道具成本</span><b className="sph-cost-txt">− ¥{GEAR_COST}</b></div>
                <div className="sph-ledger-total">
                  <span>本单净收入</span>
                  <b data-ok={calcHitNet || undefined}>{calcHitNet ? `¥${NET_PAY}` : '待核算'}</b>
                </div>
              </div>
              <p className="sph-formula-hint">公式：净收入 = {TARGET_DELIVER} × ¥{UNIT_PRICE} − ¥{GEAR_COST}</p>
            </div>

            <div className="sph-settle-confirm">
              <h4>核对并确认本单净收入</h4>
              <p className="sph-sub">{step.brief || '交付 12 张，每张 ¥90，器材与道具成本 ¥240，这单净收入多少？'}</p>
              <div className="sph-choice-row">
                {choices.map((label, i) => (
                  <button
                    key={label}
                    type="button"
                    className="sph-amount-btn"
                    data-miss={wrongChoice === i || undefined}
                    data-hint={calcHitNet && i === correctIdx ? true : undefined}
                    onClick={() => chooseAnswer(i)}
                  >
                    <small>{String.fromCharCode(65 + i)}</small>
                    <b>{label}</b>
                  </button>
                ))}
              </div>
              {choiceMsg && <div className="sph-status" data-kind="err">{choiceMsg}</div>}
              {calcHitNet && !choiceMsg && (
                <div className="sph-status" data-kind="ok">
                  ✓ 计算器已得出净收入 ¥{NET_PAY}！点选对应金额即可完成签收结算。
                </div>
              )}
              <button type="button" className="sph-btn-ghost" onClick={() => { playTap(); setPhase(0) }}>
                ← 返回查看已选 12 张照片
              </button>
            </div>
          </div>

          {/* 右侧：实体手感桌面计算器 */}
          <div className="sph-calc-box" aria-label="财务结算计算器">
            <div className="sph-calc-screen" data-ok={calcHitNet || undefined}>
              <div className="sph-calc-expr">{calc.expr || '输入 12 × 90 − 240'}</div>
              <div className="sph-calc-val">{calc.display}</div>
            </div>

            {/* 手机友好的账目数字快捷芯片 */}
            <div className="sph-calc-chips" aria-label="账目数字快捷填入">
              <span>快捷填数：</span>
              {[TARGET_DELIVER, UNIT_PRICE, GEAR_COST].map(n => (
                <button key={n} type="button" onClick={() => quickFill(n)}>{n}</button>
              ))}
            </div>

            {calcHitGross && !calcHitNet && (
              <div className="sph-calc-tip">已得毛收入 ¥1,080，请继续点「−」「240」「=」扣除成本</div>
            )}

            <div className="sph-calc-pad">
              {CALC_KEYS.flat().map(k => (
                <button
                  key={k}
                  type="button"
                  className="sph-calc-key"
                  data-op={['÷', '×', '-', '+'].includes(k) || undefined}
                  data-fn={['C', '⌫'].includes(k) || undefined}
                  onClick={() => pressKey(k)}
                >
                  {k}
                </button>
              ))}
              <button type="button" className="sph-calc-eq" onClick={() => pressKey('=')}>
                ＝ 计算结果
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
