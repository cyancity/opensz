// 展会签到与引导 · 开场过场动画（按环节 0/1/2 切换地点与处境）
import { resolveStep } from './logic.js'

const SUBTITLES = [
  { kicker: '会展中心站 · D 口', lead: '走出地铁 D 口，会务组递来临时工牌与签到平板', tag: '环节 1 / 3 · 接收电子名单' },
  { kicker: '会展中心 · 北门', lead: '早高峰观众涌向北门，预约与现场登记混成一团', tag: '环节 2 / 3 · 布置入口' },
  { kicker: '会展中心 · 服务台', lead: '暮色洒满玻璃中庭，闭馆前还差最后一轮清点交接', tag: '环节 3 / 3 · 收班交接' },
]

function ExpoHallArch({ y = 210, tint = '#2fd4e6' }) {
  // 深圳会展中心标志性弧形钢架玻璃大棚剪影（原创简化几何）
  return (
    <g opacity="0.88">
      <path d={`M60 ${y} Q320 ${y - 96} 580 ${y} Z`} fill="#102542" stroke={tint} strokeWidth="2.5" />
      <path d={`M95 ${y} Q320 ${y - 74} 545 ${y}`} fill="none" stroke={tint} strokeOpacity="0.45" strokeWidth="1.5" />
      {[150, 215, 280, 345, 410, 475].map(x => (
        <line key={x} x1={x} y1={y - 48} x2={x} y2={y} stroke={tint} strokeOpacity="0.28" strokeWidth="1.5" />
      ))}
      <rect x="44" y={y} width="552" height="10" rx="2" fill="#0d1e36" />
    </g>
  )
}

function IntroStep0({ reduced }) {
  return (
    <svg className="ex-intro-svg" viewBox="0 0 640 340" aria-hidden="true">
      <defs>
        <linearGradient id="exIn0Sky" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#0b1c36" />
          <stop offset="65%" stopColor="#173a61" />
          <stop offset="100%" stopColor="#265d82" />
        </linearGradient>
      </defs>
      <rect width="640" height="340" fill="url(#exIn0Sky)" />
      {/* 晨光光束 */}
      <polygon points="480,0 640,0 560,260 360,260" fill="#8be8ff" opacity="0.09" />
      {/* 远景会展中心大棚 */}
      <ExpoHallArch y={214} tint="#4ae2f5" />
      {/* 地面广场 */}
      <rect x="0" y="214" width="640" height="126" fill="#0e1b30" />
      <line x1="0" y1="214" x2="640" y2="214" stroke="#4ae2f5" strokeOpacity="0.35" strokeWidth="2" />
      {/* 左侧地铁 D 口标识牌 */}
      <g transform="translate(52,138)">
        <rect x="0" y="0" width="96" height="44" rx="8" fill="#0f2c4c" stroke="#36d4e6" strokeWidth="2" />
        <rect x="8" y="8" width="28" height="28" rx="6" fill="#1cb57e" />
        <text x="22" y="28" textAnchor="middle" fill="#fff" fontSize="16" fontWeight="800">D</text>
        <text x="44" y="21" fill="#d9f4ff" fontSize="11" fontWeight="700">会展中心</text>
        <text x="44" y="34" fill="#7fd7ea" fontSize="9">出口 · EXIT</text>
        <rect x="44" y="44" width="8" height="46" fill="#1e3c5c" />
      </g>
      {/* 升起的工牌与签到平板 */}
      <g className={reduced ? '' : 'ex-intro-rise'}>
        {/* 平板 */}
        <g transform="translate(230,152)">
          <rect x="0" y="0" width="186" height="126" rx="14" fill="#182b47" stroke="#62d9ec" strokeWidth="2.5" />
          <rect x="12" y="12" width="162" height="102" rx="8" fill="#091526" />
          <rect x="24" y="24" width="76" height="8" rx="4" fill="#34d2e6" opacity="0.8" />
          <rect x="24" y="42" width="138" height="12" rx="4" fill="#163253" />
          <rect x="24" y="62" width="102" height="12" rx="4" fill="#163253" />
          <rect x="24" y="84" width="64" height="18" rx="6" fill="#24b7c9" />
          <text x="56" y="96" textAnchor="middle" fill="#061423" fontSize="10" fontWeight="800">临时登录</text>
          <circle cx="152" cy="92" r="10" fill="#39d98a" opacity="0.24" />
          <path d="M147 92 l4 4 l7 -8" fill="none" stroke="#39d98a" strokeWidth="2.5" strokeLinecap="round" />
        </g>
        {/* 挂绳工牌 */}
        <g transform="translate(454,132)">
          <path d="M22 -24 L42 12 M62 -24 L42 12" stroke="#36d4e6" strokeWidth="4" strokeLinecap="round" />
          <rect x="10" y="10" width="64" height="92" rx="9" fill="#eef6ff" stroke="#36d4e6" strokeWidth="2" />
          <rect x="10" y="10" width="64" height="22" rx="8" fill="#189bb2" />
          <text x="42" y="25" textAnchor="middle" fill="#fff" fontSize="10" fontWeight="700">会务临时证</text>
          <circle cx="42" cy="52" r="11" fill="#c5daf2" />
          <text x="42" y="79" textAnchor="middle" fill="#123052" fontSize="10" fontWeight="800">EXPO-042</text>
          <text x="42" y="93" textAnchor="middle" fill="#4f6d8c" fontSize="8">口令 7391</text>
        </g>
      </g>
    </svg>
  )
}

function IntroStep1({ reduced }) {
  return (
    <svg className="ex-intro-svg" viewBox="0 0 640 340" aria-hidden="true">
      <defs>
        <linearGradient id="exIn1Sky" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#102542" />
          <stop offset="60%" stopColor="#1e4873" />
          <stop offset="100%" stopColor="#2e678c" />
        </linearGradient>
      </defs>
      <rect width="640" height="340" fill="url(#exIn1Sky)" />
      <ExpoHallArch y={196} tint="#5be6f7" />
      {/* 北门大门框与顶灯 */}
      <rect x="120" y="138" width="400" height="62" rx="6" fill="#0d223d" stroke="#53d6eb" strokeWidth="2" />
      <text x="320" y="164" textAnchor="middle" fill="#dbf7ff" fontSize="16" fontWeight="800" letterSpacing="3">会展中心 · 北门</text>
      <text x="225" y="186" textAnchor="middle" fill="#49e2f5" fontSize="11" fontWeight="700">预约通道</text>
      <text x="415" y="186" textAnchor="middle" fill="#f7be59" fontSize="11" fontWeight="700">现场登记</text>
      {/* 透视地面 */}
      <polygon points="0,340 120,200 520,200 640,340" fill="#101f36" />
      <line x1="320" y1="200" x2="320" y2="340" stroke="#53d6eb" strokeDasharray="8 8" strokeWidth="2" opacity="0.5" />
      {/* 两队正在涌来的人流剪影 */}
      <g className={reduced ? '' : 'ex-intro-walk-l'}>
        {[170, 212, 250].map((x, idx) => (
          <g key={x} transform={`translate(${x},${264 + idx * 14})`}>
            <circle cx="0" cy="-26" r="9" fill="#63e2f5" />
            <rect x="-10" y="-14" width="20" height="28" rx="8" fill="#268ba8" />
          </g>
        ))}
      </g>
      <g className={reduced ? '' : 'ex-intro-walk-r'}>
        {[385, 426, 468].map((x, idx) => (
          <g key={x} transform={`translate(${x},${264 + idx * 14})`}>
            <circle cx="0" cy="-26" r="9" fill="#fad078" />
            <rect x="-10" y="-14" width="20" height="28" rx="8" fill="#c78332" />
          </g>
        ))}
      </g>
      {/* 正在拉开的隔离带柱 */}
      <g className={reduced ? '' : 'ex-intro-belt'}>
        <rect x="298" y="226" width="8" height="46" rx="3" fill="#c6d7eb" />
        <rect x="334" y="226" width="8" height="46" rx="3" fill="#c6d7eb" />
        <line x1="306" y1="238" x2="334" y2="238" stroke="#36d4e6" strokeWidth="5" strokeLinecap="round" />
      </g>
    </svg>
  )
}

function IntroStep2({ reduced }) {
  return (
    <svg className="ex-intro-svg" viewBox="0 0 640 340" aria-hidden="true">
      <defs>
        <linearGradient id="exIn2Sky" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#1b2242" />
          <stop offset="52%" stopColor="#584366" />
          <stop offset="86%" stopColor="#c77954" />
          <stop offset="100%" stopColor="#e8a86b" />
        </linearGradient>
      </defs>
      <rect width="640" height="340" fill="url(#exIn2Sky)" />
      {/* 玻璃幕墙钢构网格 */}
      <g stroke="#ffe4c4" strokeOpacity="0.22" strokeWidth="2">
        {[80, 160, 240, 320, 400, 480, 560].map(x => (
          <line key={x} x1={x} y1="0" x2={x} y2="230" />
        ))}
        <line x1="0" y1="90" x2="640" y2="90" />
        <line x1="0" y1="170" x2="640" y2="170" />
      </g>
      {/* 闭馆时钟 */}
      <g transform="translate(500,44)">
        <rect x="0" y="0" width="96" height="40" rx="8" fill="#141e33" fillOpacity="0.85" stroke="#f5b867" strokeWidth="1.5" />
        <text x="48" y="26" textAnchor="middle" fill="#ffd99e" fontSize="16" fontWeight="800">17:30</text>
      </g>
      {/* 服务台台面 */}
      <rect x="0" y="220" width="640" height="120" fill="#131e33" />
      <rect x="64" y="206" width="512" height="22" rx="6" fill="#233754" stroke="#f0b26a" strokeOpacity="0.55" />
      {/* 签到册与核对平板 */}
      <g className={reduced ? '' : 'ex-intro-rise'}>
        <rect x="170" y="148" width="168" height="114" rx="12" fill="#182a45" stroke="#f5b867" strokeWidth="2.5" />
        <rect x="182" y="160" width="144" height="90" rx="6" fill="#0b1526" />
        <text x="196" y="182" fill="#ffd89c" fontSize="11" fontWeight="700">收班签到汇总</text>
        <rect x="196" y="192" width="102" height="10" rx="4" fill="#39d98a" />
        <rect x="196" y="210" width="24" height="10" rx="4" fill="#f5b041" />
        <text x="196" y="236" fill="#9fb9d9" fontSize="10">实到 39 · 待核 3</text>
        {/* 交接单夹板 */}
        <g transform="translate(374,158)">
          <rect x="0" y="0" width="98" height="108" rx="8" fill="#eef4fb" stroke="#89a5c7" strokeWidth="2" />
          <rect x="28" y="-6" width="42" height="14" rx="4" fill="#4f6d94" />
          <rect x="14" y="24" width="70" height="7" rx="3" fill="#2c496e" opacity="0.65" />
          <rect x="14" y="42" width="54" height="7" rx="3" fill="#2c496e" opacity="0.45" />
          <rect x="14" y="60" width="64" height="7" rx="3" fill="#2c496e" opacity="0.45" />
          <circle cx="70" cy="84" r="14" fill="none" stroke="#e57f4c" strokeWidth="2.5" strokeDasharray="4 2" />
        </g>
      </g>
    </svg>
  )
}

export default function Intro({ scene, reduced }) {
  const step = resolveStep(scene)
  const info = SUBTITLES[step.index] || SUBTITLES[0]
  return (
    <div className={'ex-intro' + (reduced ? ' is-reduced' : '')}>
      <div className="ex-intro-stage">
        {step.index === 0 && <IntroStep0 reduced={reduced} />}
        {step.index === 1 && <IntroStep1 reduced={reduced} />}
        {step.index === 2 && <IntroStep2 reduced={reduced} />}
      </div>
      <div className="ex-intro-caption">
        <span className="ex-intro-tag">{info.tag}</span>
        <h2>{info.kicker}</h2>
        <p>{info.lead}</p>
      </div>
    </div>
  )
}
