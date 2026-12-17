// 商户小程序验收：3 个环节的交互工作台（模拟手机小程序 + QA 验收板）。
// 全部操作点按即可完成，竖屏与横屏自适应，不依赖键盘。
import { useEffect, useState } from 'react'
import {
  SOFTWARE_COUPON_EXERCISE,
  SOFTWARE_ORDER,
  STEP0_ACCOUNTS,
  STEP0_ITEMS,
  STEP1_COUPONS,
  STEP1_MENU,
  STEP2_BUG_TAGS,
  STEP2_EVIDENCE,
  STEP2_SEVERITIES,
  calcBonus,
  checkStep1Cart,
  reviewStep1Audit,
  stepMeta,
  sumCart,
  validateMockOrder,
  validateStep0Choice,
  validateStep2Ticket,
} from './logic.js'
import { sfx } from './sound.js'

// ---- 共用：进度条与模拟微信手机外壳 ----
function ProgressBar({ steps, active, status }) {
  return (
    <div className="sw-top">
      <ol className="sw-steps" aria-label="验收步骤">
        {steps.map((label, i) => {
          const state = i < active ? 'done' : i === active ? 'now' : 'todo'
          return (
            <li key={label} className={`sw-step sw-step-${state}`}>
              <i>{i < active ? '✓' : i + 1}</i>
              <span>{label}</span>
            </li>
          )
        })}
      </ol>
      {status && (
        <div className={`sw-toast sw-toast-${status.tone || 'info'}`} role="status" aria-live="polite">
          {status.text}
        </div>
      )}
    </div>
  )
}

function PhoneFrame({ title, env, recording, recSec, alert, children }) {
  const mm = String(Math.floor((recSec || 0) / 60)).padStart(2, '0')
  const ss = String((recSec || 0) % 60).padStart(2, '0')
  return (
    <div className={`sw-phone${alert ? ' sw-phone-alert' : ''}`}>
      <div className="sw-phone-bar">
        <span className="sw-phone-time">14:26</span>
        <span className="sw-phone-notch" aria-hidden="true" />
        <span className="sw-phone-sig">
          {recording && <b className="sw-rec-pill">● REC {mm}:{ss}</b>}
          {!recording && '5G 92%'}
        </span>
      </div>
      <div className="sw-wx-head">
        <div className="sw-wx-title">
          <b>{title}</b>
          <span className={`sw-env-tag sw-env-${env}`}>{env === 'live' ? '生产环境' : '沙盒测试'}</span>
        </div>
        <span className="sw-wx-capsule" aria-hidden="true">••• | ◎</span>
      </div>
      <div className="sw-phone-body">{children}</div>
    </div>
  )
}

// ============================================================
// 环节 0：确认需求 · 购物公园（切沙盒 + 回答策略 + 准备 2 组模拟订单）
// ============================================================
export function Step0Work({ scene, finish }) {
  const st = scene.step || {
    title: '确认需求',
    brief: '商场要求新人券每人只核销一次。先准备哪种测试数据？',
    choices: ['借用顾客账号', '两组独立的模拟订单'],
    correct: 1,
  }
  const [sandbox, setSandbox] = useState(false)
  const [choice, setChoice] = useState(-1)
  const [wrongChoice, setWrongChoice] = useState(-1)
  const [slot, setSlot] = useState('A')
  const [account, setAccount] = useState('')
  const [counts, setCounts] = useState({})
  const [orders, setOrders] = useState({ A: null, B: null })
  const [mistakes, setMistakes] = useState(0)
  const [status, setStatus] = useState({
    tone: 'info',
    text: '第 1 步：把手机切到沙盒测试环境，并在验收单选择合规的测试数据。',
  })

  const strategyOk = sandbox && choice === st.correct
  const bothReady = !!(orders.A && orders.B)
  const activeStep = !strategyOk ? 0 : !orders.A ? 1 : !orders.B ? 2 : 3
  const draftTotal = sumCart(counts, STEP0_ITEMS)

  const toggleSandbox = () => {
    if (sandbox) return
    sfx.ok()
    setSandbox(true)
    setStatus({
      tone: 'ok',
      text: choice === st.correct
        ? '✓ 沙盒已隔离！现在在手机里生成模拟订单 A（首单）和 B（二次复测）。'
        : '✓ 已切入沙盒测试环境，接着在右侧确认测试数据方案。',
    })
  }

  const pickChoice = idx => {
    const res = validateStep0Choice(idx, st)
    if (res.ok) {
      sfx.ok()
      setChoice(idx)
      setWrongChoice(-1)
      setStatus({
        tone: 'ok',
        text: sandbox ? res.hint + ' 现在生成两组模拟订单。' : res.hint + ' 记得点手机里的「切到沙盒」。',
      })
    } else {
      sfx.warn()
      setWrongChoice(idx)
      setMistakes(m => m + 1)
      setStatus({ tone: 'err', text: res.hint })
    }
  }

  const addItem = id => {
    if (!strategyOk) {
      sfx.warn()
      setStatus({ tone: 'err', text: '先切到沙盒环境并确认右侧测试方案，再生成模拟订单。' })
      return
    }
    sfx.tap()
    setCounts(c => ({ ...c, [id]: Math.min(3, (c[id] || 0) + 1) }))
  }

  const clearDraft = () => {
    sfx.tap()
    setCounts({})
  }

  const saveOrder = () => {
    if (!strategyOk) {
      sfx.warn()
      setStatus({ tone: 'err', text: '请先完成第 1 步：切换沙盒并选对测试数据方案。' })
      return
    }
    const check = validateMockOrder(slot, account, draftTotal)
    if (!check.ok) {
      sfx.warn()
      setMistakes(m => m + 1)
      setStatus({ tone: 'err', text: check.hint })
      return
    }
    sfx.ok()
    const created = {
      id: slot === 'A' ? 'TEST-A01' : 'TEST-B02',
      slot,
      accountLabel: STEP0_ACCOUNTS.find(a => a.id === account)?.label || account,
      total: draftTotal,
    }
    const next = { ...orders, [slot]: created }
    setOrders(next)
    setCounts({})
    if (slot === 'A' && !next.B) {
      setSlot('B')
      setAccount('test_01_used')
      setStatus({ tone: 'ok', text: check.hint + ' 接着准备模拟订单 B（二次复测，满 ¥100）。' })
    } else if (next.A && next.B) {
      setStatus({ tone: 'ok', text: '✓ 两组独立模拟订单已就绪，点击「确认测试集」进入实测！' })
    } else {
      setStatus({ tone: 'ok', text: check.hint })
    }
  }

  const submitAll = () => {
    if (!bothReady) return
    sfx.done()
    const meta = stepMeta(0)
    finish({
      title: meta.outroTitle,
      note: `订单 ${orders.A.id}（¥${orders.A.total}）与 ${orders.B.id}（¥${orders.B.total}）已写入沙盒队列`,
      bonus: calcBonus(mistakes),
    })
  }

  return (
    <div className="sw-work">
      <ProgressBar steps={['切沙盒选方案', '模拟单 A (首单)', '模拟单 B (复测)']} active={activeStep} status={status} />
      <div className="sw-desk">
        <PhoneFrame title="星光荟 · 开发者工具" env={sandbox ? 'sandbox' : 'live'}>
          <div className="sw-wx-card sw-wx-env-box">
            <div>
              <strong>运行环境</strong>
              <small>{sandbox ? '已与线上隔离，可安全造数' : '警告：当前直连线上生产库'}</small>
            </div>
            <button
              type="button"
              className={`sw-wx-btn${sandbox ? ' sw-wx-btn-ok' : ' sw-wx-btn-warn'}`}
              onClick={toggleSandbox}
              disabled={sandbox}
            >
              {sandbox ? '✓ 沙盒已开启' : '切到沙盒'}
            </button>
          </div>

          <div className={`sw-wx-section${!strategyOk ? ' sw-locked' : ''}`}>
            <div className="sw-slot-tabs" role="tablist" aria-label="模拟订单槽位">
              {['A', 'B'].map(s => (
                <button
                  key={s}
                  type="button"
                  role="tab"
                  aria-selected={slot === s}
                  className={`sw-slot-tab${slot === s ? ' active' : ''}${orders[s] ? ' done' : ''}`}
                  onClick={() => {
                    sfx.tap()
                    setSlot(s)
                    setAccount(s === 'A' ? 'test_01_new' : 'test_01_used')
                    setCounts({})
                  }}
                >
                  {orders[s] ? `✓ 订单 ${s}` : `模拟订单 ${s}`}
                  <small>{s === 'A' ? '首次用券' : '二次复测'}</small>
                </button>
              ))}
            </div>

            <div className="sw-field-label">1. 选测试账号（订单 {slot}）</div>
            <div className="sw-chip-col">
              {STEP0_ACCOUNTS.map(acc => (
                <button
                  key={acc.id}
                  type="button"
                  className={`sw-chip${account === acc.id ? ' sel' : ''}${acc.kind === 'forbidden' ? ' danger' : ''}`}
                  onClick={() => {
                    if (!strategyOk) {
                      sfx.warn()
                      setStatus({ tone: 'err', text: '先完成第 1 步（切沙盒 + 选方案）。' })
                      return
                    }
                    if (acc.kind === 'forbidden') {
                      sfx.warn()
                      setMistakes(m => m + 1)
                      setStatus({ tone: 'err', text: '✗ 严禁使用真实顾客账号！请改选沙盒测试号 #01。' })
                    } else {
                      sfx.tap()
                    }
                    setAccount(acc.id)
                  }}
                >
                  <span>{acc.label}</span>
                  <small>{acc.note}</small>
                </button>
              ))}
            </div>

            <div className="sw-field-label">
              2. 点加商品（需满 ¥{SOFTWARE_ORDER.minimum}）
              <b>当前 ¥{draftTotal}</b>
            </div>
            <div className="sw-mini-grid">
              {STEP0_ITEMS.map(item => (
                <button
                  key={item.id}
                  type="button"
                  className="sw-mini-item"
                  onClick={() => addItem(item.id)}
                >
                  <span>{item.name}</span>
                  <em>+¥{item.price}{counts[item.id] ? ` ×${counts[item.id]}` : ''}</em>
                </button>
              ))}
            </div>

            <div className="sw-wx-foot">
              <button type="button" className="sw-wx-ghost" onClick={clearDraft} disabled={draftTotal === 0}>清空</button>
              <button type="button" className="sw-wx-primary" onClick={saveOrder}>
                写入模拟订单 {slot}
              </button>
            </div>
          </div>
        </PhoneFrame>

        <aside className="sw-pad">
          <div className="sw-pad-head">
            <span className="sw-badge">购物公园 · 需求确认单</span>
            <h3>{st.title}</h3>
            <p>{st.brief}</p>
          </div>

          <div className="sw-pad-block">
            <div className="sw-pad-label">合规策略核对</div>
            <div className="sw-choice-list">
              {st.choices.map((label, idx) => (
                <button
                  key={label}
                  type="button"
                  className={`sw-choice${choice === idx ? ' ok' : ''}${wrongChoice === idx ? ' miss' : ''}`}
                  onClick={() => pickChoice(idx)}
                >
                  <b>{String.fromCharCode(65 + idx)}</b>
                  <span>{label}</span>
                  {choice === idx && <em>✓ 已选</em>}
                </button>
              ))}
            </div>
          </div>

          <div className="sw-pad-block">
            <div className="sw-pad-label">沙盒测试队列（需准备 2 组）</div>
            <div className="sw-queue">
              {['A', 'B'].map(s => {
                const item = orders[s]
                return (
                  <div key={s} className={`sw-queue-row${item ? ' ready' : ''}`}>
                    <i>{item ? '✓' : s}</i>
                    <div>
                      <strong>{item ? `${item.id} · ¥${item.total}` : `模拟订单 ${s}（待生成）`}</strong>
                      <small>{item ? item.accountLabel : (s === 'A' ? '首单用券用例：测试号 #01（满 ¥100）' : '二次拦截用例：同号复测（满 ¥100）')}</small>
                    </div>
                  </div>
                )
              })}
            </div>
          </div>

          <button
            type="button"
            className="sw-submit"
            disabled={!bothReady}
            onClick={submitAll}
          >
            {bothReady ? '确认 2 组测试单 · 进入实测' : '先完成沙盒与 2 组模拟订单'}
          </button>
        </aside>
      </div>
    </div>
  )
}

// ============================================================
// 环节 1：复核金额 · 购物公园（手机点单 ¥135 + 用满减券 + 复用 coupon 规则复核）
// ============================================================
export function Step1Work({ scene, finish }) {
  const st = scene.step || {
    title: '复核金额',
    brief: '消费 ¥135，满足满百减二十，付款后应显示多少？',
    choices: ['¥105', '¥125', '¥115'],
    correct: 2,
  }
  const [counts, setCounts] = useState({ meal: 1 }) // 先放 1 份 ¥75，玩家再补齐到 ¥135
  const [phoneTab, setPhoneTab] = useState('menu') // menu | checkout | receipt
  const [couponId, setCouponId] = useState('')
  const [reduction, setReduction] = useState(SOFTWARE_COUPON_EXERCISE.fields.reduction.start)
  const [due, setDue] = useState(SOFTWARE_COUPON_EXERCISE.fields.due.start)
  const [mistakes, setMistakes] = useState(0)
  const [status, setStatus] = useState({
    tone: 'info',
    text: `第 1 步：在手机小程序里把测试单凑到刚好 ¥${SOFTWARE_ORDER.price}，再点「去结算」。`,
  })

  const cart = checkStep1Cart(counts)
  const audit = reviewStep1Audit({ reduction, due }, st)
  const activeStep = phoneTab === 'menu' ? 0 : phoneTab === 'checkout' ? 1 : audit.pass ? 3 : 2

  const adjust = (id, delta) => {
    if (phoneTab !== 'menu') return
    sfx.tap()
    setCounts(c => {
      const next = Math.max(0, Math.min(3, (c[id] || 0) + delta))
      const updated = { ...c, [id]: next }
      const info = checkStep1Cart(updated)
      setStatus({ tone: info.ok ? 'ok' : 'info', text: info.hint })
      return updated
    })
  }

  const goCheckout = () => {
    if (!cart.ok) {
      sfx.warn()
      setMistakes(m => m + 1)
      setStatus({ tone: 'err', text: cart.hint })
      return
    }
    sfx.ok()
    setPhoneTab('checkout')
    setStatus({ tone: 'info', text: '第 2 步：在结算页勾选可用的「新人满100减20」，然后模拟微信支付。' })
  }

  const selectCoupon = cp => {
    if (!cp.valid) {
      sfx.warn()
      setMistakes(m => m + 1)
      setStatus({ tone: 'err', text: `✗ 「${cp.title}」已过期，不能核销！请勾选新人满减券。` })
      return
    }
    sfx.ok()
    setCouponId(cp.id)
    setStatus({ tone: 'ok', text: '✓ 已选中新人满100减20，点击「模拟微信支付」生成测试流水。' })
  }

  const simulatePay = () => {
    if (couponId !== 'new20') {
      sfx.warn()
      setMistakes(m => m + 1)
      setStatus({ tone: 'err', text: '还没勾选「新人满100减20」优惠券！' })
      return
    }
    sfx.ok()
    setPhoneTab('receipt')
    setStatus({ tone: 'info', text: '第 3 步：核对支付回执，在右侧分别选出「优惠金额」和「实付金额」。' })
  }

  const pickAudit = (field, val) => {
    if (phoneTab !== 'receipt') {
      sfx.warn()
      setStatus({ tone: 'err', text: '先在手机里完成 ¥135 下单与用券支付，再核对实付金额。' })
      return
    }
    const next = {
      reduction: field === 'reduction' ? val : reduction,
      due: field === 'due' ? val : due,
    }
    if (field === 'reduction') setReduction(val)
    else setDue(val)
    const res = reviewStep1Audit(next, st)
    if (res.pass) {
      sfx.ok()
      setStatus({ tone: 'ok', text: res.hint + ' 点击「提交复核通过」。' })
    } else if (next.reduction >= 0 && next.due >= 0) {
      sfx.warn()
      setMistakes(m => m + 1)
      setStatus({ tone: 'err', text: res.hint })
    } else {
      sfx.tap()
      setStatus({ tone: 'info', text: res.hint })
    }
  }

  const submitAudit = () => {
    if (phoneTab !== 'receipt' || !audit.pass) {
      sfx.warn()
      setMistakes(m => m + 1)
      setStatus({ tone: 'err', text: phoneTab !== 'receipt' ? '请先在手机完成模拟下单支付。' : audit.hint })
      return
    }
    sfx.done()
    const meta = stepMeta(1)
    finish({
      title: meta.outroTitle,
      note: `订单 ¥${SOFTWARE_ORDER.price} − 满减 ¥${reduction} ＝ 实付 ¥${due}，流水核对准确`,
      bonus: calcBonus(mistakes),
    })
  }

  return (
    <div className="sw-work">
      <ProgressBar steps={['手机点单 ¥135', '用券并支付', '复核实付金额']} active={activeStep} status={status} />
      <div className="sw-desk">
        <PhoneFrame title="星光荟 · 购物公园店" env="sandbox">
          {phoneTab === 'menu' && (
            <div className="sw-wx-screen">
              <div className="sw-wx-banner">
                <span>测试单目标：凑满 <b>¥{SOFTWARE_ORDER.price}</b></span>
                <small>满 {SOFTWARE_ORDER.minimum} 减 {SOFTWARE_ORDER.discount}</small>
              </div>
              <div className="sw-menu-list">
                {STEP1_MENU.map(item => {
                  const qty = counts[item.id] || 0
                  return (
                    <div key={item.id} className={`sw-menu-row${qty > 0 ? ' has' : ''}`}>
                      <div className="sw-menu-info">
                        <strong>{item.name}</strong>
                        <small>{item.badge} · <b>¥{item.price}</b></small>
                      </div>
                      <div className="sw-stepper">
                        <button type="button" aria-label={`减少${item.name}`} onClick={() => adjust(item.id, -1)} disabled={qty === 0}>−</button>
                        <span>{qty}</span>
                        <button type="button" aria-label={`增加${item.name}`} onClick={() => adjust(item.id, 1)}>+</button>
                      </div>
                    </div>
                  )
                })}
              </div>
              <div className="sw-cart-bar">
                <div>
                  <small>已选商品</small>
                  <strong className={cart.ok ? 'ok' : ''}>¥{cart.total} / ¥{SOFTWARE_ORDER.price}</strong>
                </div>
                <button type="button" className="sw-wx-primary" onClick={goCheckout}>
                  去结算
                </button>
              </div>
            </div>
          )}

          {phoneTab === 'checkout' && (
            <div className="sw-wx-screen">
              <div className="sw-wx-card">
                <div className="sw-kv"><span>测试单号</span><b>TEST-A01</b></div>
                <div className="sw-kv"><span>商品小计</span><b>¥{SOFTWARE_ORDER.price}.00</b></div>
                <div className="sw-kv"><span>账号状态</span><b>测试号 #01（首次用券）</b></div>
              </div>
              <div className="sw-field-label">选择优惠券</div>
              <div className="sw-coupon-list">
                {STEP1_COUPONS.map(cp => (
                  <button
                    key={cp.id}
                    type="button"
                    className={`sw-coupon${couponId === cp.id ? ' sel' : ''}${!cp.valid ? ' expired' : ''}`}
                    onClick={() => selectCoupon(cp)}
                  >
                    <div className="sw-coupon-val">¥{cp.discount}</div>
                    <div className="sw-coupon-meta">
                      <strong>{cp.title}</strong>
                      <small>{cp.desc}</small>
                    </div>
                    <span className="sw-coupon-chk">{couponId === cp.id ? '✓' : cp.valid ? '选用' : '过期'}</span>
                  </button>
                ))}
              </div>
              <div className="sw-wx-foot">
                <button type="button" className="sw-wx-ghost" onClick={() => { sfx.tap(); setPhoneTab('menu') }}>改商品</button>
                <button type="button" className="sw-wx-primary" onClick={simulatePay}>模拟微信支付</button>
              </div>
            </div>
          )}

          {phoneTab === 'receipt' && (
            <div className="sw-wx-screen">
              <div className={`sw-receipt${audit.pass ? ' verified' : ''}`}>
                <div className="sw-receipt-top">
                  <span>{audit.pass ? '✓ 财务复核一致' : '支付成功 · 待 QA 复核'}</span>
                  <strong>{audit.pass ? `实付 ¥${due}.00` : '实付 ¥ ???'}</strong>
                </div>
                <div className="sw-kv"><span>交易流水</span><b>#TX-A01-9042</b></div>
                <div className="sw-kv"><span>商品原价</span><b>¥{SOFTWARE_ORDER.price}.00</b></div>
                <div className="sw-kv"><span>已核销券</span><b>新人满100减20（1/1）</b></div>
                <div className="sw-kv"><span>测试账号</span><b>测试号 #01</b></div>
                <div className="sw-receipt-note">
                  {audit.pass ? '已核对优惠 ¥20、实付 ¥115，可以提交本环节。' : '请在右侧核账卡选出正确的「优惠金额」和「实付金额」。'}
                </div>
              </div>
            </div>
          )}
        </PhoneFrame>

        <aside className="sw-pad">
          <div className="sw-pad-head">
            <span className="sw-badge">购物公园 · 账实复核单</span>
            <h3>{st.title}</h3>
            <p>{st.brief}</p>
          </div>

          <div className={`sw-pad-block${phoneTab !== 'receipt' ? ' sw-pad-dim' : ''}`}>
            <div className="sw-bill-formula">
              ¥{SOFTWARE_ORDER.price} − {reduction < 0 ? '待选' : `¥${reduction}`} ＝ {due < 0 ? '待选' : `¥${due}`}
            </div>

            <div className="sw-pad-label">① 本单优惠金额</div>
            <div className="sw-opt-grid">
              {SOFTWARE_COUPON_EXERCISE.fields.reduction.options.map(v => (
                <button
                  key={v}
                  type="button"
                  aria-pressed={reduction === v}
                  className={`sw-opt${reduction === v ? ' sel' : ''}`}
                  onClick={() => pickAudit('reduction', v)}
                >
                  ¥{v}
                </button>
              ))}
            </div>

            <div className="sw-pad-label">② 付款后应显示实付</div>
            <div className="sw-opt-grid">
              {SOFTWARE_COUPON_EXERCISE.fields.due.options.map(v => (
                <button
                  key={v}
                  type="button"
                  aria-pressed={due === v}
                  className={`sw-opt${due === v ? ' sel' : ''}`}
                  onClick={() => pickAudit('due', v)}
                >
                  ¥{v}
                </button>
              ))}
            </div>
          </div>

          <button
            type="button"
            className="sw-submit"
            disabled={phoneTab !== 'receipt' || !audit.pass}
            onClick={submitAudit}
          >
            {phoneTab !== 'receipt' ? '先在手机下单并模拟支付' : audit.pass ? '提交复核通过（实付 ¥115）' : '请核对优惠与实付金额'}
          </button>
        </aside>
      </div>
    </div>
  )
}

// ============================================================
// 环节 2：交付结果 · 平安金融中心 58F（录屏复现二次用券 Bug → 写缺陷单交付）
// ============================================================
export function Step2Work({ scene, finish, reduced, onAlertChange }) {
  const st = scene.step || {
    title: '交付结果',
    brief: '第二次用券仍然成功，应怎样交付？',
    choices: ['记录复现步骤，修复后复测', '标记通过并上线'],
    correct: 0,
  }
  const [recording, setRecording] = useState(false)
  const [recSec, setRecSec] = useState(0)
  const [reproduced, setReproduced] = useState(false)
  const [evidenceSaved, setEvidenceSaved] = useState(false)
  const [bugTag, setBugTag] = useState('')
  const [severity, setSeverity] = useState('')
  const [attached, setAttached] = useState({})
  const [verdict, setVerdict] = useState(-1)
  const [wrongVerdict, setWrongVerdict] = useState(-1)
  const [mistakes, setMistakes] = useState(0)
  const [status, setStatus] = useState({
    tone: 'info',
    text: '第 1 步：点手机上的「● 开启录屏」，再用同一测试号尝试第二次核销新人券。',
  })

  useEffect(() => {
    onAlertChange?.(reproduced)
    return () => onAlertChange?.(false)
  }, [reproduced, onAlertChange])

  useEffect(() => {
    if (!recording || reduced) return
    const id = setInterval(() => setRecSec(s => Math.min(59, s + 1)), 1000)
    return () => clearInterval(id)
  }, [recording, reduced])

  const ticket = { reproduced, evidenceSaved, bugTag, severity, attached, verdict }
  const check = validateStep2Ticket(ticket, st)
  const attachedCount = STEP2_EVIDENCE.filter(e => attached[e.id]).length
  const ticketFieldsReady = bugTag === 'dup_redeem' && severity === 'p0' && attachedCount === STEP2_EVIDENCE.length
  const activeStep = !evidenceSaved ? 0 : !ticketFieldsReady ? 1 : !check.pass ? 2 : 3

  const startRecord = () => {
    if (recording || evidenceSaved) return
    sfx.rec()
    setRecording(true)
    setRecSec(1)
    setStatus({ tone: 'info', text: '● 录屏中！点击手机里的「再次使用新人券并支付」验证是否被拦截。' })
  }

  const triggerSecondRedeem = () => {
    if (!recording && !evidenceSaved) {
      sfx.warn()
      setMistakes(m => m + 1)
      setStatus({ tone: 'err', text: '先点手机里的「● 开启录屏」，一边复现一边留存画面证据！' })
      return
    }
    if (reproduced) return
    sfx.bug()
    setReproduced(true)
    setStatus({
      tone: 'err',
      text: '⚠ 严重异常！同账号第二次用券竟然返回 200 OK（实付又减 ¥20）！立刻点击「保存录屏与日志」。',
    })
  }

  const saveEvidence = () => {
    if (!reproduced || evidenceSaved) return
    sfx.ok()
    setRecording(false)
    setEvidenceSaved(true)
    setStatus({ tone: 'ok', text: '✓ 证据已打包！现在在右侧 58F 缺陷单填写缺陷现象、等级、附件和交付结论。' })
  }

  const pickBugTag = item => {
    if (!evidenceSaved) {
      sfx.warn()
      setStatus({ tone: 'err', text: '先在手机上录屏复现并保存证据，再填缺陷单。' })
      return
    }
    setBugTag(item.id)
    if (item.correct) {
      sfx.ok()
      setStatus({ tone: 'ok', text: '✓ 核心现象定位准确：同账号二次核销新人券未拦截。' })
    } else {
      sfx.warn()
      setMistakes(m => m + 1)
      setStatus({ tone: 'err', text: '✗ 与刚录到的日志不符！接口日志报错的是「新人券重复核销」。' })
    }
  }

  const pickSeverity = item => {
    if (!evidenceSaved) {
      sfx.warn()
      setStatus({ tone: 'err', text: '先完成手机录屏取证。' })
      return
    }
    setSeverity(item.id)
    if (item.correct) {
      sfx.ok()
      setStatus({ tone: 'ok', text: '✓ 定级合理：直接涉及商户每单 ¥20 资损，必须 P0 阻断上线。' })
    } else {
      sfx.warn()
      setMistakes(m => m + 1)
      setStatus({ tone: 'err', text: '✗ 定级过轻！重复领券会造成商户真金白银亏损，不能评为 P3 放行。' })
    }
  }

  const toggleEvidence = id => {
    if (!evidenceSaved) {
      sfx.warn()
      setStatus({ tone: 'err', text: '先在手机上点「保存录屏与日志」，才能附进缺陷单。' })
      return
    }
    sfx.tap()
    setAttached(prev => ({ ...prev, [id]: !prev[id] }))
  }

  const pickVerdict = idx => {
    if (!evidenceSaved) {
      sfx.warn()
      setStatus({ tone: 'err', text: '先在手机上复现并保存证据，再做最终交付决定。' })
      return
    }
    if (idx === st.correct) {
      sfx.ok()
      setVerdict(idx)
      setWrongVerdict(-1)
      const nextCheck = validateStep2Ticket({ ...ticket, verdict: idx }, st)
      setStatus({ tone: nextCheck.pass ? 'ok' : 'info', text: nextCheck.hint })
    } else {
      sfx.warn()
      setWrongVerdict(idx)
      setMistakes(m => m + 1)
      setStatus({ tone: 'err', text: '✗ 禁止带病上线！二次用券漏洞会导致商户被持续薅羊毛，必须记录复现步骤、修复后复测。' })
    }
  }

  const submitTicket = () => {
    if (!check.pass) {
      sfx.warn()
      setStatus({ tone: 'err', text: check.hint })
      return
    }
    sfx.done()
    const meta = stepMeta(2)
    finish({
      title: meta.outroTitle,
      note: '已附 3 项复现证据（单号 / 录屏 / 接口日志），P0 阻断上线并打回修复复测',
      bonus: calcBonus(mistakes),
    })
  }

  return (
    <div className="sw-work">
      <ProgressBar steps={['录屏复现二单', '组装 P0 缺陷单', '签发交付结论']} active={activeStep} status={status} />
      <div className="sw-desk">
        <PhoneFrame
          title="星光荟 · 二单复测"
          env="sandbox"
          recording={recording}
          recSec={recSec}
          alert={reproduced}
        >
          <div className="sw-wx-card sw-wx-rec-bar">
            <div>
              <strong>取证录屏工具</strong>
              <small>{evidenceSaved ? '已保存 repro_coupon_dup.mp4 + 日志' : recording ? '正在录制操作与接口包…' : '复测前先开启录屏留证'}</small>
            </div>
            <button
              type="button"
              className={`sw-wx-btn${recording ? ' sw-wx-btn-rec' : evidenceSaved ? ' sw-wx-btn-ok' : ' sw-wx-btn-warn'}`}
              onClick={startRecord}
              disabled={recording || evidenceSaved}
            >
              {evidenceSaved ? '✓ 已留证' : recording ? '● 录制中' : '● 开启录屏'}
            </button>
          </div>

          <div className="sw-wx-card">
            <div className="sw-kv"><span>复测订单</span><b>TEST-B02 · 抹茶双人餐</b></div>
            <div className="sw-kv"><span>当前账号</span><b>测试号 #01（已核销 1 次）</b></div>
            <div className="sw-kv"><span>商品金额</span><b>¥110.00</b></div>
            <div className="sw-kv"><span>预期行为</span><b className="sw-txt-ok">应拦截新人券（每人限 1 次）</b></div>
          </div>

          {!reproduced ? (
            <button type="button" className="sw-wx-danger-btn" onClick={triggerSecondRedeem}>
              尝试再次使用「新人满100减20」并支付
            </button>
          ) : (
            <div className="sw-bug-box">
              <div className="sw-bug-head">⚠ 异常：二次核销竟再次成功！</div>
              <div className="sw-bug-pay">实付 ¥90.00（又减了 ¥20 · 未拦截）</div>
              <pre className="sw-log">{`POST /api/coupon/redeem -> 200 OK\nuser: test_01 | order: TEST-B02\nused_count: 2 / limit: 1 [BUG]`}</pre>
              <button
                type="button"
                className={`sw-wx-primary${evidenceSaved ? ' saved' : ''}`}
                onClick={saveEvidence}
                disabled={evidenceSaved}
              >
                {evidenceSaved ? '✓ 录屏与日志已锁定，去右侧填单' : '停止录屏并保存证据日志'}
              </button>
            </div>
          )}
        </PhoneFrame>

        <aside className="sw-pad">
          <div className="sw-pad-head">
            <span className="sw-badge sw-badge-tower">平安金融中心 58F · 缺陷交付单</span>
            <h3>{st.title}</h3>
            <p>{st.brief}</p>
          </div>

          <div className={`sw-pad-block${!evidenceSaved ? ' sw-pad-dim' : ''}`}>
            <div className="sw-pad-label">① 缺陷现象定位</div>
            <div className="sw-tag-col">
              {STEP2_BUG_TAGS.map(item => (
                <button
                  key={item.id}
                  type="button"
                  className={`sw-tag-btn${bugTag === item.id ? (item.correct ? ' ok' : ' miss') : ''}`}
                  onClick={() => pickBugTag(item)}
                >
                  {item.label}
                </button>
              ))}
            </div>

            <div className="sw-pad-label">② 缺陷定级</div>
            <div className="sw-sev-row">
              {STEP2_SEVERITIES.map(item => (
                <button
                  key={item.id}
                  type="button"
                  className={`sw-tag-btn${severity === item.id ? (item.correct ? ' ok' : ' miss') : ''}`}
                  onClick={() => pickSeverity(item)}
                >
                  {item.label}
                </button>
              ))}
            </div>

            <div className="sw-pad-label">③ 勾选附带复现证据（{attachedCount}/{STEP2_EVIDENCE.length}）</div>
            <div className="sw-ev-grid">
              {STEP2_EVIDENCE.map(ev => {
                const on = !!attached[ev.id]
                return (
                  <button
                    key={ev.id}
                    type="button"
                    aria-pressed={on}
                    className={`sw-ev-chip${on ? ' on' : ''}`}
                    onClick={() => toggleEvidence(ev.id)}
                  >
                    <i>{on ? '✓' : '+'}</i>
                    <span><b>{ev.label}</b><small>{ev.detail}</small></span>
                  </button>
                )
              })}
            </div>

            <div className="sw-pad-label">④ 最终验收结论</div>
            <div className="sw-choice-list">
              {st.choices.map((label, idx) => (
                <button
                  key={label}
                  type="button"
                  className={`sw-choice${verdict === idx ? ' ok' : ''}${wrongVerdict === idx ? ' miss' : ''}`}
                  onClick={() => pickVerdict(idx)}
                >
                  <b>{String.fromCharCode(65 + idx)}</b>
                  <span>{label}</span>
                  {verdict === idx && <em>✓ 已选</em>}
                </button>
              ))}
            </div>
          </div>

          <button
            type="button"
            className="sw-submit sw-submit-bug"
            disabled={!check.pass}
            onClick={submitTicket}
          >
            {check.pass ? '签发 P0 缺陷单并交付团队' : '完成手机取证与缺陷单后再交付'}
          </button>
        </aside>
      </div>
    </div>
  )
}
