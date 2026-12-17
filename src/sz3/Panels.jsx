// 来了就是深圳人 v3：地点交互面板（纯 DOM 覆盖层）
// 居中弹窗卡片，按 LOC_MAP[panel].type 分 job / shop / home 三种形态。
import { useEffect } from 'react'
import { useSz, set, startJob, takeDelivery, cancelDelivery, sleep, fmtTime } from './store'
import Shop from './hand/Shop.jsx'
import PocketHud from './hand/PocketHud.jsx'
import { LOC_MAP } from './locations'

const close = () => set({ panel: null })

// ---- 共用样式 ----
const S = {
  backdrop: {
    position: 'fixed', inset: 0, zIndex: 40,
    background: 'rgba(8, 10, 16, 0.55)',
    display: 'flex', alignItems: 'center', justifyContent: 'center',
    backdropFilter: 'blur(2px)',
  },
  card: {
    position: 'relative',
    width: 360, maxWidth: '92vw', maxHeight: '80vh', overflowY: 'auto',
    background: 'linear-gradient(160deg, #1d2434 0%, #141a26 100%)',
    border: '1px solid rgba(255,255,255,0.10)',
    borderRadius: 16,
    padding: '20px 22px 14px',
    color: '#f2f4f8',
    fontFamily: '"PingFang SC", "Microsoft YaHei", sans-serif',
    boxShadow: '0 18px 50px rgba(0,0,0,0.55)',
  },
  closeBtn: {
    position: 'absolute', top: 10, right: 12,
    width: 28, height: 28, borderRadius: '50%',
    border: 'none', cursor: 'pointer',
    background: 'rgba(255,255,255,0.08)', color: '#aab2c5',
    fontSize: 14, lineHeight: '28px', textAlign: 'center',
  },
  titleRow: { display: 'flex', alignItems: 'center', gap: 10, marginBottom: 4 },
  icon: {
    width: 40, height: 40, borderRadius: 10, flexShrink: 0,
    display: 'flex', alignItems: 'center', justifyContent: 'center',
    fontSize: 22, background: 'rgba(255,255,255,0.07)',
  },
  title: { fontSize: 17, fontWeight: 700, margin: 0 },
  balance: { fontSize: 12, color: '#9aa4bb', margin: '2px 0 0' },
  desc: { fontSize: 13, color: '#c3cad9', lineHeight: 1.7, margin: '12px 0 0' },
  rule: {
    fontSize: 12, color: '#8b95ad', lineHeight: 1.8,
    background: 'rgba(255,255,255,0.04)', borderRadius: 8,
    padding: '8px 10px', margin: '10px 0 0',
  },
  metaRow: { display: 'flex', gap: 8, marginTop: 12, flexWrap: 'wrap' },
  chip: {
    fontSize: 12, color: '#dfe5f0',
    background: 'rgba(255,255,255,0.07)', borderRadius: 8,
    padding: '5px 10px',
  },
  btn: {
    width: '100%', marginTop: 14, padding: '11px 0',
    border: 'none', borderRadius: 10, cursor: 'pointer',
    fontSize: 15, fontWeight: 700, color: '#10141d',
    background: 'linear-gradient(90deg, #ffd23a, #ffb03a)',
  },
  btnDisabled: {
    background: 'rgba(255,255,255,0.10)', color: '#7c86a0', cursor: 'not-allowed',
  },
  btnGhost: {
    width: '100%', marginTop: 10, padding: '9px 0',
    border: '1px solid rgba(255,255,255,0.18)', borderRadius: 10, cursor: 'pointer',
    fontSize: 13, color: '#c3cad9', background: 'transparent',
  },
  warn: { fontSize: 12, color: '#ff9d7a', marginTop: 8 },
  foot: { fontSize: 11, color: '#626c85', textAlign: 'center', marginTop: 14 },
}

// ---- 外卖驿站 ----
function WaimaiBody({ state }) {
  const d = state.delivery
  const remain = d ? Math.max(0, Math.ceil((d.deadlineAt - performance.now()) / 1000)) : 0
  return (
    <>
      <p style={S.desc}>按距离计费，每单约 ¥7–10，完成另得 28 XP。</p>
      <div style={S.rule}>玩法规则：接单 → 限时内送到目的地 → 拿钱。距离越远报酬越高，超时白跑一趟还扣心情。</div>
      {d ? (
        <>
          <div style={{ ...S.rule, color: '#dfe5f0' }}>
            <div>当前订单：送往 <b>{d.name}</b></div>
            <div>报酬 <b style={{ color: '#ffd23a' }}>¥{d.reward}</b>　剩余时间 <b style={{ color: remain < 15 ? '#ff9d7a' : '#52c67a' }}>{remain} 秒</b></div>
          </div>
          <button style={S.btnGhost} onClick={() => cancelDelivery()}>放弃订单</button>
        </>
      ) : (
        <button style={S.btn} onClick={() => takeDelivery()}>接单</button>
      )}
    </>
  )
}

// ---- 普通打工 ----
function JobBody({ loc, state }) {
  const busy = !!(state.job || state.task || state.delivery)
  const tired = state.stamina < loc.staminaCost
  return (
    <>
      <p style={S.desc}>{loc.desc}</p>
      <div style={S.metaRow}>
        <span style={S.chip}>时薪 ¥{loc.hourlyWage} · 本班 ¥{loc.pay}</span>
        <span style={S.chip}>时长 {loc.duration} 秒</span>
        <span style={S.chip}>体力 -{loc.staminaCost || 20}</span>
        <span style={S.chip}>心情 -{loc.moodCost || 8}</span>
      </div>
      <button
        style={{ ...S.btn, ...(busy || tired ? S.btnDisabled : {}) }}
        disabled={busy || tired}
        onClick={() => startJob(loc.id)}
      >
        {busy ? '请先完成当前工作' : '开始干活'}
      </button>
      {tired && !busy && <div style={S.warn}>体力不足，先吃点东西或睡一觉再来。</div>}
    </>
  )
}

// ---- 商店 ----
function HomeBody({ loc, state }) {
  const poor = state.money < loc.rent
  return (
    <>
      <p style={S.desc}>{loc.desc}</p>
      <div style={S.metaRow}>
        <span style={S.chip}>房租 ¥{loc.rent}/晚</span>
        <span style={S.chip}>现在 {fmtTime(state.minute)}</span>
        <span style={S.chip}>睡醒 次日 08:00</span>
      </div>
      <div style={S.rule}>睡一觉：体力回满，心情 +15，但会消耗 25 点饱食度，记得先吃饱。</div>
      <button
        style={{ ...S.btn, ...(poor ? S.btnDisabled : {}) }}
        disabled={poor}
        onClick={() => sleep()}
      >
        睡觉到明天
      </button>
      {poor && <div style={S.warn}>连房租都凑不齐，先去打工赚钱吧。</div>}
    </>
  )
}

// ---- 天台咖啡（山姆印力中心楼顶）----
export function SzPanels() {
  const state = useSz()
  return <><PocketHud state={state}/><Place state={state}/></>
}

function Place({state}) {
  const panel = state.panel

  // Esc 关闭
  useEffect(() => {
    if (!LOC_MAP[panel]) return
    const onKey = (e) => { if (e.key === 'Escape') close() }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [panel])

  if (!panel) return null
  const loc = LOC_MAP[panel]
  if (!loc) return null
  if (loc.type==='shop'||loc.type==='cafe') return <Shop loc={loc} state={state} close={close}/>

  return (
    <div className="city-scrim" style={S.backdrop} onClick={close}>
      <div role="dialog" aria-modal="true" className="city-place" style={S.card} onClick={(e) => e.stopPropagation()}>
        <button style={S.closeBtn} onClick={close} aria-label="关闭">✕</button>

        <div style={S.titleRow}>
          <div style={{ ...S.icon, border: `1px solid ${loc.color}55` }}>{loc.icon}</div>
          <div>
            <h3 style={S.title}>{loc.name}</h3>
            <p style={S.balance}>余额 ¥{state.money}</p>
          </div>
        </div>

        {loc.type === 'job' && (panel === 'job_waimai'
          ? <WaimaiBody state={state} />
          : <JobBody loc={loc} state={state} />)}
        {loc.type === 'home' && <HomeBody loc={loc} state={state} />}

        <div style={S.foot}>点击空白处或按 Esc 关闭</div>
      </div>
    </div>
  )
}
