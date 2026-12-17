// 展会签到与引导 · 三环节实时响应 SVG 工作场景插画
import { CLOSING_ABSENT, CLOSING_ARRIVED, CLOSING_TOTAL, EXPO_VISITORS, HALL_BATCHES } from './logic.js'

// ---- 环节 0：会展中心站 D 口 · 临时工牌与签到平板 ----
export function TabletDeskArt({ phase, choiceMiss, accountId, pin, synced, syncedTotal, reduced }) {
  const loggedIn = phase >= 2
  const allSynced = syncedTotal >= 42
  return (
    <svg className="ex-scene-svg" viewBox="0 0 560 360" role="img" aria-label="会展中心 D 口临时签到台场景">
      <defs>
        <linearGradient id="exS0Bg" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#0f2744" />
          <stop offset="58%" stopColor="#1b436c" />
          <stop offset="100%" stopColor="#0f1d33" />
        </linearGradient>
        <linearGradient id="exDesk" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#243a59" />
          <stop offset="100%" stopColor="#122036" />
        </linearGradient>
      </defs>
      <rect width="560" height="360" fill="url(#exS0Bg)" />
      {/* 玻璃外深圳会展中心大棚剪影 */}
      <path d="M50 184 Q280 96 510 184 Z" fill="#132d4f" stroke="#45d9ec" strokeOpacity="0.45" strokeWidth="2" />
      {[140, 210, 280, 350, 420].map(x => (
        <line key={x} x1={x} y1="136" x2={x} y2="184" stroke="#45d9ec" strokeOpacity="0.2" strokeWidth="1.5" />
      ))}
      {/* D 口站牌 */}
      <g transform="translate(26,24)">
        <rect width="124" height="36" rx="8" fill="#0d233d" stroke="#36d4e6" strokeWidth="1.6" />
        <rect x="6" y="6" width="24" height="24" rx="5" fill="#1db982" />
        <text x="18" y="23" textAnchor="middle" fill="#fff" fontSize="14" fontWeight="800">D</text>
        <text x="38" y="18" fill="#dff6ff" fontSize="10" fontWeight="700">会展中心站</text>
        <text x="38" y="30" fill="#82d4e8" fontSize="8.5">会务组接驳点</text>
      </g>
      {/* 背景同事剪影（正在挥手递平板） */}
      <g transform="translate(454,96)" opacity="0.9">
        <circle cx="0" cy="0" r="16" fill="#d9c0a8" />
        <path d="M-16 -4 Q0 -22 16 -4 Z" fill="#1b2b44" />
        <path d="M-24 22 Q0 14 24 22 L28 84 L-28 84 Z" fill="#1893ab" />
        <rect x="-10" y="32" width="20" height="24" rx="4" fill="#eef6ff" />
        <rect x="-6" y="38" width="12" height="4" rx="2" fill="#1893ab" />
        <text x="0" y="51" textAnchor="middle" fill="#143252" fontSize="7" fontWeight="700">会务</text>
      </g>
      {/* 前景桌面 */}
      <polygon points="0,214 560,214 560,360 0,360" fill="url(#exDesk)" />
      <rect x="0" y="210" width="560" height="6" fill="#39c8de" fillOpacity="0.35" />

      {/* 左侧签到平板 */}
      <g transform="translate(38,144)">
        <rect x="0" y="0" width="298" height="190" rx="16" fill="#112036" stroke={choiceMiss ? '#f26d6d' : allSynced ? '#39d98a' : '#4ad9ec'} strokeWidth="2.5" />
        <rect x="14" y="14" width="270" height="162" rx="9" fill="#081324" />
        {/* 平板顶栏 */}
        <rect x="14" y="14" width="270" height="26" rx="9" fill="#10243f" />
        <circle cx="28" cy="27" r="4" fill={loggedIn ? '#39d98a' : choiceMiss ? '#f26d6d' : '#f5b041'} />
        <text x="40" y="31" fill="#bfe9f7" fontSize="10" fontWeight="700">会展签到终端 · v3.2</text>
        <text x="272" y="31" textAnchor="end" fill="#6ca8c7" fontSize="9">
          {loggedIn ? accountId : '未登录'}
        </text>

        {/* 平板画面按步骤切换 */}
        {phase === 0 && (
          <g>
            <circle cx="149" cy="92" r="24" fill={choiceMiss ? '#4b1c26' : '#122c4a'} stroke={choiceMiss ? '#f26d6d' : '#36d4e6'} strokeWidth="2" />
            {choiceMiss ? (
              <text x="149" y="100" textAnchor="middle" fill="#ff9696" fontSize="22" fontWeight="800">!</text>
            ) : (
              <path d="M141 94 v-6 a8 8 0 0 1 16 0 v6 M137 94 h24 v14 h-24 z" fill="none" stroke="#62e3f5" strokeWidth="2.2" />
            )}
            <text x="149" y="138" textAnchor="middle" fill={choiceMiss ? '#ff9d9d' : '#cfe9f7'} fontSize="12" fontWeight="700">
              {choiceMiss ? '禁止外发来宾名单到群聊' : '等待选择接入方式'}
            </text>
            <text x="149" y="156" textAnchor="middle" fill="#7aa4c4" fontSize="9.5">
              仅限使用本班次临时账号访问电子名单
            </text>
          </g>
        )}

        {phase === 1 && (
          <g>
            <text x="32" y="64" fill="#8bc9e0" fontSize="10">临时工号</text>
            <rect x="32" y="70" width="234" height="26" rx="6" fill="#102540" stroke={accountId === 'EXPO-042' ? '#39d98a' : '#2c537a'} strokeWidth="1.5" />
            <text x="44" y="87" fill="#e6f7ff" fontSize="12" fontWeight="700">
              {accountId || '请在右侧选择工牌上的工号'}
            </text>
            <text x="32" y="114" fill="#8bc9e0" fontSize="10">4 位动态口令</text>
            <g transform="translate(32,122)">
              {[0, 1, 2, 3].map(i => (
                <g key={i} transform={`translate(${i * 58},0)`}>
                  <rect width="48" height="34" rx="7" fill="#102540" stroke={pin[i] ? '#36d4e6' : '#26466b'} strokeWidth="1.6" />
                  <text x="24" y="23" textAnchor="middle" fill="#eef9ff" fontSize="16" fontWeight="800">
                    {pin[i] || '·'}
                  </text>
                </g>
              ))}
            </g>
          </g>
        )}

        {phase >= 2 && (
          <g>
            <text x="30" y="60" fill="#7ce5c0" fontSize="10.5" fontWeight="700">
              {allSynced ? '✓ 全部场馆电子名单已就绪' : '正在拉取加密来宾名单…'}
            </text>
            {HALL_BATCHES.map((h, idx) => {
              const done = !!synced[h.id]
              const y = 72 + idx * 30
              return (
                <g key={h.id} transform={`translate(30,${y})`}>
                  <rect width="238" height="22" rx="5" fill="#102540" />
                  <rect
                    width={done ? 238 : 26}
                    height="22"
                    rx="5"
                    fill={done ? '#1e6e58' : '#1b3e61'}
                    className={reduced ? '' : 'ex-svg-bar'}
                  />
                  <text x="10" y="15" fill="#e5f7ff" fontSize="10" fontWeight="700">{h.name}</text>
                  <text x="228" y="15" textAnchor="end" fill={done ? '#7ef3c1' : '#8cb2cf'} fontSize="9.5">
                    {done ? `已同步 ${h.count} 人` : '待同步'}
                  </text>
                </g>
              )
            })}
            <text x="268" y="168" textAnchor="end" fill="#6de3f5" fontSize="10" fontWeight="700">
              合计：{syncedTotal} / 42 人
            </text>
          </g>
        )}
      </g>

      {/* 右侧临时工牌（清楚标示模拟工号与口令，方便玩家照抄点按） */}
      <g transform="translate(368,166)">
        <path d="M36 -26 L70 8 M104 -26 L70 8" stroke="#2fcde2" strokeWidth="4.5" strokeLinecap="round" />
        <rect x="6" y="8" width="128" height="160" rx="12" fill="#f0f7ff" stroke="#36d4e6" strokeWidth="2.5" />
        <rect x="6" y="8" width="128" height="32" rx="10" fill="#1289a3" />
        <text x="70" y="29" textAnchor="middle" fill="#fff" fontSize="12" fontWeight="800">会展临时工牌</text>
        <circle cx="70" cy="64" r="14" fill="#c7dcf2" />
        <path d="M52 88 Q70 74 88 88" fill="#8fb3d9" />
        <text x="70" y="108" textAnchor="middle" fill="#4f6d8c" fontSize="9">临时账号（模拟）</text>
        <rect x="20" y="114" width="100" height="22" rx="5" fill="#d9eefc" />
        <text x="70" y="129" textAnchor="middle" fill="#0d2e52" fontSize="12.5" fontWeight="800">EXPO-042</text>
        <text x="70" y="154" textAnchor="middle" fill="#186e82" fontSize="11.5" fontWeight="800">口令：7391</text>
      </g>
    </svg>
  )
}

// ---- 环节 1：会展中心北门 · 双通道隔离带与实时人流 ----
export function NorthGateArt({
  phase,
  choiceMiss,
  placed,
  onPlaceProp,
  currentVisitor,
  passedList,
  wrongBubble,
  flowScore,
  reduced,
}) {
  const showSplit = phase >= 1
  const canPlace = phase === 1
  const leftDone = !!placed.leftBelt
  const rightDone = !!placed.rightBelt
  const signDone = !!placed.signBoard
  const leftPassed = passedList.filter(v => v.lane === 1).length
  const rightPassed = passedList.filter(v => v.lane === 2).length

  return (
    <svg className="ex-scene-svg" viewBox="0 0 560 360" role="img" aria-label="会展中心北门入口分流场景">
      <defs>
        <linearGradient id="exS1Sky" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#102948" />
          <stop offset="50%" stopColor="#1d4d78" />
          <stop offset="100%" stopColor="#122138" />
        </linearGradient>
      </defs>
      <rect width="560" height="360" fill="url(#exS1Sky)" />
      {/* 北门钢架玻璃顶棚 */}
      <path d="M24 128 Q280 28 536 128 Z" fill="#112b4a" stroke="#53def0" strokeOpacity="0.65" strokeWidth="2.2" />
      {[110, 195, 280, 365, 450].map(x => (
        <line key={x} x1={x} y1="68" x2={x} y2="128" stroke="#53def0" strokeOpacity="0.25" strokeWidth="1.5" />
      ))}

      {/* 顶部导视牌（环节 1 可点击点亮） */}
      <g
        transform="translate(106,82)"
        className={canPlace && !signDone ? 'ex-hotspot' : ''}
        onClick={canPlace && !signDone ? () => onPlaceProp('signBoard') : undefined}
      >
        <rect
          width="348"
          height="50"
          rx="9"
          fill={signDone ? '#0e2845' : '#16253b'}
          stroke={signDone ? '#4be2f5' : canPlace ? '#f5b041' : '#3a5778'}
          strokeWidth={canPlace && !signDone ? 2.6 : 2}
          strokeDasharray={canPlace && !signDone ? '6 4' : undefined}
        />
        {signDone ? (
          <>
            <text x="174" y="21" textAnchor="middle" fill="#e2f8ff" fontSize="11" fontWeight="800">会展中心 · 北门双通道</text>
            <text x="86" y="40" textAnchor="middle" fill="#4ce7f7" fontSize="11.5" fontWeight="800">← 预约快速通道</text>
            <line x1="174" y1="27" x2="174" y2="44" stroke="#426a8f" strokeWidth="1.5" />
            <text x="262" y="40" textAnchor="middle" fill="#ffd27d" fontSize="11.5" fontWeight="800">现场登记通道 →</text>
          </>
        ) : (
          <text x="174" y="30" textAnchor="middle" fill={canPlace ? '#ffd584' : '#7ea0bf'} fontSize="12" fontWeight="700">
            {canPlace ? '点此点亮「预约 / 登记」双语导视牌' : '会展中心 · 北门入口'}
          </text>
        )}
      </g>

      {/* 透视地面广场 */}
      <polygon points="0,360 72,150 488,150 560,360" fill="#101e33" />
      {/* 两条通道地标色带 */}
      {showSplit && (
        <>
          <polygon points="56,360 116,154 268,154 268,360" fill="#18a9bf" fillOpacity={leftDone ? 0.16 : 0.06} />
          <polygon points="292,360 292,154 444,154 504,360" fill="#e5a038" fillOpacity={rightDone ? 0.16 : 0.06} />
          <text x="174" y="346" textAnchor="middle" fill="#5fe2f2" fontSize="11" fontWeight="700">预约列（扫码快通）</text>
          <text x="386" y="346" textAnchor="middle" fill="#fad07a" fontSize="11" fontWeight="700">现场登记列（填表领证）</text>
        </>
      )}

      {/* 两组入口闸机 */}
      <g transform="translate(132,146)">
        <rect width="92" height="32" rx="6" fill="#1c3554" stroke="#46cde0" strokeWidth="1.8" />
        <circle cx="46" cy="16" r="6" fill={choiceMiss ? '#f26d6d' : leftPassed > 0 ? '#39d98a' : '#36d4e6'} />
        <text x="46" y="45" textAnchor="middle" fill="#9de9f5" fontSize="9.5">A 闸机 · 预约</text>
      </g>
      <g transform="translate(336,146)">
        <rect width="92" height="32" rx="6" fill="#2c2a3a" stroke={choiceMiss ? '#4b5563' : '#f5b041'} strokeWidth="1.8" />
        <circle cx="46" cy="16" r="6" fill={choiceMiss ? '#64748b' : rightPassed > 0 ? '#39d98a' : '#f5b041'} />
        <text x="46" y="45" textAnchor="middle" fill="#f7d38c" fontSize="9.5">B 登记台 · 现场</text>
      </g>

      {/* 选错“全部堵在一个闸机前”时的拥堵画面 */}
      {choiceMiss && phase === 0 && (
        <g>
          {[142, 164, 186, 206, 154, 176, 198].map((x, i) => (
            <g key={i} transform={`translate(${x},${216 + (i % 3) * 18})`}>
              <circle cx="0" cy="-16" r="8" fill="#f58a8a" />
              <rect x="-8" y="-6" width="16" height="22" rx="6" fill="#c94f4f" />
            </g>
          ))}
          <rect x="118" y="268" width="128" height="28" rx="8" fill="#4f1821" stroke="#f26d6d" strokeWidth="1.8" />
          <text x="182" y="286" textAnchor="middle" fill="#ffb3b3" fontSize="11.5" fontWeight="800">⚠ 闸机口严重拥堵</text>
        </g>
      )}

      {/* 左列伸缩隔离带 */}
      {showSplit && (
        <g
          className={canPlace && !leftDone ? 'ex-hotspot' : ''}
          onClick={canPlace && !leftDone ? () => onPlaceProp('leftBelt') : undefined}
        >
          {leftDone ? (
            <g>
              <line x1="268" y1="184" x2="262" y2="306" stroke="#36d4e6" strokeWidth="6" strokeLinecap="round" />
              <line x1="94" y1="210" x2="66" y2="306" stroke="#36d4e6" strokeWidth="5" strokeLinecap="round" opacity="0.7" />
              {[[268, 184], [262, 306], [94, 210], [66, 306]].map(([px, py], i) => (
                <g key={i}>
                  <rect x={px - 4} y={py - 12} width="8" height="26" rx="3" fill="#cfe0f2" />
                  <ellipse cx={px} cy={py + 14} rx="9" ry="3.5" fill="#6f87a3" />
                </g>
              ))}
            </g>
          ) : (
            <g>
              <rect x="108" y="220" width="144" height="44" rx="10" fill="#13334d" fillOpacity="0.82" stroke="#36d4e6" strokeWidth="2" strokeDasharray="6 4" />
              <text x="180" y="246" textAnchor="middle" fill="#7beeff" fontSize="11.5" fontWeight="700">+ 拉开左列隔离带</text>
            </g>
          )}
        </g>
      )}

      {/* 右列伸缩隔离带 */}
      {showSplit && (
        <g
          className={canPlace && !rightDone ? 'ex-hotspot' : ''}
          onClick={canPlace && !rightDone ? () => onPlaceProp('rightBelt') : undefined}
        >
          {rightDone ? (
            <g>
              <line x1="292" y1="184" x2="298" y2="306" stroke="#f5b041" strokeWidth="6" strokeLinecap="round" />
              <line x1="466" y1="210" x2="494" y2="306" stroke="#f5b041" strokeWidth="5" strokeLinecap="round" opacity="0.7" />
              {[[292, 184], [298, 306], [466, 210], [494, 306]].map(([px, py], i) => (
                <g key={i}>
                  <rect x={px - 4} y={py - 12} width="8" height="26" rx="3" fill="#cfe0f2" />
                  <ellipse cx={px} cy={py + 14} rx="9" ry="3.5" fill="#6f87a3" />
                </g>
              ))}
            </g>
          ) : (
            <g>
              <rect x="308" y="220" width="144" height="44" rx="10" fill="#362814" fillOpacity="0.82" stroke="#f5b041" strokeWidth="2" strokeDasharray="6 4" />
              <text x="380" y="246" textAnchor="middle" fill="#ffd98a" fontSize="11.5" fontWeight="700">+ 拉开右列隔离带</text>
            </g>
          )}
        </g>
      )}

      {/* 已分流通过的观众（顺畅流动） */}
      {passedList.map((v, idx) => {
        const isLeft = v.lane === 1
        const gx = isLeft ? 176 + (idx % 2) * 18 - 9 : 384 + (idx % 2) * 18 - 9
        const gy = 204 + (idx % 3) * 18
        return (
          <g key={v.id} transform={`translate(${gx},${gy})`} className={reduced ? '' : 'ex-guest-flow'}>
            <circle cx="0" cy="-14" r="7.5" fill={isLeft ? '#75efff' : '#ffd584'} />
            <rect x="-8" y="-5" width="16" height="20" rx="6" fill={isLeft ? '#2199b5' : '#cf8a2c'} />
          </g>
        )
      })}

      {/* 环节 2：当前站在分流口等待引导的来宾 */}
      {phase === 2 && currentVisitor && (
        <g transform="translate(280,278)">
          <ellipse cx="0" cy="30" rx="22" ry="6" fill="#060c18" opacity="0.5" />
          <circle cx="0" cy="-24" r="13" fill="#f3d4bd" />
          <rect x="-14" y="-9" width="28" height="36" rx="10" fill={currentVisitor.lane === 1 ? '#1e8da8' : '#c97e29'} />
          {/* 手持预约码手机 或 登记单 */}
          {currentVisitor.lane === 1 ? (
            <g transform="translate(15,-6)">
              <rect width="16" height="24" rx="3" fill="#0b1c30" stroke="#53e6f7" strokeWidth="1.6" />
              <rect x="4" y="5" width="8" height="8" fill="#53e6f7" />
            </g>
          ) : (
            <g transform="translate(15,-6)">
              <rect width="18" height="24" rx="2" fill="#fff6e6" stroke="#f5b041" strokeWidth="1.6" />
              <line x1="3" y1="8" x2="15" y2="8" stroke="#c78332" strokeWidth="1.5" />
              <line x1="3" y1="14" x2="12" y2="14" stroke="#c78332" strokeWidth="1.5" />
            </g>
          )}
          {/* 头顶来宾票号牌 */}
          <rect x="-58" y="-66" width="116" height="26" rx="8" fill="#0d2038" stroke={wrongBubble ? '#f26d6d' : currentVisitor.lane === 1 ? '#48dff2' : '#f5b041'} strokeWidth="1.8" />
          <text x="0" y="-49" textAnchor="middle" fill="#eef8ff" fontSize="11" fontWeight="800">
            {currentVisitor.label}
          </text>
        </g>
      )}

      {/* 全部放行完成后的畅通指示箭头 */}
      {phase === 2 && !currentVisitor && (
        <g>
          <path d="M178 292 V224 M164 238 L178 224 L192 238" fill="none" stroke="#39d98a" strokeWidth="5" strokeLinecap="round" strokeLinejoin="round" />
          <path d="M382 292 V224 M368 238 L382 224 L396 238" fill="none" stroke="#39d98a" strokeWidth="5" strokeLinecap="round" strokeLinejoin="round" />
          <rect x="196" y="294" width="168" height="30" rx="15" fill="#103b31" stroke="#39d98a" strokeWidth="2" />
          <text x="280" y="313" textAnchor="middle" fill="#89f5c2" fontSize="12" fontWeight="800">
            ✓ 双列畅通 · {EXPO_VISITORS.length}/{EXPO_VISITORS.length} 已放行
          </text>
        </g>
      )}

      {/* 右上角实时通畅度仪表 */}
      <g transform="translate(420,16)">
        <rect width="124" height="44" rx="9" fill="#0c1b30" fillOpacity="0.88" stroke="#35587c" />
        <text x="12" y="18" fill="#8fb3d4" fontSize="9.5">入口人流通畅度</text>
        <text x="112" y="35" textAnchor="end" fill={flowScore >= 85 ? '#39d98a' : flowScore >= 65 ? '#f5b041' : '#f26d6d'} fontSize="14" fontWeight="800">
          {flowScore}%
        </text>
        <rect x="12" y="28" width="60" height="6" rx="3" fill="#1a314f" />
        <rect x="12" y="28" width={Math.round(0.6 * flowScore)} height="6" rx="3" fill={flowScore >= 85 ? '#39d98a' : '#f5b041'} />
      </g>
    </svg>
  )
}

// ---- 环节 2：会展中心服务台 · 暮色收班清点与注销 ----
export function ServiceDeskArt({ phase, countedAbsent, choiceMiss, submitted, loggedOut }) {
  return (
    <svg className="ex-scene-svg" viewBox="0 0 560 360" role="img" aria-label="会展中心服务台收班交接场景">
      <defs>
        <linearGradient id="exS2Sky" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#1b2447" />
          <stop offset="50%" stopColor="#5d4468" />
          <stop offset="88%" stopColor="#c77d56" />
          <stop offset="100%" stopColor="#262840" />
        </linearGradient>
      </defs>
      <rect width="560" height="360" fill="url(#exS2Sky)" />
      {/* 玻璃幕墙 */}
      <g stroke="#ffe3c2" strokeOpacity="0.22" strokeWidth="1.8">
        {[70, 140, 210, 280, 350, 420, 490].map(x => (
          <line key={x} x1={x} y1="0" x2={x} y2="210" />
        ))}
        <line x1="0" y1="84" x2="560" y2="84" />
        <line x1="0" y1="158" x2="560" y2="158" />
      </g>
      {/* 服务台标牌与收班时间 */}
      <g transform="translate(24,20)">
        <rect width="150" height="36" rx="8" fill="#141f36" fillOpacity="0.86" stroke="#f5b867" strokeWidth="1.6" />
        <text x="75" y="22" textAnchor="middle" fill="#ffe1b2" fontSize="12" fontWeight="800">会展中心 · 服务台</text>
      </g>
      <g transform="translate(454,20)">
        <rect width="84" height="36" rx="8" fill="#141f36" fillOpacity="0.86" stroke="#f5b867" strokeWidth="1.6" />
        <text x="42" y="23" textAnchor="middle" fill="#ffd99e" fontSize="14" fontWeight="800">17:30</text>
      </g>

      {/* 服务台桌面 */}
      <rect x="0" y="206" width="560" height="154" fill="#121e33" />
      <rect x="0" y="202" width="560" height="8" fill="#e6a662" fillOpacity="0.45" />

      {/* 左侧签到统计平板 */}
      <g transform="translate(28,136)">
        <rect width="246" height="196" rx="14" fill="#13233b" stroke={choiceMiss ? '#f26d6d' : loggedOut ? '#39d98a' : '#f5b867'} strokeWidth="2.4" />
        <rect x="12" y="12" width="222" height="172" rx="8" fill="#091324" />
        {loggedOut ? (
          <g>
            <circle cx="123" cy="84" r="24" fill="#123a32" stroke="#39d98a" strokeWidth="2.4" />
            <path d="M114 84 l6 6 l12 -13" fill="none" stroke="#39d98a" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
            <text x="123" y="130" textAnchor="middle" fill="#8af2c2" fontSize="13" fontWeight="800">EXPO-042 已安全注销</text>
            <text x="123" y="150" textAnchor="middle" fill="#7aa4c2" fontSize="10">缓存来宾名单已清空</text>
          </g>
        ) : (
          <g>
            <text x="24" y="34" fill="#ffd89c" fontSize="11" fontWeight="800">闭馆签到核对面板</text>
            <text x="220" y="34" textAnchor="end" fill="#82a9c9" fontSize="9.5">总名单 {CLOSING_TOTAL}</text>
            {/* 实到柱状 */}
            <text x="24" y="64" fill="#9de8c5" fontSize="10">已签到（实到）</text>
            <text x="220" y="64" textAnchor="end" fill="#39d98a" fontSize="11" fontWeight="800">{CLOSING_ARRIVED} 人</text>
            <rect x="24" y="70" width="196" height="12" rx="5" fill="#152b45" />
            <rect x="24" y="70" width="182" height="12" rx="5" fill="#39d98a" />
            {/* 未签到柱状 */}
            <text x="24" y="106" fill="#ffd38a" fontSize="10">未签到（已核对）</text>
            <text x="220" y="106" textAnchor="end" fill="#f5b041" fontSize="11" fontWeight="800">
              {countedAbsent} / {CLOSING_ABSENT} 人
            </text>
            <rect x="24" y="112" width="196" height="12" rx="5" fill="#152b45" />
            <rect x="24" y="112" width={Math.round((countedAbsent / CLOSING_ABSENT) * 46)} height="12" rx="5" fill="#f5b041" />
            {/* 违规警告或状态条 */}
            <rect
              x="24"
              y="140"
              width="196"
              height="30"
              rx="6"
              fill={choiceMiss ? '#4b1a23' : '#10243d'}
              stroke={choiceMiss ? '#f26d6d' : '#2c4d73'}
            />
            <text x="122" y="159" textAnchor="middle" fill={choiceMiss ? '#ffa3a3' : '#b7d7f0'} fontSize="10.5" fontWeight="700">
              {choiceMiss
                ? '⚠ 严禁替未到场来宾补签！'
                : phase === 0
                  ? '请先在右侧点出 3 名未签到人员'
                  : phase === 1
                    ? '核对完成 · 请确认收班规范'
                    : '账号 EXPO-042 待注销'}
            </text>
          </g>
        )}
      </g>

      {/* 中间交接报表 */}
      <g transform="translate(296,154)">
        <rect width="128" height="172" rx="9" fill="#eff5fc" stroke="#8aa5c4" strokeWidth="2" />
        <rect x="38" y="-8" width="52" height="16" rx="4" fill="#466387" />
        <text x="64" y="28" textAnchor="middle" fill="#143254" fontSize="11.5" fontWeight="800">会务收班报表</text>
        <line x1="16" y1="38" x2="112" y2="38" stroke="#c3d5e8" />
        <text x="16" y="58" fill="#355475" fontSize="10">应到人数：{CLOSING_TOTAL}</text>
        <text x="16" y="78" fill="#177853" fontSize="10" fontWeight="700">实际签到：{CLOSING_ARRIVED}</text>
        <text x="16" y="98" fill="#b36b17" fontSize="10" fontWeight="700">未签到数：{countedAbsent}</text>
        <text x="16" y="118" fill="#476687" fontSize="9.5">账号：EXPO-042</text>
        {submitted && (
          <g transform="translate(64,142) rotate(-8)">
            <rect x="-44" y="-14" width="88" height="26" rx="5" fill="none" stroke="#189e68" strokeWidth="2.4" />
            <text x="0" y="4" textAnchor="middle" fill="#189e68" fontSize="11" fontWeight="800">已核实提交</text>
          </g>
        )}
      </g>

      {/* 右侧工牌挂架 */}
      <g transform="translate(446,160)">
        <rect x="18" y="0" width="56" height="12" rx="4" fill="#6f87a6" />
        <circle cx="46" cy="14" r="5" fill="#d9e5f2" />
        <text x="46" y="156" textAnchor="middle" fill="#9bb8d6" fontSize="10">
          {loggedOut ? '工牌已归还' : '工牌挂架'}
        </text>
        {loggedOut ? (
          <g transform="translate(12,18)">
            <path d="M34 0 L18 28 M34 0 L50 28" stroke="#36d4e6" strokeWidth="3.5" />
            <rect x="6" y="28" width="56" height="84" rx="8" fill="#eef6ff" stroke="#39d98a" strokeWidth="2.2" />
            <rect x="6" y="28" width="56" height="20" rx="7" fill="#179476" />
            <text x="34" y="42" textAnchor="middle" fill="#fff" fontSize="8.5" fontWeight="700">已归还</text>
            <text x="34" y="76" textAnchor="middle" fill="#133152" fontSize="9.5" fontWeight="800">EXPO-042</text>
          </g>
        ) : (
          <rect x="16" y="42" width="60" height="84" rx="8" fill="none" stroke="#5b7899" strokeWidth="1.8" strokeDasharray="5 4" />
        )}
      </g>
    </svg>
  )
}
