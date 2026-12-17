// 原创 SVG 插画组件：会展中心 1 号馆开场过场、馆内场景、观众小人、展品图标、夕阳收工图

export function IntroSvg({ reduced }) {
  return (
    <svg className="jex-intro-svg" viewBox="0 0 960 540" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
      <defs>
        <linearGradient id="jexSky" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#0f2344" />
          <stop offset="48%" stopColor="#1e4273" />
          <stop offset="100%" stopColor="#35689b" />
        </linearGradient>
        <linearGradient id="jexFloor" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#1b2a42" />
          <stop offset="100%" stopColor="#0d1524" />
        </linearGradient>
        <linearGradient id="jexArch" x1="0" y1="0" x2="1" y2="0">
          <stop offset="0%" stopColor="#e87b35" />
          <stop offset="50%" stopColor="#f5a638" />
          <stop offset="100%" stopColor="#3b9eff" />
        </linearGradient>
        <radialGradient id="jexLampGlow" cx="50%" cy="40%" r="60%">
          <stop offset="0%" stopColor="#fff3c4" stopOpacity="0.95" />
          <stop offset="45%" stopColor="#ffd17a" stopOpacity="0.35" />
          <stop offset="100%" stopColor="#ffd17a" stopOpacity="0" />
        </radialGradient>
        <linearGradient id="jexSunBeam" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#9be2ff" stopOpacity="0.22" />
          <stop offset="100%" stopColor="#9be2ff" stopOpacity="0" />
        </linearGradient>
      </defs>

      {/* 深圳会展中心 · 水晶宫幕墙天光 */}
      <rect width="960" height="540" fill="url(#jexSky)" />

      {/* 屋顶标志性大跨度菱形钢架网壳 */}
      <g stroke="#68a6df" strokeOpacity="0.28" strokeWidth="2.5" fill="none">
        <path d="M0 150 Q480 28 960 150" strokeWidth="4" strokeOpacity="0.45" />
        <path d="M0 118 Q480 -6 960 118" strokeWidth="3" strokeOpacity="0.35" />
        <path d="M0 182 Q480 62 960 182" strokeOpacity="0.25" />
        {[80, 180, 280, 380, 480, 580, 680, 780, 880].map((x) => (
          <g key={x}>
            <line x1={x} y1={0} x2={x - 95} y2={175} />
            <line x1={x} y1={0} x2={x + 95} y2={175} />
          </g>
        ))}
      </g>

      {/* 透进大厅的晨光光柱 */}
      <polygon points="160,120 310,120 245,420 75,420" fill="url(#jexSunBeam)" />
      <polygon points="650,120 800,120 885,420 715,420" fill="url(#jexSunBeam)" />

      {/* 地面与透视引导线 */}
      <rect x="0" y="348" width="960" height="192" fill="url(#jexFloor)" />
      <g stroke="#6ea8e0" strokeOpacity="0.16" strokeWidth="2">
        <line x1="480" y1="348" x2="480" y2="540" />
        <line x1="360" y1="348" x2="180" y2="540" />
        <line x1="600" y1="348" x2="780" y2="540" />
        <line x1="250" y1="348" x2="0" y2="485" />
        <line x1="710" y1="348" x2="960" y2="485" />
      </g>

      {/* 逐排亮起的展馆顶灯 */}
      {[
        { x: 205, y: 128, d: '0.1s' },
        { x: 345, y: 100, d: '0.35s' },
        { x: 480, y: 88,  d: '0.6s' },
        { x: 615, y: 100, d: '0.35s' },
        { x: 755, y: 128, d: '0.1s' },
      ].map((l, i) => (
        <g key={i} className={reduced ? '' : 'jex-lamp-on'} style={reduced ? undefined : { animationDelay: l.d }}>
          <circle cx={l.x} cy={l.y + 8} r="58" fill="url(#jexLampGlow)" />
          <rect x={l.x - 20} y={l.y - 4} width="40" height="9" rx="4" fill="#d9e8f8" />
          <rect x={l.x - 15} y={l.y + 3} width="30" height="5" rx="2" fill="#fff5cc" />
        </g>
      ))}

      {/* 悬挂展会主题吊旗 */}
      <g>
        <rect x="128" y="138" width="66" height="122" rx="4" fill="#e86f34" opacity="0.92" />
        <rect x="135" y="148" width="52" height="6" rx="2" fill="#fff3d6" opacity="0.9" />
        <text x="161" y="190" textAnchor="middle" fill="#fff" fontSize="14" fontWeight="700">智造</text>
        <text x="161" y="212" textAnchor="middle" fill="#ffe8c2" fontSize="12">EXPO</text>
        <rect x="142" y="230" width="38" height="3" fill="#fff" opacity="0.5" />

        <rect x="766" y="138" width="66" height="122" rx="4" fill="#2c84d6" opacity="0.92" />
        <rect x="773" y="148" width="52" height="6" rx="2" fill="#d4f1ff" opacity="0.9" />
        <text x="799" y="190" textAnchor="middle" fill="#fff" fontSize="14" fontWeight="700">1号馆</text>
        <text x="799" y="212" textAnchor="middle" fill="#c7ecff" fontSize="11">HALL 1</text>
        <rect x="780" y="230" width="38" height="3" fill="#fff" opacity="0.5" />
      </g>

      {/* 中央主入口拱门 + 正在滑开的玻璃门 */}
      <g>
        <rect x="278" y="182" width="404" height="168" rx="10" fill="#132036" stroke="#4a7ab0" strokeWidth="3" />
        <rect x="278" y="182" width="404" height="44" rx="8" fill="url(#jexArch)" />
        <text x="480" y="210" textAnchor="middle" fill="#0d1726" fontSize="20" fontWeight="800" letterSpacing="2">
          深圳会展中心 · 1 号馆主入口
        </text>

        {/* 门内明亮大厅与准备进场的剪影人群 */}
        <rect x="314" y="232" width="332" height="116" fill="#214068" />
        <g fill="#0e1b30" opacity="0.72">
          {[352, 392, 434, 480, 526, 566, 608].map((x, idx) => (
            <g key={x} transform={`translate(${x}, ${304 + (idx % 2) * 5})`}>
              <circle cx="0" cy="-24" r="9" />
              <path d="M-12 4 Q-12 -14 0 -14 Q12 -14 12 4 L10 38 L-10 38 Z" />
            </g>
          ))}
        </g>

        {/* 左右自动感应玻璃门（滑开动画） */}
        <g className={reduced ? '' : 'jex-door-l'}>
          <rect x="314" y="232" width="166" height="116" fill="#7ec8f8" fillOpacity="0.28" stroke="#9cd9ff" strokeWidth="2" />
          <line x1="346" y1="232" x2="314" y2="310" stroke="#fff" strokeOpacity="0.24" strokeWidth="8" />
        </g>
        <g className={reduced ? '' : 'jex-door-r'}>
          <rect x="480" y="232" width="166" height="116" fill="#7ec8f8" fillOpacity="0.28" stroke="#9cd9ff" strokeWidth="2" />
          <line x1="518" y1="232" x2="486" y2="310" stroke="#fff" strokeOpacity="0.24" strokeWidth="8" />
        </g>
      </g>

      {/* 前景三组检票闸机（指示灯转绿） */}
      {[340, 480, 620].map((x, idx) => (
        <g key={x} transform={`translate(${x}, 362)`}>
          <rect x="-24" y="0" width="48" height="44" rx="6" fill="#243652" stroke="#537aa8" strokeWidth="2" />
          <rect x="-15" y="7" width="30" height="8" rx="3" fill="#46e38f" className={reduced ? '' : 'jex-led-pulse'} style={{ animationDelay: `${idx * 0.15}s` }} />
          <circle cx="0" cy="28" r="7" fill="#102033" stroke="#62a8e8" strokeWidth="1.5" />
        </g>
      ))}

      {/* 前景跃起的 STAFF 兼职工作证 */}
      <g className={reduced ? 'jex-badge-static' : 'jex-badge-drop'} transform="translate(756, 315)">
        <path d="M-24 -120 L0 -12 L24 -120" fill="none" stroke="#f5b83d" strokeWidth="7" strokeLinecap="round" />
        <rect x="-10" y="-18" width="20" height="14" rx="3" fill="#cbd5e1" />
        <rect x="-56" y="-6" width="112" height="142" rx="12" fill="#f8fafc" stroke="#1e293b" strokeWidth="3" />
        <rect x="-56" y="-6" width="112" height="36" rx="10" fill="#e87b35" />
        <rect x="-56" y="18" width="112" height="12" fill="#e87b35" />
        <text x="0" y="17" textAnchor="middle" fill="#fff" fontSize="14" fontWeight="800" letterSpacing="2">STAFF</text>
        <circle cx="0" cy="58" r="18" fill="#dbeafe" stroke="#3b82f6" strokeWidth="2" />
        <circle cx="0" cy="53" r="6.5" fill="#1e3a5f" />
        <path d="M-11 71 Q0 62 11 71" fill="#1e3a5f" />
        <text x="0" y="96" textAnchor="middle" fill="#0f172a" fontSize="13" fontWeight="700">展会兼职</text>
        <text x="0" y="114" textAnchor="middle" fill="#475569" fontSize="10">1 号馆 · 现场服务</text>
      </g>
    </svg>
  )
}

export function HallBackdrop({ stage }) {
  const accent = stage === 0 ? '#3b9eff' : stage === 1 ? '#e879f9' : '#f5a638'
  const banner = stage === 0 ? '1 号馆 · 入口手环核验通道' : stage === 1 ? '1 号馆 · 展前物料补给区' : '1 号馆 · 主通道资料派发台'
  return (
    <svg className="jex-bg-svg" viewBox="0 0 960 360" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
      <defs>
        <linearGradient id="jexHallBg" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#0f1e36" />
          <stop offset="65%" stopColor="#162a47" />
          <stop offset="100%" stopColor="#0e192b" />
        </linearGradient>
      </defs>
      <rect width="960" height="360" fill="url(#jexHallBg)" />
      {/* 标志性网架顶棚 */}
      <g stroke="#5ea0db" strokeOpacity="0.18" strokeWidth="2" fill="none">
        <path d="M0 95 Q480 18 960 95" strokeOpacity="0.3" strokeWidth="3" />
        {[60, 180, 300, 420, 540, 660, 780, 900].map((x) => (
          <g key={x}>
            <line x1={x} y1="0" x2={x - 75} y2="108" />
            <line x1={x} y1="0" x2={x + 75} y2="108" />
          </g>
        ))}
      </g>
      {/* 顶部吊灯与场馆标识牌 */}
      {[180, 380, 580, 780].map((x) => (
        <g key={x}>
          <line x1={x} y1="0" x2={x} y2="54" stroke="#6488b4" strokeWidth="2" />
          <rect x={x - 24} y="54" width="48" height="7" rx="3" fill="#fff1c4" opacity="0.82" />
        </g>
      ))}
      <rect x="305" y="24" width="350" height="32" rx="16" fill="#0d1729" stroke={accent} strokeOpacity="0.65" strokeWidth="1.5" />
      <text x="480" y="45" textAnchor="middle" fill="#e7f2ff" fontSize="13.5" fontWeight="700" letterSpacing="1.2">
        {banner}
      </text>
      {/* 展馆立柱与地面透视 */}
      {[95, 865].map((x) => (
        <rect key={x} x={x - 14} y="75" width="28" height="205" fill="#1d3250" stroke="#3c5e8a" strokeOpacity="0.35" />
      ))}
      <rect x="0" y="274" width="960" height="86" fill="#111e33" />
      <line x1="0" y1="274" x2="960" y2="274" stroke={accent} strokeOpacity="0.35" strokeWidth="2" />
      {/* 地面指引带 */}
      <g opacity="0.22">
        <rect x="130" y="294" width="700" height="4" rx="2" fill={accent} />
        <rect x="210" y="318" width="540" height="3" rx="1.5" fill="#9bc5f2" />
      </g>
    </svg>
  )
}

// 观众矢量小人：支持不同情绪、持物、是否戴上手环、是否拎着资料袋
export function VisitorAvatar({
  coat = '#4c7bd9',
  hair = '#232833',
  mood = 'idle', // idle | happy | confused | full
  bandColor = null,
  acc = 'phone',
  hasBag = false,
  scale = 1,
}) {
  return (
    <svg
      className="jex-avatar-svg"
      viewBox="0 0 110 148"
      style={{ transform: scale === 1 ? undefined : `scale(${scale})` }}
      aria-hidden="true"
    >
      {/* 地面投影 */}
      <ellipse cx="55" cy="140" rx="26" ry="6" fill="#050b14" opacity="0.45" />
      {/* 双腿 */}
      <rect x="41" y="100" width="11" height="36" rx="5" fill="#1f2c42" />
      <rect x="58" y="100" width="11" height="36" rx="5" fill="#1a2538" />
      <rect x="38" y="131" width="16" height="8" rx="4" fill="#d9e2ec" />
      <rect x="57" y="131" width="16" height="8" rx="4" fill="#cbd5e1" />

      {/* 身体外套 */}
      <path d="M31 64 Q31 50 55 50 Q79 50 79 64 L82 104 Q82 108 76 108 L34 108 Q28 108 28 104 Z" fill={coat} />
      {/* 内搭领口 */}
      <polygon points="47,50 63,50 55,67" fill="#eef4fc" />
      {/* 挂绳小证（展商/媒体常见） */}
      {(acc === 'badge' || acc === 'card') && (
        <g>
          <path d="M47 52 L55 76 L63 52" fill="none" stroke="#f5b83d" strokeWidth="2.5" />
          <rect x="48" y="74" width="14" height="17" rx="2" fill="#fff" stroke="#334155" strokeWidth="1.2" />
        </g>
      )}

      {/* 左臂（举起或自然垂下） */}
      <path
        d={mood === 'happy' ? 'M32 62 L14 40' : 'M32 62 L21 88'}
        stroke={coat}
        strokeWidth="11"
        strokeLinecap="round"
        fill="none"
      />
      <circle cx={mood === 'happy' ? 14 : 21} cy={mood === 'happy' ? 38 : 90} r="6" fill="#f5cca8" />

      {/* 右臂（展示门票/手腕贴手环/接资料袋） */}
      <path
        d={mood === 'full' ? 'M78 62 L92 86' : 'M78 62 L95 48'}
        stroke={coat}
        strokeWidth="11"
        strokeLinecap="round"
        fill="none"
      />
      <circle cx={mood === 'full' ? 92 : 96} cy={mood === 'full' ? 88 : 47} r="6" fill="#f5cca8" />

      {/* 手环效果 */}
      {bandColor && (
        <rect x="86" y="47" width="11" height="6" rx="2.5" fill={bandColor} stroke="#fff" strokeWidth="1.2" transform="rotate(-30 91 50)" />
      )}

      {/* 随身小道具 */}
      {acc === 'phone' && mood !== 'full' && (
        <rect x="92" y="29" width="13" height="20" rx="2.5" fill="#0f172a" stroke="#7dd3fc" strokeWidth="1.5" />
      )}
      {acc === 'camera' && mood !== 'full' && (
        <g transform="translate(86, 35)">
          <rect width="18" height="13" rx="2.5" fill="#1e293b" />
          <circle cx="10" cy="6.5" r="4" fill="#60a5fa" />
        </g>
      )}
      {acc === 'brief' && (
        <rect x="10" y="88" width="22" height="17" rx="3" fill="#3b2f2a" stroke="#c89d68" strokeWidth="1.2" />
      )}

      {/* 手提资料袋（已领过或刚递到手） */}
      {(hasBag || mood === 'full') && (
        <g transform="translate(80, 86)">
          <path d="M5 2 Q11 -6 17 2" fill="none" stroke="#f5a638" strokeWidth="2.2" />
          <rect x="0" y="2" width="22" height="25" rx="3" fill="#e87b35" stroke="#fff3d6" strokeWidth="1.4" />
          <text x="11" y="18" textAnchor="middle" fill="#fff" fontSize="8" fontWeight="800">SZ</text>
        </g>
      )}
      {mood === 'full' && (
        <g transform="translate(6, 86)">
          <path d="M5 2 Q11 -6 17 2" fill="none" stroke="#60a5fa" strokeWidth="2.2" />
          <rect x="0" y="2" width="22" height="25" rx="3" fill="#2b7cd3" stroke="#dbeafe" strokeWidth="1.4" />
          <text x="11" y="18" textAnchor="middle" fill="#fff" fontSize="7.5" fontWeight="800">袋</text>
        </g>
      )}

      {/* 头部与表情 */}
      <circle cx="55" cy="30" r="19" fill="#f7d3b4" />
      {/* 发型 */}
      <path d="M35 28 Q37 9 55 9 Q73 9 75 28 Q68 18 55 19 Q42 18 35 28 Z" fill={hair} />
      {/* 眼睛 */}
      {mood === 'happy' ? (
        <g stroke="#1e293b" strokeWidth="2.2" fill="none" strokeLinecap="round">
          <path d="M45 30 Q48 26 51 30" />
          <path d="M59 30 Q62 26 65 30" />
        </g>
      ) : (
        <g fill="#1e293b">
          <circle cx="48" cy="30" r="2.3" />
          <circle cx="62" cy="30" r="2.3" />
        </g>
      )}
      {/* 嘴巴 */}
      {mood === 'confused' ? (
        <path d="M50 40 Q55 36 60 40" stroke="#8c4a3c" strokeWidth="2.2" fill="none" strokeLinecap="round" />
      ) : mood === 'happy' ? (
        <path d="M47 37 Q55 45 63 37" stroke="#8c4a3c" strokeWidth="2.2" fill="none" strokeLinecap="round" />
      ) : (
        <path d="M49 38 Q55 42 61 38" stroke="#8c4a3c" strokeWidth="2" fill="none" strokeLinecap="round" />
      )}
    </svg>
  )
}

// 阶段 2 展品矢量图标
export function CrateIcon({ kind }) {
  switch (kind) {
    case 'drone':
      return (
        <svg viewBox="0 0 64 48" className="jex-crate-icon" aria-hidden="true">
          <line x1="12" y1="14" x2="52" y2="34" stroke="#7dd3fc" strokeWidth="3.5" strokeLinecap="round" />
          <line x1="52" y1="14" x2="12" y2="34" stroke="#7dd3fc" strokeWidth="3.5" strokeLinecap="round" />
          <ellipse cx="12" cy="14" rx="9" ry="3.2" fill="#e0f2fe" />
          <ellipse cx="52" cy="14" rx="9" ry="3.2" fill="#e0f2fe" />
          <ellipse cx="12" cy="34" rx="9" ry="3.2" fill="#bae6fd" />
          <ellipse cx="52" cy="34" rx="9" ry="3.2" fill="#bae6fd" />
          <rect x="23" y="18" width="18" height="12" rx="4" fill="#0ea5e9" stroke="#e0f2fe" strokeWidth="1.5" />
          <circle cx="32" cy="24" r="3" fill="#fef08a" />
        </svg>
      )
    case 'blade':
      return (
        <svg viewBox="0 0 64 48" className="jex-crate-icon" aria-hidden="true">
          <rect x="10" y="10" width="44" height="28" rx="6" fill="#0c2d48" stroke="#38bdf8" strokeWidth="2" />
          <path d="M18 24 Q32 14 46 24 Q32 34 18 24 Z" fill="#7dd3fc" />
          <circle cx="32" cy="24" r="4" fill="#0f172a" stroke="#e0f2fe" strokeWidth="1.5" />
        </svg>
      )
    case 'box':
      return (
        <svg viewBox="0 0 64 48" className="jex-crate-icon" aria-hidden="true">
          <rect x="14" y="12" width="36" height="28" rx="5" fill="#d946ef" stroke="#fae8ff" strokeWidth="2" />
          <rect x="12" y="10" width="40" height="9" rx="3" fill="#f0abfc" />
          <line x1="32" y1="10" x2="32" y2="40" stroke="#fef08a" strokeWidth="3.5" />
          <circle cx="27" cy="10" r="4" fill="#fef08a" />
          <circle cx="37" cy="10" r="4" fill="#fef08a" />
        </svg>
      )
    case 'stand':
      return (
        <svg viewBox="0 0 64 48" className="jex-crate-icon" aria-hidden="true">
          <rect x="20" y="6" width="24" height="31" rx="4" fill="#f472b6" stroke="#fdf2f8" strokeWidth="2" />
          <circle cx="32" cy="18" r="6" fill="#fef08a" />
          <rect x="25" y="27" width="14" height="4" rx="2" fill="#fff" />
          <path d="M15 41 L49 41" stroke="#e879f9" strokeWidth="4" strokeLinecap="round" />
        </svg>
      )
    case 'machine':
      return (
        <svg viewBox="0 0 64 48" className="jex-crate-icon" aria-hidden="true">
          <rect x="14" y="8" width="36" height="32" rx="5" fill="#b45309" stroke="#fde68a" strokeWidth="2" />
          <rect x="20" y="14" width="24" height="10" rx="2" fill="#451a03" />
          <circle cx="26" cy="19" r="2.2" fill="#fbbf24" />
          <circle cx="38" cy="19" r="2.2" fill="#4ade80" />
          <rect x="25" y="29" width="14" height="9" rx="2" fill="#fffbeb" />
        </svg>
      )
    case 'beans':
    default:
      return (
        <svg viewBox="0 0 64 48" className="jex-crate-icon" aria-hidden="true">
          <rect x="16" y="9" width="32" height="31" rx="6" fill="#92400e" stroke="#fcd34d" strokeWidth="2" />
          <ellipse cx="27" cy="25" rx="5" ry="7.5" fill="#451a03" transform="rotate(-18 27 25)" />
          <ellipse cx="38" cy="26" rx="5" ry="7.5" fill="#451a03" transform="rotate(16 38 26)" />
          <path d="M26 19 Q28 25 26 31" stroke="#d97706" strokeWidth="1.4" fill="none" />
          <path d="M37 20 Q39 26 37 32" stroke="#d97706" strokeWidth="1.4" fill="none" />
        </svg>
      )
  }
}

// 夕阳闭馆收工卡背景图
export function OutroSvg() {
  return (
    <svg className="jex-outro-svg" viewBox="0 0 640 210" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
      <defs>
        <linearGradient id="jexDusk" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#1b2646" />
          <stop offset="52%" stopColor="#7a4457" />
          <stop offset="100%" stopColor="#e89452" />
        </linearGradient>
      </defs>
      <rect width="640" height="210" fill="url(#jexDusk)" />
      {/* 夕阳 */}
      <circle cx="492" cy="116" r="46" fill="#ffd99a" opacity="0.82" />
      {/* 会展中心标志性斜拱钢架剪影 */}
      <g stroke="#1b2136" strokeOpacity="0.48" strokeWidth="2.4" fill="none">
        <path d="M0 130 Q320 42 640 130" strokeWidth="4" />
        {[40, 120, 200, 280, 360, 440, 520, 600].map((x) => (
          <g key={x}>
            <line x1={x} y1="30" x2={x - 56} y2="148" />
            <line x1={x} y1="30" x2={x + 56} y2="148" />
          </g>
        ))}
      </g>
      {/* 地面剪影与整理好的展位和资料袋 */}
      <rect x="0" y="148" width="640" height="62" fill="#131c2e" />
      <rect x="54" y="114" width="110" height="36" rx="4" fill="#1e2d47" stroke="#f5b85c" strokeOpacity="0.4" />
      <rect x="466" y="118" width="124" height="32" rx="4" fill="#1e2d47" stroke="#7dd3fc" strokeOpacity="0.4" />
      {/* 整齐收好的资料袋叠 */}
      {[248, 274, 300].map((x, i) => (
        <g key={x} transform={`translate(${x}, ${126 - i * 2})`}>
          <rect width="20" height="22" rx="2.5" fill="#e87b35" stroke="#fde68a" strokeWidth="1.2" />
          <path d="M5 0 Q10 -6 15 0" fill="none" stroke="#fde68a" strokeWidth="1.5" />
        </g>
      ))}
    </svg>
  )
}
