// 福田站迎宾 · 开场过场（原创 SVG + CSS 动画，按环节分支，约 2.6 秒，支持 reduced-motion）
import { resolveStep } from './model.js'

function StationIntroSvg() {
  return (
    <svg className="wlc-intro-svg" viewBox="0 0 1280 720" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
      <defs>
        <linearGradient id="wlcStHall" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#0f2438" />
          <stop offset="48%" stopColor="#1b3a54" />
          <stop offset="100%" stopColor="#0e1b2a" />
        </linearGradient>
        <linearGradient id="wlcStBeam" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#9bf2ff" stopOpacity="0.34" />
          <stop offset="100%" stopColor="#9bf2ff" stopOpacity="0" />
        </linearGradient>
        <linearGradient id="wlcStFloor" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#203247" />
          <stop offset="100%" stopColor="#0f1826" />
        </linearGradient>
        <linearGradient id="wlcCounterTop" x1="0" y1="0" x2="1" y2="0">
          <stop offset="0%" stopColor="#d9c09d" />
          <stop offset="100%" stopColor="#ebd6b7" />
        </linearGradient>
      </defs>

      {/* 福田站高挑地下换乘厅 */}
      <rect width="1280" height="720" fill="url(#wlcStHall)" />

      {/* 玻璃采光穹顶与晨光光束 */}
      <path d="M180 0 L1100 0 L980 120 L300 120 Z" fill="#2c5f7f" opacity="0.55" />
      <g stroke="#7ad8ec" strokeWidth="2" opacity="0.32">
        <line x1="360" y1="0" x2="410" y2="120" />
        <line x1="540" y1="0" x2="555" y2="120" />
        <line x1="740" y1="0" x2="725" y2="120" />
        <line x1="920" y1="0" x2="870" y2="120" />
        <line x1="255" y1="58" x2="1025" y2="58" />
      </g>
      <polygon className="wlc-beam" points="330,118 520,118 440,490 190,490" fill="url(#wlcStBeam)" />
      <polygon className="wlc-beam wlc-beam-2" points="730,118 930,118 1060,490 800,490" fill="url(#wlcStBeam)" />

      {/* 站厅立柱与地面 */}
      <rect x="0" y="420" width="1280" height="300" fill="url(#wlcStFloor)" />
      <g opacity="0.22" stroke="#8ec8e8" strokeWidth="1.5">
        <line x1="0" y1="470" x2="1280" y2="470" />
        <line x1="0" y1="540" x2="1280" y2="540" />
        <line x1="220" y1="420" x2="80" y2="720" />
        <line x1="520" y1="420" x2="460" y2="720" />
        <line x1="760" y1="420" x2="820" y2="720" />
        <line x1="1060" y1="420" x2="1200" y2="720" />
      </g>
      <rect x="86" y="120" width="54" height="320" rx="6" fill="#182e46" />
      <rect x="1140" y="120" width="54" height="320" rx="6" fill="#182e46" />

      {/* 悬挂式福田站导向灯箱 */}
      <g className="wlc-sign-drop">
        <rect x="380" y="120" width="6" height="44" fill="#6d8ba6" />
        <rect x="894" y="120" width="6" height="44" fill="#6d8ba6" />
        <rect x="310" y="160" width="660" height="74" rx="10" fill="#0d2236" stroke="#36b5c4" strokeWidth="2.5" />
        <rect x="322" y="172" width="118" height="50" rx="7" fill="#0ea89d" />
        <text x="381" y="204" textAnchor="middle" fill="#ffffff" fontSize="22" fontWeight="800">福田站</text>
        <text x="462" y="194" fill="#e8f7ff" fontSize="20" fontWeight="700">南侧出站口 · 往会展中心 →</text>
        <text x="462" y="216" fill="#89c5d9" fontSize="13" letterSpacing="1">FUTIAN STATION · EXIT SOUTH · METRO 1/2/3/4/11</text>
      </g>

      {/* 一排地铁出站闸机 + 绿色放行灯 */}
      <g transform="translate(210,330)">
        {[0, 120, 240, 360, 480, 600, 720].map((gx, i) => (
          <g key={gx} transform={`translate(${gx},0)`}>
            <rect x="0" y="28" width="26" height="78" rx="5" fill="#c7d8e8" />
            <rect x="4" y="34" width="18" height="16" rx="3" fill="#163147" />
            <circle cx="13" cy="42" r="4.5" fill="#35e3a8" className="wlc-gate-led" style={{ animationDelay: `${i * 0.16}s` }} />
            <rect x="26" y="64" width="32" height="10" rx="3" fill="#ff736a" opacity="0.55" />
            <rect x="64" y="64" width="30" height="10" rx="3" fill="#35e3a8" opacity="0.5" />
          </g>
        ))}
      </g>

      {/* 涌出的早高峰旅客剪影（拖着登机箱与通勤包） */}
      <g className="wlc-crowd-a">
        <g transform="translate(250,342)">
          <circle cx="34" cy="24" r="14" fill="#6390b3" />
          <path d="M18 44 Q34 38 50 44 L54 108 L14 108 Z" fill="#4e799c" />
          <rect x="58" y="66" width="26" height="40" rx="5" fill="#2c4e6b" stroke="#8cc3e0" strokeWidth="2" />
          <line x1="71" y1="48" x2="71" y2="66" stroke="#8cc3e0" strokeWidth="2.5" />
        </g>
        <g transform="translate(520,336)">
          <circle cx="36" cy="24" r="15" fill="#7aa9c9" />
          <path d="M18 45 Q36 38 54 45 L60 116 L12 116 Z" fill="#5e8db0" />
          <rect x="8" y="62" width="16" height="28" rx="4" fill="#d9a15b" />
        </g>
        <g transform="translate(830,344)">
          <circle cx="34" cy="22" r="14" fill="#5b84a6" />
          <path d="M18 42 Q34 36 50 42 L54 108 L14 108 Z" fill="#3f688a" />
          <rect x="56" y="70" width="24" height="36" rx="4" fill="#213c56" stroke="#6ea5c9" strokeWidth="2" />
        </g>
      </g>

      {/* 近景：福田站出行服务台 + 三叠换乘卡片 */}
      <g className="wlc-desk-rise" transform="translate(180,478)">
        <rect x="0" y="22" width="920" height="230" rx="16" fill="#132c42" stroke="#36b5c4" strokeWidth="2" />
        <rect x="-14" y="0" width="948" height="32" rx="10" fill="url(#wlcCounterTop)" />
        <rect x="332" y="70" width="256" height="58" rx="10" fill="#0d2134" stroke="#18b7ad" strokeWidth="2" />
        <text x="460" y="105" textAnchor="middle" fill="#6bf0e6" fontSize="22" fontWeight="800" letterSpacing="2">
          福田站出行服务台
        </text>

        {/* 三叠卡片轮廓（橙 / 青绿 / 珊瑚） */}
        {[
          { x: 145, color: '#e88b3a', top: '#ffd8b0' },
          { x: 408, color: '#0ea89d', top: '#aef7f0', glow: true },
          { x: 672, color: '#d95b66', top: '#ffc9cf' },
        ].map(s => (
          <g key={s.x} transform={`translate(${s.x},-36)`}>
            {s.glow && <ellipse cx="52" cy="34" rx="68" ry="18" fill="#32e5d6" opacity="0.28" className="wlc-pulse" />}
            <rect x="4" y="20" width="96" height="22" rx="5" fill={s.color} opacity="0.7" />
            <rect x="2" y="10" width="96" height="22" rx="5" fill={s.color} opacity="0.88" />
            <rect x="0" y="0" width="96" height="22" rx="5" fill={s.top} stroke={s.color} strokeWidth="2.5" />
          </g>
        ))}
      </g>
    </svg>
  )
}

function AvenueIntroSvg() {
  return (
    <svg className="wlc-intro-svg" viewBox="0 0 1280 720" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
      <defs>
        <linearGradient id="wlcAvSky" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#1b5d99" />
          <stop offset="56%" stopColor="#5aa9df" />
          <stop offset="100%" stopColor="#cdefff" />
        </linearGradient>
        <linearGradient id="wlcAvWalk" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#cfd8e2" />
          <stop offset="100%" stopColor="#8fa0b3" />
        </linearGradient>
      </defs>

      {/* 深圳晨间晴空 */}
      <rect width="1280" height="720" fill="url(#wlcAvSky)" />
      <circle cx="1040" cy="148" r="76" fill="#fff3c4" opacity="0.82" />
      <circle cx="1040" cy="148" r="126" fill="#ffe799" opacity="0.24" />

      {/* 远景福田 CBD 楼群 + 平安中心剪影 */}
      <g className="wlc-skyline-pan" fill="#2c5b87" opacity="0.72">
        <rect x="40" y="210" width="76" height="230" />
        <rect x="132" y="168" width="90" height="272" />
        <rect x="242" y="226" width="84" height="214" />
        {/* 平安金融中心简化剪影 */}
        <path d="M388 440 L388 122 L416 74 L452 74 L480 122 L480 440 Z" fill="#214a72" />
        <rect x="431" y="28" width="6" height="48" fill="#214a72" />
        <rect x="520" y="196" width="106" height="244" />
        <rect x="652" y="160" width="96" height="280" />
        <rect x="780" y="214" width="110" height="226" />
        <rect x="920" y="182" width="98" height="258" />
        <rect x="1050" y="228" width="124" height="212" />
      </g>

      {/* 深南大道行道椰树与绿化带 */}
      <rect x="0" y="416" width="1280" height="36" fill="#2c8c68" />
      {[120, 340, 620, 960, 1170].map((px, i) => (
        <g key={px} transform={`translate(${px},272)`} className="wlc-palm" style={{ animationDelay: `${i * 0.25}s` }}>
          <path d="M0 154 Q8 76 4 0" stroke="#5b4d3e" strokeWidth="10" fill="none" strokeLinecap="round" />
          <path d="M4 2 Q-46 -12 -74 22" stroke="#1e7d5a" strokeWidth="9" fill="none" strokeLinecap="round" />
          <path d="M4 2 Q48 -14 78 18" stroke="#24946b" strokeWidth="9" fill="none" strokeLinecap="round" />
          <path d="M4 0 Q-26 -38 -58 -18" stroke="#2ca87a" strokeWidth="8" fill="none" strokeLinecap="round" />
          <path d="M4 0 Q30 -40 62 -16" stroke="#2ca87a" strokeWidth="8" fill="none" strokeLinecap="round" />
        </g>
      ))}

      {/* 绿底白字深南大道·益田路口路牌 */}
      <g transform="translate(150,256)">
        <rect x="96" y="76" width="10" height="156" fill="#4e657a" />
        <rect x="0" y="0" width="212" height="80" rx="8" fill="#137a4e" stroke="#e9fff4" strokeWidth="3" />
        <text x="106" y="34" textAnchor="middle" fill="#ffffff" fontSize="22" fontWeight="800">益田路口 →</text>
        <text x="106" y="60" textAnchor="middle" fill="#c9f7e2" fontSize="13">深南大道南侧人行道</text>
      </g>

      {/* 南侧人行道与黄色盲道 */}
      <rect x="0" y="450" width="1280" height="270" fill="url(#wlcAvWalk)" />
      <rect x="0" y="558" width="1280" height="24" fill="#e8bf45" opacity="0.88" />
      <path className="wlc-walk-dash" d="M0 570 L1280 570" stroke="#c89b24" strokeWidth="4" strokeDasharray="18 14" />

      {/* 益田路口引导台遮阳棚 + 挥手并佩戴工牌的同事 */}
      <g className="wlc-booth-approach" transform="translate(724,330)">
        {/* 遮阳棚支架与青蓝顶棚 */}
        <rect x="18" y="68" width="10" height="196" fill="#526b82" />
        <rect x="268" y="68" width="10" height="196" fill="#526b82" />
        <path d="M-12 72 L148 16 L308 72 Z" fill="#0d8f8b" />
        <rect x="-12" y="68" width="320" height="26" rx="4" fill="#0a6d75" />
        <text x="148" y="86" textAnchor="middle" fill="#e8fffd" fontSize="15" fontWeight="800" letterSpacing="2">
          福田出行 · 益田路口引导台
        </text>

        {/* 戴工牌的同事陈工 */}
        <g transform="translate(106,102)">
          <circle cx="42" cy="24" r="20" fill="#f5cca8" />
          <path d="M22 20 Q42 0 62 20 Z" fill="#1e2d3f" />
          <circle cx="35" cy="24" r="2.4" fill="#1c2735" />
          <circle cx="49" cy="24" r="2.4" fill="#1c2735" />
          <path d="M36 33 Q42 38 48 33" stroke="#994b3b" strokeWidth="2.4" fill="none" strokeLinecap="round" />
          {/* 挥动的右手 */}
          <g className="wlc-wave-arm">
            <path d="M64 62 Q92 42 100 18" stroke="#0ea89d" strokeWidth="14" strokeLinecap="round" fill="none" />
            <circle cx="101" cy="14" r="9" fill="#f5cca8" />
          </g>
          {/* 青绿色引导马甲 */}
          <path d="M16 48 Q42 40 68 48 L74 114 L10 114 Z" fill="#0ea89d" />
          {/* 胸前显眼的白底青边工牌 + 挂绳 */}
          <path d="M30 48 L42 66 L54 48" stroke="#d8f8ff" strokeWidth="3" fill="none" />
          <rect x="31" y="64" width="22" height="28" rx="4" fill="#ffffff" stroke="#0d5b68" strokeWidth="2" className="wlc-badge-glint" />
          <rect x="35" y="69" width="14" height="6" rx="1.5" fill="#0ea89d" />
          <line x1="35" y1="80" x2="49" y2="80" stroke="#628096" strokeWidth="2" />
          <line x1="35" y1="85" x2="46" y2="85" stroke="#628096" strokeWidth="2" />
        </g>

        {/* 引导台桌面 */}
        <rect x="26" y="194" width="244" height="72" rx="10" fill="#15354c" stroke="#39c5bd" strokeWidth="2.5" />
        <rect x="16" y="184" width="264" height="18" rx="6" fill="#edf4f9" />
      </g>
    </svg>
  )
}

export default function Intro({ scene, reduced }) {
  const { index, meta, step } = resolveStep(scene)
  return (
    <div className="wlc-intro" data-reduced={reduced || undefined}>
      {index === 0 ? <StationIntroSvg /> : <AvenueIntroSvg />}
      <div className="wlc-intro-caption">
        <span className="wlc-pill">{meta.badge}</span>
        <h2>{step.title}</h2>
        <p className="wlc-intro-place">{step.name}</p>
        <p className="wlc-intro-line">{meta.introLine}</p>
      </div>
    </div>
  )
}
