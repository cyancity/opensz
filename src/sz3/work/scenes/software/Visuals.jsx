// 商户小程序验收：原创 SVG 过场动画、工作场景背景插画、收工印章卡。
// 不使用任何外部图片与字体；reduced 为真时停止大幅位移动画。
import { stepMeta } from './logic.js'

// ---- 开场过场：按 3 个环节切换真实地点与情境 ----
export function IntroScene({ scene, reduced }) {
  const index = scene?.index ?? 0
  const meta = stepMeta(index)
  return (
    <div className={`sw-intro sw-intro-${meta.venue}${reduced ? ' sw-reduced' : ''}`}>
      <svg className="sw-intro-svg" viewBox="0 0 960 540" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
        <defs>
          <linearGradient id="swParkSky" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#1b3b5c" />
            <stop offset="55%" stopColor="#2c5d7a" />
            <stop offset="100%" stopColor="#f0b67f" />
          </linearGradient>
          <linearGradient id="swTowerSky" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#0a1228" />
            <stop offset="52%" stopColor="#1a2c54" />
            <stop offset="100%" stopColor="#3c4c7a" />
          </linearGradient>
          <linearGradient id="swScanBeam" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#38f2c2" stopOpacity="0" />
            <stop offset="50%" stopColor="#38f2c2" stopOpacity="0.85" />
            <stop offset="100%" stopColor="#38f2c2" stopOpacity="0" />
          </linearGradient>
          <linearGradient id="swDoorL" x1="0" y1="0" x2="1" y2="0">
            <stop offset="0%" stopColor="#1f2c42" />
            <stop offset="85%" stopColor="#324663" />
            <stop offset="100%" stopColor="#5c7699" />
          </linearGradient>
          <linearGradient id="swDoorR" x1="0" y1="0" x2="1" y2="0">
            <stop offset="0%" stopColor="#5c7699" />
            <stop offset="15%" stopColor="#324663" />
            <stop offset="100%" stopColor="#1f2c42" />
          </linearGradient>
        </defs>

        {index === 0 && <IntroParkSetup />}
        {index === 1 && <IntroParkScan />}
        {index === 2 && <IntroTowerLift />}
      </svg>

      <div className="sw-intro-caption">
        <span className="sw-intro-pill">{meta.tag} · 商户小程序验收</span>
        <h2>{meta.introTitle}</h2>
        <div className="sw-intro-lines">
          {meta.introLines.map(line => <p key={line}>{line}</p>)}
        </div>
      </div>
    </div>
  )
}

function IntroParkSetup() {
  return (
    <g>
      <rect width="960" height="540" fill="url(#swParkSky)" />
      {/* 购物公园中庭玻璃顶与棕榈树剪影 */}
      <g opacity="0.26" stroke="#b9e8ff" strokeWidth="2" fill="none">
        <path d="M-40 160 Q 240 40 480 120 T 1000 100" />
        <path d="M-40 220 Q 260 110 520 175 T 1000 155" />
        {[120, 260, 400, 540, 680, 820].map(x => (
          <line key={x} x1={x} y1="0" x2={x - 50} y2="260" />
        ))}
      </g>
      <g fill="#12313b" opacity="0.55">
        <rect x="86" y="210" width="12" height="190" />
        <path d="M92 215 Q 40 175 18 210 Q 56 205 92 225 Z" />
        <path d="M92 215 Q 145 170 172 204 Q 130 202 92 225 Z" />
        <path d="M92 215 Q 72 152 108 145 Q 100 185 92 225 Z" />
        <rect x="844" y="220" width="12" height="180" />
        <path d="M850 225 Q 795 182 770 218 Q 815 212 850 232 Z" />
        <path d="M850 225 Q 905 180 936 212 Q 890 212 850 232 Z" />
      </g>

      {/* 商户木质测试台 */}
      <path d="M0 370 L960 370 L960 540 L0 540 Z" fill="#2a211d" />
      <rect x="0" y="362" width="960" height="14" fill="#5e4638" />
      <rect x="0" y="376" width="960" height="4" fill="#181210" opacity="0.6" />

      {/* 商户运营剪影与工牌 */}
      <g opacity="0.88" className="sw-anim-fade">
        <circle cx="235" cy="242" r="32" fill="#172336" />
        <path d="M170 362 C175 292 205 280 235 280 C268 280 296 296 300 362 Z" fill="#1d334f" />
        <rect x="224" y="302" width="22" height="30" rx="3" fill="#e8f3ff" />
        <rect x="228" y="308" width="14" height="5" rx="1" fill="#22c58b" />
      </g>

      {/* 滑入的需求验收单 */}
      <g transform="translate(530, 150)">
        <g className="sw-anim-slip">
          <rect x="0" y="0" width="218" height="236" rx="12" fill="#f5f8fc" stroke="#9db5cf" strokeWidth="2" />
          <rect x="66" y="-12" width="86" height="24" rx="6" fill="#2e445e" />
          <text x="109" y="42" textAnchor="middle" fontSize="14" fontWeight="700" fill="#183049">商户小程序验收单</text>
          <line x1="22" y1="56" x2="196" y2="56" stroke="#c8d8e8" strokeWidth="1.5" />
          <rect x="22" y="72" width="120" height="10" rx="4" fill="#2563eb" opacity="0.22" />
          <text x="26" y="81" fontSize="11" fontWeight="700" fill="#1e40af">需求：新人券限领 1 次</text>
          <rect x="22" y="98" width="172" height="9" rx="4" fill="#cbd5e1" />
          <rect x="22" y="118" width="150" height="9" rx="4" fill="#cbd5e1" />
          <rect x="22" y="144" width="174" height="44" rx="8" fill="#ecfdf5" stroke="#10b981" strokeDasharray="4 3" />
          <text x="109" y="170" textAnchor="middle" fontSize="12" fontWeight="700" fill="#047857">准备 2 组独立模拟单</text>
        </g>
      </g>

      {/* 亮起的测试手机 */}
      <g transform="translate(358, 128)">
        <g className="sw-anim-phone">
          <rect x="0" y="0" width="148" height="264" rx="22" fill="#0e1726" stroke="#6d89ad" strokeWidth="3" />
          <rect x="10" y="14" width="128" height="236" rx="14" fill="#eff6ff" />
          <rect x="50" y="20" width="48" height="6" rx="3" fill="#0e1726" opacity="0.3" />
          <g className="sw-anim-screen">
            <rect x="10" y="14" width="128" height="58" rx="14" fill="#07c160" />
            <text x="74" y="46" textAnchor="middle" fontSize="13" fontWeight="700" fill="#fff">星光荟小程序</text>
            <text x="74" y="62" textAnchor="middle" fontSize="10" fill="#dcfce7">SANDBOX · 测试版</text>
            <rect x="22" y="88" width="104" height="50" rx="8" fill="#fff" stroke="#bfdbfe" />
            <text x="74" y="110" textAnchor="middle" fontSize="11" fontWeight="700" fill="#1e3a8a">新人满100减20</text>
            <text x="74" y="127" textAnchor="middle" fontSize="9.5" fill="#64748b">待写入模拟订单</text>
            <rect x="26" y="156" width="96" height="28" rx="14" fill="#07c160" />
            <text x="74" y="174" textAnchor="middle" fontSize="11" fontWeight="700" fill="#fff">进入沙盒</text>
          </g>
        </g>
      </g>
    </g>
  )
}

function IntroParkScan() {
  return (
    <g>
      <rect width="960" height="540" fill="url(#swParkSky)" />
      {/* 暖光商圈灯带 */}
      <g opacity="0.22">
        <circle cx="170" cy="110" r="76" fill="#ffd89c" />
        <circle cx="790" cy="130" r="96" fill="#89e8ff" />
      </g>
      <rect x="0" y="366" width="960" height="174" fill="#231c1a" />
      <rect x="0" y="358" width="960" height="12" fill="#6b5142" />

      {/* 桌角扫码立牌 */}
      <g transform="translate(220, 174)">
        <rect x="0" y="0" width="152" height="190" rx="12" fill="#f8fafc" stroke="#94a3b8" strokeWidth="2.5" />
        <rect x="14" y="14" width="124" height="32" rx="6" fill="#07c160" />
        <text x="76" y="34" textAnchor="middle" fontSize="13" fontWeight="700" fill="#fff">扫码点单 · 满减</text>
        {/* 原创简化二维码几何 */}
        <g transform="translate(38, 60)" fill="#0f172a">
          <rect x="0" y="0" width="24" height="24" rx="3" fill="none" stroke="#0f172a" strokeWidth="4" />
          <rect x="7" y="7" width="10" height="10" />
          <rect x="52" y="0" width="24" height="24" rx="3" fill="none" stroke="#0f172a" strokeWidth="4" />
          <rect x="59" y="7" width="10" height="10" />
          <rect x="0" y="52" width="24" height="24" rx="3" fill="none" stroke="#0f172a" strokeWidth="4" />
          <rect x="7" y="59" width="10" height="10" />
          <rect x="32" y="12" width="12" height="12" />
          <rect x="32" y="32" width="16" height="16" />
          <rect x="54" y="36" width="18" height="12" />
          <rect x="34" y="56" width="14" height="18" />
          <rect x="56" y="58" width="18" height="16" />
        </g>
        {/* 扫描绿光 */}
        <rect className="sw-anim-scan" x="18" y="58" width="116" height="14" fill="url(#swScanBeam)" />
      </g>

      {/* 测试手机展示购物车 + 优惠券滑入 */}
      <g transform="translate(460, 118)">
        <g className="sw-anim-phone">
          <rect x="0" y="0" width="174" height="276" rx="24" fill="#0f172a" stroke="#7dd3fc" strokeWidth="3" />
          <rect x="11" y="14" width="152" height="248" rx="15" fill="#f8fafc" />
          <rect x="11" y="14" width="152" height="44" rx="15" fill="#0f766e" />
          <text x="87" y="40" textAnchor="middle" fontSize="13" fontWeight="700" fill="#fff">结算复核 · ¥135</text>
          <rect x="22" y="70" width="130" height="28" rx="6" fill="#e2e8f0" />
          <text x="32" y="88" fontSize="11" fill="#1e293b">轻食双人餐 · ¥75</text>
          <rect x="22" y="104" width="130" height="28" rx="6" fill="#e2e8f0" />
          <text x="32" y="122" fontSize="11" fill="#1e293b">手作拿铁 ×2 · ¥40</text>
          <rect x="22" y="138" width="130" height="28" rx="6" fill="#e2e8f0" />
          <text x="32" y="156" fontSize="11" fill="#1e293b">焦糖可颂 · ¥20</text>
          {/* 飞入的新人满减券 */}
          <g className="sw-anim-coupon">
            <rect x="20" y="178" width="134" height="44" rx="8" fill="#fef3c7" stroke="#f59e0b" strokeWidth="2" strokeDasharray="5 3" />
            <text x="87" y="198" textAnchor="middle" fontSize="12" fontWeight="800" fill="#b45309">新人券 满100减20</text>
            <text x="87" y="214" textAnchor="middle" fontSize="10" fill="#92400e">点击核对实付金额</text>
          </g>
        </g>
      </g>
    </g>
  )
}

function IntroTowerLift() {
  return (
    <g>
      {/* 58F 研发交付室全景（在电梯门打开后露出） */}
      <rect width="960" height="540" fill="url(#swTowerSky)" />
      {/* 落地窗外福田高空天际线 */}
      <g fill="#0e1b38" opacity="0.9">
        <rect x="110" y="210" width="66" height="190" />
        <rect x="190" y="170" width="84" height="230" />
        <rect x="295" y="235" width="70" height="165" />
        <rect x="595" y="190" width="82" height="210" />
        <rect x="695" y="155" width="90" height="245" />
        <rect x="800" y="220" width="76" height="180" />
      </g>
      {/* 高楼暖黄窗格点阵 */}
      <g fill="#fbbf24" opacity="0.42">
        {[202, 224, 246].map(x => [190, 214, 238, 262].map(y => (
          <rect key={`${x}-${y}`} x={x} y={y} width="12" height="6" rx="1" />
        )))}
        {[710, 734, 758].map(x => [178, 202, 226, 250].map(y => (
          <rect key={`${x}-${y}`} x={x} y={y} width="12" height="6" rx="1" />
        )))}
      </g>
      {/* 平安金融中心标志斜交菱形幕墙桁架 */}
      <g stroke="#5ea8ff" strokeWidth="2.5" opacity="0.22">
        <line x1="160" y1="60" x2="380" y2="390" />
        <line x1="380" y1="60" x2="160" y2="390" />
        <line x1="580" y1="60" x2="800" y2="390" />
        <line x1="800" y1="60" x2="580" y2="390" />
      </g>

      {/* 研发交付桌面 + 红警缺陷大屏 */}
      <rect x="150" y="370" width="660" height="170" fill="#131e33" />
      <rect x="150" y="362" width="660" height="10" fill="#334c70" />
      <g transform="translate(345, 198)">
        <rect x="0" y="0" width="270" height="156" rx="10" fill="#0b1324" stroke="#f87171" strokeWidth="2.5" />
        <rect x="12" y="12" width="246" height="24" rx="4" fill="#7f1d1d" />
        <text x="135" y="28" textAnchor="middle" fontSize="12" fontWeight="700" fill="#fecaca">ALERT · 优惠券重复核销</text>
        <text x="24" y="64" fontSize="11.5" fontFamily="monospace" fill="#93c5fd">POST /api/coupon/redeem</text>
        <text x="24" y="86" fontSize="11.5" fontFamily="monospace" fill="#fca5a5">200 OK · used_count: 2 / limit: 1</text>
        <rect x="24" y="106" width="222" height="32" rx="6" fill="#450a0a" stroke="#ef4444" />
        <text x="135" y="126" textAnchor="middle" fontSize="12" fontWeight="700" fill="#fde68a">需录屏取证并签发 P0 缺陷单</text>
        <rect x="112" y="156" width="46" height="14" fill="#334155" />
      </g>

      {/* 电梯门框与楼层显示屏 */}
      <g className="sw-lift-door-l">
        <rect x="150" y="76" width="330" height="464" fill="url(#swDoorL)" />
        <line x1="478" y1="76" x2="478" y2="540" stroke="#7ea1c9" strokeWidth="2" />
      </g>
      <g className="sw-lift-door-r">
        <rect x="480" y="76" width="330" height="464" fill="url(#swDoorR)" />
        <line x1="482" y1="76" x2="482" y2="540" stroke="#7ea1c9" strokeWidth="2" />
      </g>

      {/* 两侧电梯大理石门套 + 顶部楼层指示牌 */}
      <rect x="0" y="0" width="150" height="540" fill="#0d1526" />
      <rect x="810" y="0" width="150" height="540" fill="#0d1526" />
      <rect x="0" y="0" width="960" height="78" fill="#0d1526" />
      <rect x="374" y="16" width="212" height="46" rx="9" fill="#060b16" stroke="#3b5880" strokeWidth="2" />
      <text x="412" y="46" fontSize="20" fontWeight="800" fill="#38f2c2" className="sw-lift-arrow">▲</text>
      <text x="502" y="47" textAnchor="middle" fontSize="23" fontWeight="800" fontFamily="monospace" fill="#fbbf24">58F</text>
    </g>
  )
}

// ---- 工作区背景插画：让玩家一眼看出身处购物公园还是平安中心 58F ----
export function SceneBackdrop({ index, reduced, alert }) {
  const venue = stepMeta(index).venue
  return (
    <svg
      className={`sw-bg-svg${reduced ? ' sw-reduced' : ''}${alert ? ' sw-bg-alert' : ''}`}
      viewBox="0 0 1100 660"
      preserveAspectRatio="xMidYMid slice"
      aria-hidden="true"
    >
      <defs>
        <linearGradient id="swBgPark" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#10253a" />
          <stop offset="55%" stopColor="#132e44" />
          <stop offset="100%" stopColor="#262938" />
        </linearGradient>
        <linearGradient id="swBgTower" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#091021" />
          <stop offset="60%" stopColor="#12213d" />
          <stop offset="100%" stopColor="#1b2640" />
        </linearGradient>
      </defs>

      {venue === 'park' ? (
        <g>
          <rect width="1100" height="660" fill="url(#swBgPark)" />
          {/* 购物公园中庭玻璃拱顶光影 */}
          <g stroke="#7dd3fc" strokeWidth="1.5" opacity="0.14" fill="none">
            <path d="M0 110 Q 550 -10 1100 110" />
            <path d="M0 175 Q 550 55 1100 175" />
            {[160, 340, 550, 760, 940].map(x => <line key={x} x1={x} y1="0" x2={x} y2="210" />)}
          </g>
          {/* 绿植与商圈暖光散景 */}
          <circle cx="960" cy="110" r="90" fill="#fbbf24" opacity="0.09" />
          <circle cx="140" cy="95" r="78" fill="#34d399" opacity="0.08" />
          <g fill="#0c242d" opacity="0.55">
            <path d="M25 660 L25 390 Q 75 340 120 385 Q 80 398 48 420 L48 660 Z" />
            <path d="M1075 660 L1075 380 Q 1020 330 970 375 Q 1018 390 1052 415 L1052 660 Z" />
          </g>
          {/* 商户店员小剪影 + 冰美式道具 */}
          <g opacity="0.32" transform="translate(965, 455)">
            <rect x="0" y="34" width="44" height="58" rx="8" fill="#dbeafe" />
            <rect x="4" y="48" width="36" height="38" rx="4" fill="#92400e" />
            <rect x="-4" y="28" width="52" height="10" rx="5" fill="#f8fafc" />
            <rect x="20" y="2" width="5" height="30" rx="2" fill="#34d399" transform="rotate(10 22 20)" />
          </g>
          {/* 桌面木纹前沿 */}
          <rect x="0" y="582" width="1100" height="78" fill="#1d181a" opacity="0.72" />
          <rect x="0" y="580" width="1100" height="3" fill="#9a7b63" opacity="0.45" />
        </g>
      ) : (
        <g>
          <rect width="1100" height="660" fill="url(#swBgTower)" />
          {/* 平安 58F 菱形幕墙 + 远方福田 CBD 楼群 */}
          <g fill="#091326" opacity="0.8">
            <rect x="40" y="260" width="84" height="290" />
            <rect x="148" y="210" width="102" height="340" />
            <rect x="850" y="200" width="98" height="350" />
            <rect x="970" y="250" width="86" height="300" />
          </g>
          <g stroke="#60a5fa" strokeWidth="2" opacity="0.14">
            <line x1="0" y1="0" x2="360" y2="540" />
            <line x1="360" y1="0" x2="0" y2="540" />
            <line x1="740" y1="0" x2="1100" y2="540" />
            <line x1="1100" y1="0" x2="740" y2="540" />
          </g>
          {/* 远程开发屏幕微光（触发 Bug 时变红） */}
          <rect x="892" y="420" width="166" height="102" rx="8" fill={alert ? '#450a0a' : '#0f1f3a'} stroke={alert ? '#f87171' : '#38bdf8'} strokeWidth="2" opacity="0.48" />
          <rect x="908" y="438" width="112" height="8" rx="3" fill={alert ? '#fca5a5' : '#38bdf8'} opacity="0.55" />
          <rect x="908" y="456" width="86" height="6" rx="3" fill="#94a3b8" opacity="0.4" />
          <rect x="908" y="472" width="130" height="6" rx="3" fill="#94a3b8" opacity="0.35" />
          <rect x="0" y="584" width="1100" height="76" fill="#0b1322" opacity="0.82" />
          <rect x="0" y="582" width="1100" height="2.5" fill={alert ? '#f87171' : '#38bdf8'} opacity="0.35" />
        </g>
      )}
    </svg>
  )
}

// ---- 收工卡：带原创 SVG 验收印章 ----
export function OutroScene({ scene, result, reduced }) {
  const index = scene?.index ?? 0
  const meta = stepMeta(index)
  const isBug = index === 2
  const title = result?.title || meta.outroTitle
  const note = result?.note || meta.outroNote
  const flawless = result?.bonus > 0

  return (
    <div className={`sw-outro${isBug ? ' sw-outro-bug' : ''}${reduced ? ' sw-reduced' : ''}`}>
      <div className="sw-outro-card">
        <svg className="sw-outro-seal" viewBox="0 0 120 120" aria-hidden="true">
          <circle cx="60" cy="60" r="52" fill="none" stroke={isBug ? '#fb923c' : '#34d399'} strokeWidth="4" strokeDasharray="8 5" />
          <circle cx="60" cy="60" r="42" fill={isBug ? 'rgba(251,146,60,.14)' : 'rgba(52,211,153,.14)'} stroke={isBug ? '#fdba74' : '#6ee7b7'} strokeWidth="2.5" />
          {isBug ? (
            <g stroke="#fed7aa" strokeWidth="5.5" strokeLinecap="round" fill="none">
              <path d="M60 36 L60 64" />
              <circle cx="60" cy="79" r="3.2" fill="#fed7aa" stroke="none" />
            </g>
          ) : (
            <path d="M40 61 L54 75 L82 45" fill="none" stroke="#a7f3d0" strokeWidth="6" strokeLinecap="round" strokeLinejoin="round" />
          )}
        </svg>
        <span className="sw-outro-stamp">{meta.outroStamp}</span>
        <h2>{title}</h2>
        <p>{note}</p>
        <div className="sw-outro-tags">
          <span>{meta.place}</span>
          <span>{flawless ? '零失误一次通过' : '验收核对完成'}</span>
        </div>
      </div>
    </div>
  )
}
