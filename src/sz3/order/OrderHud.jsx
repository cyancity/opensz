import { useEffect, useState, useSyncExternalStore } from 'react'
import { drive, onDrive } from '../../drive/store.js'
import { useSz } from '../store.js'
import { subscribeTouchMode, wantsTouch } from '../touch/device.js'
import { scheduleDecay } from './authority.js'
import { useLimit } from './InlineLimit.jsx'
import { strictHours } from './law.js'
import './orderHud.css'

const NOTICE_MS = 5000
const driving = () => drive.mode === 'drive'

function ExitHint() {
  const inVehicle = useSyncExternalStore(onDrive, driving)
  const touch = useSyncExternalStore(subscribeTouchMode, wantsTouch)
  if (!inVehicle) return null
  return <span className="sz-order-exit">{touch ? '点「下车」' : <>按 <kbd>F</kbd> 下车</>}</span>
}

// 以本次停驾的截止时间为 key。读档、切页和普通提醒不能续期。
function SuspensionCard({ law, limit }) {
  const [{ end, delay }] = useState(() => {
    const event = law.history?.find(e => e.at + e.lockMinutes * 60000 === law.lockedUntil)
    const now = Date.now()
    const start = Math.min(now, event?.at ?? law.decayFrom ?? now)
    return { end: start + NOTICE_MS, delay: start - now }
  })
  const [closed, close] = useState(false)
  useEffect(() => {
    const left = end - Date.now()
    if (closed || left <= 0) return
    const timer = setTimeout(() => close(true), left)
    return () => clearTimeout(timer)
  }, [closed, end])
  if (closed || Date.now() >= end) return null
  return <div className="sz-order-card" style={{ animationDelay: delay + 'ms' }}>
    <div className="sz-order-summary" role="status">
      <svg aria-hidden="true" viewBox="0 0 32 32" fill="none" stroke="currentColor" strokeWidth="2">
        <circle cx="16" cy="16" r="13" />
        <path d="M12.5 11v10m7-10v10" strokeWidth="3.5" strokeLinecap="round" />
      </svg>
      <div><strong>暂停驾驶</strong><span>{limit.reason}</span></div>
      <b aria-hidden="true">{limit.time}</b>
    </div>
    <div className="sz-order-detail">
      <span>可下车步行，地图和手机正常使用</span>
      <ExitHint />
    </div>
    <button type="button" className="sz-order-close" aria-label="关闭停驾提示"
      onPointerDown={e => { e.preventDefault(); e.stopPropagation() }}
      onClick={e => { e.stopPropagation(); close(true) }}>
      <svg aria-hidden="true" viewBox="0 0 16 16" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round">
        <path d="m4 4 8 8m0-8-8 8" />
      </svg>
    </button>
  </div>
}

export default function OrderHud() {
  const state = useSz()
  useEffect(() => scheduleDecay(state.law), [state.law])
  const strict = strictHours(state)
  const limit = useLimit(state)
  if (!strict && !limit) return null
  return <div className="sz-order" hidden={!!(state.panel || state.portrait)}>
    {strict && <div className="sz-order-badge">
      <svg aria-hidden="true" width="16" height="16" viewBox="0 0 16 16"
        fill="none" stroke="var(--hud-ink)" strokeWidth="1.5" strokeLinejoin="round">
        <path d="M8 1 14 3v4q0 5-6 8-6-3-6-8V3Z M5 8l2 2 4-4" />
      </svg>
      <span>执法时段</span>
    </div>}
    {limit && <div className="sz-order-lock">
      <span className="sz-order-reason">{limit.reason} · </span>
      <span>停驾</span>
      <span role="timer">{limit.time}</span>
    </div>}
    {limit && <SuspensionCard key={state.law.lockedUntil} law={state.law} limit={limit} />}
  </div>
}
