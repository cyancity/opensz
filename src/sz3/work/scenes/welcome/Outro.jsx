// 福田站迎宾 · 收工画面卡（按环节展示装袋出发 / 盖章归档的成果插画）
import { resolveStep } from './model.js'

function Step0Art() {
  return (
    <svg viewBox="0 0 280 130" className="wlc-outro-svg" aria-hidden="true">
      <rect width="280" height="130" rx="14" fill="#10293f" />
      <circle cx="220" cy="36" r="46" fill="#23c9b7" opacity="0.14" />
      {/* 蓝色迎宾斜挎袋 + 装好的换乘指南 */}
      <g transform="translate(86,18)">
        <path d="M18 32 Q54 -8 90 32" stroke="#5ed8e0" strokeWidth="5" fill="none" />
        <rect x="24" y="14" width="60" height="26" rx="5" fill="#aef7f0" stroke="#0ea89d" strokeWidth="2.5" />
        <rect x="46" y="12" width="16" height="28" rx="2" fill="#ffffff" stroke="#1b8dd4" strokeWidth="1.5" />
        <rect x="10" y="30" width="88" height="68" rx="12" fill="#135d85" stroke="#5bd4e0" strokeWidth="2.5" />
        <text x="54" y="68" textAnchor="middle" fill="#dcfbff" fontSize="13" fontWeight="800">换乘指南 ×35</text>
        <circle cx="94" cy="34" r="14" fill="#23c993" stroke="#fff" strokeWidth="2.5" />
        <text x="94" y="39" textAnchor="middle" fill="#fff" fontSize="14" fontWeight="900">✓</text>
      </g>
    </svg>
  )
}

function Step1Art() {
  return (
    <svg viewBox="0 0 280 130" className="wlc-outro-svg" aria-hidden="true">
      <rect width="280" height="130" rx="14" fill="#10293f" />
      <circle cx="62" cy="96" r="52" fill="#ffd257" opacity="0.14" />
      {/* 盖了红章的交接单 */}
      <g transform="translate(46,16)">
        <rect width="124" height="98" rx="8" fill="#fbfaf5" stroke="#cddae6" strokeWidth="2" />
        <rect x="14" y="14" width="64" height="8" rx="3" fill="#0ea89d" />
        <line x1="14" y1="34" x2="108" y2="34" stroke="#9eb2c4" strokeWidth="2.5" />
        <line x1="14" y1="48" x2="94" y2="48" stroke="#9eb2c4" strokeWidth="2.5" />
        <path d="M18 76 Q36 60 52 74 T82 68" stroke="#163552" strokeWidth="2.6" fill="none" strokeLinecap="round" />
        {/* 红章 */}
        <g transform="translate(88,68) rotate(-14)">
          <circle r="20" fill="rgba(229,72,77,0.12)" stroke="#e5484d" strokeWidth="2.5" />
          <text y="4" textAnchor="middle" fill="#e5484d" fontSize="10" fontWeight="900">已交接</text>
        </g>
      </g>
      {/* 挥手陈工 */}
      <g transform="translate(186,26)">
        <circle cx="30" cy="24" r="16" fill="#f5cca8" />
        <path d="M14 20 Q30 4 46 20 Z" fill="#1f2e40" />
        <path d="M10 44 Q30 37 50 44 L54 88 L6 88 Z" fill="#0ea89d" />
        <rect x="23" y="50" width="14" height="18" rx="2.5" fill="#fff" stroke="#085966" strokeWidth="1.5" />
        <path d="M48 52 Q64 38 66 20" stroke="#0ea89d" strokeWidth="8" strokeLinecap="round" fill="none" />
        <circle cx="66" cy="18" r="5.5" fill="#f5cca8" />
      </g>
    </svg>
  )
}

export default function Outro({ scene, result, reduced }) {
  const { index, step } = resolveStep(scene)
  const title = result?.title || `${step.title} · 完成`
  const note = result?.note || (index === 0 ? '换乘卡已核对装袋，前往益田路口交接。' : '换乘卡已清点签收，早高峰引导就位。')
  const stats = result?.stats || []

  return (
    <div className="wlc-outro-card" data-reduced={reduced || undefined}>
      {index === 0 ? <Step0Art /> : <Step1Art />}
      <span className="wlc-outro-badge">{index === 0 ? '福田站 · 备卡完成' : '益田路口 · 交接完成'}</span>
      <h2>{title}</h2>
      <p>{note}</p>
      {stats.length > 0 && (
        <div className="wlc-outro-stats">
          {stats.map(s => (
            <div key={s.label}>
              <small>{s.label}</small>
              <b>{s.value}</b>
            </div>
          ))}
        </div>
      )}
    </div>
  )
}
