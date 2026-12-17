// 展会签到与引导 · 收工结算卡（带原创成果插画）
import { resolveStep } from './logic.js'

function OutroGraphic({ index }) {
  if (index === 0) {
    return (
      <svg className="ex-outro-svg" viewBox="0 0 280 120" aria-hidden="true">
        <rect x="52" y="14" width="176" height="92" rx="14" fill="#11243e" stroke="#39d98a" strokeWidth="2.5" />
        <rect x="64" y="26" width="152" height="68" rx="8" fill="#091627" />
        <rect x="78" y="40" width="76" height="8" rx="4" fill="#34d2e6" />
        <rect x="78" y="56" width="112" height="8" rx="4" fill="#39d98a" />
        <rect x="78" y="72" width="60" height="8" rx="4" fill="#2d6c88" />
        <circle cx="204" cy="40" r="14" fill="#39d98a" />
        <path d="M198 40 l4 4 l8 -9" fill="none" stroke="#062118" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
    )
  }
  if (index === 1) {
    return (
      <svg className="ex-outro-svg" viewBox="0 0 280 120" aria-hidden="true">
        <rect x="24" y="18" width="104" height="84" rx="12" fill="#102b44" stroke="#36d4e6" strokeWidth="2" />
        <rect x="152" y="18" width="104" height="84" rx="12" fill="#2b2316" stroke="#f5b041" strokeWidth="2" />
        <text x="76" y="44" textAnchor="middle" fill="#7beeff" fontSize="12" fontWeight="800">预约列</text>
        <path d="M76 86 V56 M66 66 L76 56 L86 66" fill="none" stroke="#39d98a" strokeWidth="3.5" strokeLinecap="round" strokeLinejoin="round" />
        <text x="204" y="44" textAnchor="middle" fill="#ffd48a" fontSize="12" fontWeight="800">现场登记</text>
        <path d="M204 86 V56 M194 66 L204 56 L214 66" fill="none" stroke="#39d98a" strokeWidth="3.5" strokeLinecap="round" strokeLinejoin="round" />
        <line x1="140" y1="24" x2="140" y2="96" stroke="#6f90b3" strokeWidth="3" strokeDasharray="5 5" />
      </svg>
    )
  }
  return (
    <svg className="ex-outro-svg" viewBox="0 0 280 120" aria-hidden="true">
      <rect x="44" y="14" width="116" height="92" rx="10" fill="#eef6ff" stroke="#39d98a" strokeWidth="2.5" />
      <text x="102" y="38" textAnchor="middle" fill="#133154" fontSize="12" fontWeight="800">收班交接表</text>
      <text x="102" y="58" textAnchor="middle" fill="#1d6f52" fontSize="11" fontWeight="700">实到 39 / 未签 3</text>
      <text x="102" y="76" textAnchor="middle" fill="#4c6b8c" fontSize="10">EXPO-042 已注销</text>
      <circle cx="136" cy="84" r="14" fill="none" stroke="#1ca86e" strokeWidth="2.5" />
      <text x="136" y="88" textAnchor="middle" fill="#1ca86e" fontSize="9" fontWeight="800">已核</text>
      {/* 已归还的工牌 */}
      <g transform="translate(182,24)">
        <path d="M24 0 L12 20 M24 0 L36 20" stroke="#36d4e6" strokeWidth="3" />
        <rect x="4" y="18" width="40" height="58" rx="6" fill="#172f4d" stroke="#53d6eb" strokeWidth="2" />
        <text x="24" y="48" textAnchor="middle" fill="#bfefff" fontSize="9" fontWeight="700">已归还</text>
      </g>
    </svg>
  )
}

export default function Outro({ scene, result, reduced }) {
  const step = resolveStep(scene)
  const clean = result?.mistakes === 0
  return (
    <div className={'ex-outro' + (reduced ? ' is-reduced' : '')}>
      <OutroGraphic index={result?.stepIndex ?? step.index} />
      <div className="ex-outro-badges">
        <span className="ex-outro-pill">{step.name}</span>
        {clean && <span className="ex-outro-pill is-gold">零失误交接</span>}
      </div>
      <h2>{result?.title || `${step.title} · 完成`}</h2>
      <p>{result?.note || '本环节已按会务规范完成。'}</p>
    </div>
  )
}
