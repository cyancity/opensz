// 商铺产品拍摄 · 开场过场（Intro）与收工卡（Outro）
// 按 scene.index（0 签拍摄单 / 1 布光与样片 / 2 选片与结算）呈现专属原创 SVG + CSS 动画。

const INTRO_META = [
  {
    stepTag: '环节 1 / 3 · 购物公园品牌店',
    title: '签订拍摄单',
    sub: '推开品牌店玻璃门，先和店长核对商品拍摄范围与顾客肖像保护条款。',
  },
  {
    stepTag: '环节 2 / 3 · 品牌店棚拍区',
    title: '布光与样片',
    sub: '支好柔光灯架与无影台，调出侧光层次，为织物拍出 3 组验收样片。',
  },
  {
    stepTag: '环节 3 / 3 · 平安金融中心对接区',
    title: '选片与结算',
    sub: '读卡进入灯箱选片，剔除废片挑齐 12 张，当场核算本单净收入。',
  },
]

function IntroDoorSvg() {
  return (
    <svg className="sph-intro-svg" viewBox="0 0 800 450" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
      <defs>
        <linearGradient id="sphShopWall" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#1b2232" />
          <stop offset="58%" stopColor="#2a2835" />
          <stop offset="100%" stopColor="#171620" />
        </linearGradient>
        <radialGradient id="sphSpot" cx="50%" cy="20%" r="65%">
          <stop offset="0%" stopColor="#ffe5ae" stopOpacity="0.6" />
          <stop offset="55%" stopColor="#f0b668" stopOpacity="0.16" />
          <stop offset="100%" stopColor="#f0b668" stopOpacity="0" />
        </radialGradient>
      </defs>
      {/* 店内暖色背景 */}
      <rect width="800" height="450" fill="url(#sphShopWall)" />
      {/* 顶棚轨道射灯 */}
      <rect x="130" y="34" width="540" height="6" rx="3" fill="#0f131d" />
      {[210, 400, 590].map(x => (
        <g key={x}>
          <rect x={x - 10} y="40" width="20" height="14" rx="3" fill="#232b3c" />
          <polygon points={`${x - 8},54 ${x + 8},54 ${x + 95},340 ${x - 95},340`} fill="url(#sphSpot)" />
        </g>
      ))}
      {/* 店内服装展架 */}
      <g opacity="0.88">
        <line x1="150" y1="152" x2="310" y2="152" stroke="#c8a878" strokeWidth="4" />
        <line x1="162" y1="152" x2="162" y2="315" stroke="#8a7250" strokeWidth="4" />
        <line x1="298" y1="152" x2="298" y2="315" stroke="#8a7250" strokeWidth="4" />
        {[185, 222, 258].map((x, i) => (
          <path
            key={x}
            d={`M${x - 12} 166 L${x} 154 L${x + 12} 166 L${x + 16} 248 L${x - 16} 248 Z`}
            fill={['#7a5f8b', '#556f8f', '#a6896b'][i]}
          />
        ))}
        {/* 展台 */}
        <rect x="490" y="220" width="160" height="96" rx="6" fill="#2f3545" stroke="#535d73" strokeWidth="2" />
        <rect x="520" y="182" width="44" height="38" rx="6" fill="#b87a4b" />
        <path d="M532 182 C532 164 552 164 552 182" fill="none" stroke="#d9a574" strokeWidth="3.5" />
        <rect x="582" y="196" width="46" height="24" rx="4" fill="#c97482" />
      </g>
      {/* 前台与拍摄委托单（微微聚焦浮出） */}
      <rect x="90" y="314" width="620" height="136" fill="#231f28" />
      <rect x="90" y="310" width="620" height="10" fill="#b89668" />
      <g className="sph-paper-pop" transform="translate(335, 218)">
        <rect x="0" y="0" width="130" height="156" rx="8" fill="#f7f2e6" stroke="#d4c5aa" strokeWidth="2" />
        <rect x="18" y="20" width="66" height="9" rx="3" fill="#2d384c" />
        <rect x="18" y="40" width="94" height="5" rx="2" fill="#8b95a5" />
        <rect x="18" y="54" width="84" height="5" rx="2" fill="#8b95a5" />
        <rect x="18" y="74" width="12" height="12" rx="2" fill="#3da374" />
        <rect x="38" y="77" width="70" height="6" rx="2" fill="#516075" />
        <rect x="18" y="96" width="12" height="12" rx="2" fill="#3da374" />
        <rect x="38" y="99" width="64" height="6" rx="2" fill="#516075" />
        <circle cx="96" cy="130" r="14" fill="none" stroke="#cf534a" strokeWidth="2.5" strokeDasharray="3 2" opacity="0.7" />
      </g>
      {/* 玻璃双开门（开场滑开） */}
      <g className="sph-door-l">
        <rect x="0" y="0" width="400" height="450" fill="rgba(16, 26, 44, 0.72)" />
        <rect x="378" y="175" width="8" height="100" rx="4" fill="#d9c095" />
        <line x1="398" y1="0" x2="398" y2="450" stroke="#7f93b0" strokeWidth="3" />
        <polygon points="40,0 130,0 50,450 -40,450" fill="#ffffff" opacity="0.06" />
      </g>
      <g className="sph-door-r">
        <rect x="400" y="0" width="400" height="450" fill="rgba(16, 26, 44, 0.72)" />
        <rect x="414" y="175" width="8" height="100" rx="4" fill="#d9c095" />
        <line x1="402" y1="0" x2="402" y2="450" stroke="#7f93b0" strokeWidth="3" />
        <polygon points="560,0 640,0 560,450 480,450" fill="#ffffff" opacity="0.06" />
      </g>
    </svg>
  )
}

function IntroStudioSvg() {
  return (
    <svg className="sph-intro-svg" viewBox="0 0 800 450" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
      <defs>
        <linearGradient id="sphCyma" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#141b27" />
          <stop offset="68%" stopColor="#222d3f" />
          <stop offset="100%" stopColor="#111722" />
        </linearGradient>
        <linearGradient id="sphBeam" x1="0" y1="0" x2="1" y2="0.7">
          <stop offset="0%" stopColor="#ffe7a8" stopOpacity="0.65" />
          <stop offset="55%" stopColor="#ffd478" stopOpacity="0.18" />
          <stop offset="100%" stopColor="#ffd478" stopOpacity="0" />
        </linearGradient>
        <pattern id="sphIntroTwill" width="10" height="10" patternUnits="userSpaceOnUse" patternTransform="rotate(38)">
          <line x1="0" y1="0" x2="0" y2="10" stroke="#d5bde6" strokeWidth="3" opacity="0.28" />
          <line x1="5" y1="0" x2="5" y2="10" stroke="#24152e" strokeWidth="3" opacity="0.32" />
        </pattern>
      </defs>
      <rect width="800" height="450" fill="url(#sphCyma)" />
      {/* 无影背景纸弧线 */}
      <path d="M180 55 L620 55 L620 320 Q620 355 585 355 L215 355 Q180 355 180 320 Z" fill="#2d3748" stroke="#47556b" strokeWidth="2" />
      {/* 左侧柔光灯箱 + 侧光光束 */}
      <g>
        <line x1="125" y1="150" x2="125" y2="410" stroke="#0d111a" strokeWidth="8" />
        <line x1="125" y1="365" x2="82" y2="425" stroke="#0d111a" strokeWidth="6" />
        <line x1="125" y1="365" x2="168" y2="425" stroke="#0d111a" strokeWidth="6" />
        <g transform="translate(132,148) rotate(24)">
          <polygon points="-24,-46 18,-34 18,34 -24,46" fill="#18202c" stroke="#3b485e" strokeWidth="2" />
          <rect x="14" y="-32" width="9" height="64" rx="2" fill="#fff4cf" />
        </g>
        <polygon className="sph-beam-in" points="164,126 142,190 565,375 610,205" fill="url(#sphBeam)" />
      </g>
      {/* 样品台 + 斜纹织物 */}
      <ellipse cx="428" cy="318" rx="115" ry="18" fill="#090d14" opacity="0.52" />
      <rect x="305" y="176" width="190" height="142" rx="14" fill="#6f5382" stroke="#997aad" strokeWidth="2" />
      <rect x="305" y="176" width="190" height="142" rx="14" fill="url(#sphIntroTwill)" />
      {/* 高光侧边 */}
      <rect x="307" y="178" width="24" height="138" rx="10" fill="#ffe6b0" opacity="0.22" />
      {/* 相机取景框（收紧合焦动画） */}
      <g className="sph-af-lock" stroke="#8ff0be" strokeWidth="3" fill="none">
        <path d="M250 140 L250 112 L278 112" />
        <path d="M550 140 L550 112 L522 112" />
        <path d="M250 315 L250 343 L278 343" />
        <path d="M550 315 L550 343 L522 343" />
        <rect x="366" y="218" width="68" height="48" rx="4" strokeWidth="2" strokeDasharray="6 4" />
        <circle cx="400" cy="242" r="3" fill="#8ff0be" />
      </g>
      <text x="260" y="102" fill="#8ff0be" fontSize="13" fontWeight="700" letterSpacing="2">AF-S · 侧光棚拍</text>
    </svg>
  )
}

function IntroDeskSvg() {
  return (
    <svg className="sph-intro-svg" viewBox="0 0 800 450" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
      <defs>
        <linearGradient id="sphCbdSky" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#12203a" />
          <stop offset="65%" stopColor="#26406b" />
          <stop offset="100%" stopColor="#58698a" />
        </linearGradient>
      </defs>
      {/* 窗外福田天际线 */}
      <rect width="800" height="450" fill="url(#sphCbdSky)" />
      <g fill="#0f1b33" opacity="0.72">
        <rect x="45" y="105" width="74" height="220" />
        <rect x="140" y="68" width="88" height="257" />
        <polygon points="395,28 426,64 426,325 364,325 364,64" />
        <rect x="525" y="92" width="96" height="233" />
        <rect x="650" y="130" width="92" height="195" />
      </g>
      {/* 玻璃幕墙竖框 */}
      {[180, 400, 620].map(x => (
        <rect key={x} x={x} y="0" width="6" height="320" fill="#0b1221" opacity="0.55" />
      ))}
      {/* 会议对接桌面 */}
      <rect x="0" y="295" width="800" height="155" fill="#18202e" />
      <rect x="0" y="295" width="800" height="6" fill="#3a4c68" />
      {/* 笔记本灯箱屏幕：12 张选片网格 */}
      <g transform="translate(150, 128)">
        <rect x="0" y="0" width="320" height="186" rx="12" fill="#111824" stroke="#627896" strokeWidth="3" />
        <rect x="14" y="14" width="292" height="156" rx="6" fill="#1b2638" />
        {Array.from({ length: 12 }, (_, i) => {
          const col = i % 4
          const row = Math.floor(i / 4)
          const colors = ['#8e6f9e', '#5a7394', '#b87a4b', '#c96f7b', '#6a84a8', '#7c5338']
          return (
            <g key={i} className="sph-grid-pop" style={{ animationDelay: `${0.12 + i * 0.07}s` }}>
              <rect
                x={26 + col * 69}
                y={24 + row * 47}
                width="58"
                height="38"
                rx="4"
                fill={colors[i % colors.length]}
                stroke="#84f0be"
                strokeWidth="1.6"
              />
              <circle cx={74 + col * 69} cy={34 + row * 47} r="4" fill="#84f0be" />
            </g>
          )
        })}
        <path d="M-24 186 L344 186 L358 202 L-38 202 Z" fill="#46566e" />
      </g>
      {/* SD 卡滑入动画 */}
      <g className="sph-sd-in" transform="translate(82, 260)">
        <polygon points="0,8 8,0 44,0 44,32 0,32" fill="#2c3e58" stroke="#85b7e8" strokeWidth="2" />
        <rect x="8" y="11" width="26" height="12" rx="2" fill="#ffd166" />
      </g>
      {/* 桌面计算器 */}
      <g transform="translate(540, 212)">
        <rect x="0" y="0" width="128" height="152" rx="12" fill="#253145" stroke="#536682" strokeWidth="2" />
        <rect x="14" y="16" width="100" height="32" rx="5" fill="#244038" />
        <text x="104" y="39" textAnchor="end" fill="#8bf5c8" fontSize="18" fontWeight="700">¥840</text>
        {Array.from({ length: 12 }, (_, i) => (
          <rect
            key={i}
            x={16 + (i % 4) * 25}
            y={60 + Math.floor(i / 4) * 26}
            width="19"
            height="19"
            rx="4"
            fill={i === 11 ? '#f2b84b' : '#3a4a63'}
          />
        ))}
      </g>
    </svg>
  )
}

export function Intro({ scene, reduced }) {
  const idx = Math.max(0, Math.min(2, scene?.index ?? 0))
  const info = INTRO_META[idx]
  return (
    <div className="sph-intro" data-reduced={reduced || undefined}>
      {idx === 0 && <IntroDoorSvg />}
      {idx === 1 && <IntroStudioSvg />}
      {idx === 2 && <IntroDeskSvg />}
      <div className="sph-intro-shade" />
      <div className="sph-intro-copy">
        <span className="sph-intro-tag">{info.stepTag}</span>
        <h2>{scene?.step?.title || info.title}</h2>
        <p>{info.sub}</p>
      </div>
    </div>
  )
}

export function Outro({ scene, result, reduced }) {
  const idx = Math.max(0, Math.min(2, scene?.index ?? 0))
  return (
    <div className="sph-outro" data-reduced={reduced || undefined}>
      <div className="sph-outro-visual">
        {idx === 0 && (
          <svg viewBox="0 0 220 150" aria-hidden="true">
            <rect x="44" y="12" width="132" height="126" rx="10" fill="#f7f1e3" stroke="#d5c6a8" strokeWidth="2.5" />
            <rect x="64" y="30" width="70" height="8" rx="3" fill="#263348" />
            <rect x="64" y="48" width="92" height="5" rx="2" fill="#8e99aa" />
            <rect x="64" y="62" width="84" height="5" rx="2" fill="#8e99aa" />
            <rect x="64" y="76" width="76" height="5" rx="2" fill="#8e99aa" />
            <path d="M68 112 Q84 96 98 109 T124 104" fill="none" stroke="#1e3c68" strokeWidth="3" strokeLinecap="round" />
            <g className="sph-outro-stamp" transform="translate(142, 102)">
              <circle r="22" fill="rgba(218, 66, 56, 0.14)" stroke="#da4238" strokeWidth="3" />
              <text x="0" y="4" textAnchor="middle" fill="#da4238" fontSize="10" fontWeight="800">授权生效</text>
            </g>
          </svg>
        )}
        {idx === 1 && (
          <svg viewBox="0 0 220 150" aria-hidden="true">
            {[
              { rot: -14, x: 32, y: 24, bg: '#7b5f8b' },
              { rot: 0, x: 72, y: 14, bg: '#3d5777' },
              { rot: 14, x: 112, y: 24, bg: '#9c8468' },
            ].map((card, i) => (
              <g key={i} transform={`translate(${card.x + 38}, ${card.y + 52}) rotate(${card.rot}) translate(-38, -52)`}>
                <rect width="76" height="96" rx="6" fill="#f6f4ee" stroke="#cbd4e0" strokeWidth="1.5" />
                <rect x="7" y="8" width="62" height="66" rx="3" fill={card.bg} />
                <line x1="12" y1="20" x2="62" y2="66" stroke="#ffffff" strokeOpacity="0.25" strokeWidth="6" />
                <circle cx="58" cy="19" r="5" fill="#7ff0b8" />
              </g>
            ))}
          </svg>
        )}
        {idx === 2 && (
          <svg viewBox="0 0 220 150" aria-hidden="true">
            <rect x="26" y="34" width="110" height="84" rx="10" fill="#2b4568" stroke="#6aa6de" strokeWidth="2.5" />
            <path d="M26 44 Q26 26 44 26 L78 26 L90 38 L136 38" fill="#3a5e8c" />
            <text x="81" y="76" textAnchor="middle" fill="#eef6ff" fontSize="14" fontWeight="800">12 张成片</text>
            <text x="81" y="96" textAnchor="middle" fill="#8df2c2" fontSize="11">已打包签收</text>
            <g transform="translate(118, 46) rotate(7)">
              <rect width="78" height="82" rx="8" fill="#f8f2e4" stroke="#d5c3a1" strokeWidth="2" />
              <text x="39" y="28" textAnchor="middle" fill="#5e6a7c" fontSize="10">净收入</text>
              <text x="39" y="54" textAnchor="middle" fill="#1d8556" fontSize="18" fontWeight="800">¥840</text>
              <line x1="14" y1="64" x2="64" y2="64" stroke="#d2c3a4" strokeWidth="1.5" />
            </g>
          </svg>
        )}
      </div>
      <h2>{result?.title || '环节完成'}</h2>
      {result?.note && <p>{result.note}</p>}
    </div>
  )
}
