// 来了就是深圳人 · 出行过场动画
// 纯展示组件：只画原创 SVG 矢量插画并提供「跳过 / 取消」按钮。
// 计时与扣费由主程序负责，这里不读取也不修改游戏状态。
import { useRef } from 'react'
import './ride.css'

const W = 1280
const H = 720
const GROUND = 566

// 稳定的伪随机，保证每次渲染天际线一致
function rng(seed) {
  let s = (seed >>> 0) || 1
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0
    return s / 4294967296
  }
}

// 一段可无缝平铺的楼群（总宽严格等于 W）
function skyline(seed, minH, maxH, fill, opacity, base, skip) {
  const r = rng(seed)
  const widths = []
  let sum = 0
  while (sum < W) {
    const w = 44 + Math.round(r() * 66)
    widths.push(w)
    sum += w
  }
  widths[widths.length - 1] += W - sum
  const out = []
  let x = 0
  widths.forEach((w, i) => {
    const h = minH + Math.round(r() * (maxH - minH))
    const reserved = skip && x + w > skip[0] && x < skip[1]
    if (!reserved) {
      out.push(
        <g key={i}>
          <rect x={x} y={base - h} width={w - 5} height={h} fill={fill} opacity={opacity} />
          {h > 120 && (
            <g opacity={opacity * 0.85}>
              {Array.from({ length: Math.min(4, Math.floor(h / 46)) }, (_, k) => (
                <rect
                  key={k}
                  x={x + 8}
                  y={base - h + 16 + k * 34}
                  width={Math.max(4, w - 22)}
                  height={5}
                  fill="#5c7ec9"
                  opacity={0.28 + (i % 3) * 0.12}
                />
              ))}
            </g>
          )}
        </g>
      )
    }
    x += w
  })
  return out
}

// 平安金融中心：收分塔身 + 细长天线，原创几何简化
function PingAnTower({ x, base, height, fill, opacity }) {
  const w = 108
  const top = base - height
  const shoulder = top + 46
  return (
    <g opacity={opacity} fill={fill}>
      <path d={`M${x - w / 2} ${base} L${x - w / 2} ${shoulder} L${x - w / 2 + 26} ${top} L${x + w / 2 - 26} ${top} L${x + w / 2} ${shoulder} L${x + w / 2} ${base} Z`} />
      <rect x={x - 3} y={top - 74} width={6} height={76} />
      <circle cx={x} cy={top - 78} r={5} fill="#7fe3ff" opacity={0.9} className="ride-lamp" />
      <g opacity={0.5}>
        {Array.from({ length: 7 }, (_, k) => (
          <rect key={k} x={x - w / 2 + 14} y={top + 58 + k * 30} width={w - 28} height={5} fill="#6f92e0" opacity={0.35} />
        ))}
      </g>
    </g>
  )
}

// 四联无缝平铺
function Tiles({ children }) {
  return (
    <g>
      {[0, 1, 2, 3].map(i => (
        <g key={i} transform={`translate(${i * W},0)`}>{children}</g>
      ))}
    </g>
  )
}

// ---- 城轨列车（侧面，银灰车体 + 蓝绿线路带）----
function Train({ y }) {
  return (
    <g>
      <rect x={0} y={y - 46} width={286} height={46} rx={13} fill="#dfe7f2" />
      <rect x={0} y={y - 30} width={286} height={9} fill="#2f8fd0" />
      <rect x={0} y={y - 20} width={286} height={4} fill="#41c1a4" />
      <g fill="#1d3a5c">
        {[16, 62, 108, 154, 200, 246].map(x => (
          <rect key={x} x={x} y={y - 40} width={34} height={16} rx={3} fill="#33506f" opacity={0.9} />
        ))}
      </g>
      <circle cx={24} cy={y - 4} r={7} fill="#43536b" />
      <circle cx={262} cy={y - 4} r={7} fill="#43536b" />
      <circle cx={286} cy={y - 26} r={6} fill="#ffe9a8" className="ride-lamp" />
      <path d={`M0 ${y} L286 ${y}`} stroke="#8fa2bb" strokeWidth={3} />
    </g>
  )
}

// ---- 蓝色出租车（侧面）----
function Taxi({ scale = 1 }) {
  return (
    <g transform={`scale(${scale})`}>
      <path d="M8 0 L64 -34 Q72 -40 84 -40 L150 -40 Q162 -40 168 -32 L188 -6 L212 0 L212 12 L8 12 Z" fill="#2f6fd0" />
      <path d="M74 -34 L146 -34 L162 -12 L60 -12 Z" fill="#cfe3f5" opacity={0.95} />
      <path d="M150 -36 L166 -30 L180 -12 L148 -12 Z" fill="#9dc3e6" />
      <rect x={96} y={-52} width={40} height={13} rx={3} fill="#f2f6fb" />
      <text x={116} y={-42} textAnchor="middle" fontSize={9} fill="#1d3a5c" fontWeight="700">TAXI</text>
      <rect x={14} y={-2} width={40} height={5} rx={2} fill="#1e4f96" />
      <circle cx={58} cy={12} r={14} fill="#1b2230" />
      <circle cx={58} cy={12} r={6} fill="#9fb0c6" className="ride-wheel" />
      <circle cx={164} cy={12} r={14} fill="#1b2230" />
      <circle cx={164} cy={12} r={6} fill="#9fb0c6" className="ride-wheel" />
      <rect x={196} y={-2} width={14} height={5} rx={2} fill="#ffe9a8" className="ride-lamp" />
    </g>
  )
}

function Sky() {
  return (
    <g>
      <rect x={0} y={0} width={W} height={H} fill="url(#rideSky)" />
      <circle cx={980} cy={318} r={120} fill="url(#rideSun)" className="ride-glint" />
      <g opacity={0.5}>
        <ellipse cx={240} cy={210} rx={150} ry={22} fill="#f3c9a8" opacity={0.22} />
        <ellipse cx={520} cy={150} rx={190} ry={17} fill="#e6bfa6" opacity={0.16} />
        <ellipse cx={1120} cy={180} rx={140} ry={16} fill="#f0c4ae" opacity={0.14} />
      </g>
      <g opacity={0.35} fill="#0d1730">
        <path d={`M0 ${GROUND} L0 470 Q 320 452 640 468 T ${W} 460 L${W} ${H} L0 ${H} Z`} />
      </g>
    </g>
  )
}

// 车厢视角：两侧立柱与顶边，压住画面形成「在车里」的框
function CabinFrame() {
  return (
    <g>
      <rect x={0} y={0} width={W} height={46} fill="#070c16" opacity={0.85} />
      <rect x={0} y={0} width={64} height={H} fill="#070c16" opacity={0.7} />
      <rect x={W - 64} y={0} width={64} height={H} fill="#070c16" opacity={0.7} />
      <rect x={0} y={H - 96} width={W} height={96} fill="#070c16" opacity={0.5} />
      <rect x={0} y={H - 96} width={W} height={2} fill="#5fd0ff" opacity={0.18} />
    </g>
  )
}

// ---- 城轨场景 ----
function MetroScene() {
  return (
    <g>
      <Sky />
      {/* 远景天际线 */}
      <g className="ride-para ride-far">
        <Tiles>{skyline(7, 70, 190, '#16224a', 0.9, GROUND - 6, null)}</Tiles>
      </g>
      {/* 中景：近处楼群 + 平安金融中心 + 高架轨道 */}
      <g className="ride-para ride-mid">
        <Tiles>
          {skyline(23, 90, 250, '#0d1533', 1, GROUND, [500, 640])}
          <PingAnTower x={570} base={GROUND} height={318} fill="#0b122c" opacity={1} />
          <rect x={0} y={GROUND + 4} width={W} height={12} fill="#0a1026" />
          <rect x={0} y={GROUND + 16} width={W} height={6} fill="#060b1c" />
          {[60, 380, 700, 1020].map(x => (
            <rect key={x} x={x} y={GROUND + 16} width={16} height={150} fill="#080e22" />
          ))}
        </Tiles>
      </g>
      {/* 对向城轨列车：高速反向，制造速度层次 */}
      <g className="ride-train-l">
        <g transform={`translate(0,${GROUND + 4})`}>
          <Train y={0} />
        </g>
      </g>
      {/* 近景：掠过护栏与灯柱 */}
      <g className="ride-para ride-near">
        <Tiles>
          <rect x={0} y={H - 190} width={W} height={16} fill="#050a18" />
          {[90, 410, 730, 1050].map(x => (
            <g key={x}>
              <rect x={x} y={210} width={9} height={H - 210} fill="#050a18" />
              <rect x={x - 26} y={196} width={62} height={10} fill="#050a18" />
              <rect x={x - 20} y={206} width={50} height={4} fill="#5fd0ff" opacity={0.28} />
            </g>
          ))}
        </Tiles>
      </g>
      {/* 速度光带 */}
      <g>
        {[
          [120, 300, 150],
          [420, 250, 190],
          [760, 330, 130],
          [980, 240, 160],
        ].map(([x, y, w], i) => (
          <rect key={i} className="ride-streak" x={x} y={y} width={w} height={3} rx={1.5} fill="#9fe0ff" style={{ animationDelay: `${i * 0.18}s` }} />
        ))}
      </g>
    </g>
  )
}

// ---- 出租车场景 ----
function TaxiScene() {
  return (
    <g>
      <Sky />
      <g className="ride-para ride-far">
        <Tiles>{skyline(11, 60, 170, '#18244c', 0.9, GROUND - 4, null)}</Tiles>
      </g>
      <g className="ride-para ride-mid">
        <Tiles>
          {skyline(31, 80, 210, '#0e1735', 1, GROUND + 6, [560, 700])}
          <PingAnTower x={630} base={GROUND + 6} height={292} fill="#0a1129" opacity={1} />
          {/* 街边行道树 */}
          {[150, 470, 790, 1110].map(x => (
            <g key={x}>
              <rect x={x - 3} y={GROUND - 46} width={6} height={52} fill="#0a1026" />
              <circle cx={x} cy={GROUND - 56} r={22} fill="#0c1a30" />
              <circle cx={x - 12} cy={GROUND - 44} r={13} fill="#0d1e35" />
            </g>
          ))}
        </Tiles>
      </g>
      {/* 路面（近景滚动） */}
      <g className="ride-para ride-near">
        <Tiles>
          <rect x={0} y={GROUND + 46} width={W} height={H - GROUND - 46} fill="url(#rideRoad)" />
          <rect x={0} y={GROUND + 40} width={W} height={6} fill="#c9d4e4" opacity={0.5} />
          <path
            className="ride-lane"
            d={`M0 ${GROUND + 122} L${W} ${GROUND + 122}`}
            stroke="#f2e6a8"
            strokeWidth={7}
            strokeDasharray="64 64"
            opacity={0.75}
          />
          <path
            className="ride-lane"
            d={`M0 ${GROUND + 176} L${W} ${GROUND + 176}`}
            stroke="#9fb2cd"
            strokeWidth={4}
            strokeDasharray="64 64"
            opacity={0.4}
            style={{ animationDuration: '1.5s' }}
          />
        </Tiles>
      </g>
      {/* 迎面与同向的蓝色出租车：两层速度 */}
      <g className="ride-taxi-l">
        <g transform={`translate(0,${GROUND + 54})`}>
          <Taxi scale={0.86} />
        </g>
      </g>
      <g className="ride-taxi">
        <g transform={`translate(0,${GROUND + 96})`}>
          <Taxi scale={1.05} />
        </g>
      </g>
      <g>
        {[
          [180, 380, 120],
          [560, 340, 160],
          [900, 400, 110],
        ].map(([x, y, w], i) => (
          <rect key={i} className="ride-streak2" x={x} y={y} width={w} height={3} rx={1.5} fill="#bcd8ff" style={{ animationDelay: `${i * 0.26}s` }} />
        ))}
      </g>
    </g>
  )
}

function Scene({ kind }) {
  return (
    <svg className="ride-svg" viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="xMidYMid slice" aria-hidden="true">
      <defs>
        <linearGradient id="rideSky" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#080f26" />
          <stop offset="38%" stopColor="#1b2a56" />
          <stop offset="68%" stopColor="#4a5686" />
          <stop offset="88%" stopColor="#dd9668" />
          <stop offset="100%" stopColor="#f2c192" />
        </linearGradient>
        <radialGradient id="rideSun" cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor="#ffd9a8" stopOpacity="0.85" />
          <stop offset="60%" stopColor="#f0a071" stopOpacity="0.28" />
          <stop offset="100%" stopColor="#f0a071" stopOpacity="0" />
        </radialGradient>
        <linearGradient id="rideRoad" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#2b3350" />
          <stop offset="100%" stopColor="#141a2c" />
        </linearGradient>
      </defs>
      {kind === 'taxi' ? <TaxiScene /> : <MetroScene />}
      <CabinFrame />
    </svg>
  )
}

const yuan = n => '¥' + Number(n || 0).toLocaleString('zh-CN')

/**
 * 出行过场动画（只做显示与按钮，不做计时与扣费）。
 * @param {object} plan  fares.js quote() 的报价对象：
 *   {kind:'metro'|'taxi', target:{name}, origin:{label,note}, stop:{label,note},
 *    arrival:boolean, km, normal, fare, discount, duration, walk}
 * @param {Function} onSkip   跳过过场（主程序自行结算与落地）
 * @param {Function} onCancel 取消行程（主程序自行取消扣费）
 */
export default function RideScene({ plan, onSkip, onCancel }) {
  const fired = useRef(false)
  const skipRef = useRef(onSkip)
  const cancelRef = useRef(onCancel)
  skipRef.current = onSkip
  cancelRef.current = onCancel

  const kind = plan?.kind === 'taxi' ? 'taxi' : 'metro'
  const from = plan?.origin?.label || plan?.origin?.name || '当前站点'
  const fromNote = plan?.origin?.note || ''
  const to = plan?.arrival ? plan?.stop?.label || plan?.stop?.name : plan?.target?.name || '目的地'
  const toNote = plan?.arrival
    ? plan?.stop?.note || ''
    : kind === 'metro'
      ? `${plan?.stop?.label || '站点'}站下车`
      : '路边下车'
  const walkMeters = !plan?.arrival && plan?.walk > 0 ? Math.round(plan.walk * 5) : 0
  const minutes = Math.max(1, Math.round((kind === 'taxi' ? 3 : 5) + (plan?.km || 0) * 2.6 + walkMeters / 80))
  const km = plan?.km != null ? plan.km.toFixed(1) : '—'
  const fare = plan?.fare ?? 0
  const normal = plan?.normal ?? fare
  const discount = !!plan?.discount
  // 到站和扣费由 LifeHud 统一计时。进度条只做合成动画，避免每帧重绘整张 SVG。
  if (!plan) return null

  const skip = () => {
    if (fired.current) return
    fired.current = true
    if (typeof skipRef.current === 'function') skipRef.current()
  }
  const cancel = () => {
    if (fired.current) return
    fired.current = true
    if (typeof cancelRef.current === 'function') cancelRef.current()
  }

  return (
    <div className="ride-root">
      <Scene kind={kind} />

      <div className="ride-ui">
        <div className="ride-top">
          <div className="ride-card ride-in" style={{ padding: '14px 18px', maxWidth: '58vw' }}>
            <span className={'ride-badge' + (kind === 'taxi' ? ' taxi' : '')}>
              <i />
              {kind === 'taxi' ? '蓝色出租车' : '城轨列车'}
            </span>
            <h2 className="ride-title">{to}</h2>
            <p className="ride-sub">{from} 出发 · {fromNote}</p>
          </div>

          <div className="ride-card ride-route ride-in">
            <span className="ride-dot" />
            <div className="ride-stop">
              <b>{from}</b>
              <span>{fromNote}</span>
            </div>
            <span className="ride-link" />
            <div className="ride-stop">
              <b>{to}</b>
              <span>{toNote}</span>
            </div>
            <span className="ride-dot end" />
          </div>
        </div>

        <div className="ride-bottom">
          <div className="ride-card ride-info ride-in">
            <div className="ride-fare">
              <b>{yuan(fare)}</b>
              {discount && <s>原价 {yuan(normal)}</s>}
              {discount && <span className="ride-tag">新人免单</span>}
              {!discount && kind === 'taxi' && <span className="ride-tag">按里程计费</span>}
            </div>
            <div className="ride-grid">
              <div className="ride-kv">里程<em>{km} km</em></div>
              <div className="ride-kv">预计用时<em>约 {minutes} 分钟</em></div>
              <div className="ride-kv">
                {walkMeters > 0 ? '出站步行' : '到站方式'}
                <em>{walkMeters > 0 ? `${walkMeters} m` : kind === 'taxi' ? '路边下车' : '到站出闸'}</em>
              </div>
              {walkMeters > 0 && <div className="ride-kv">交接<em>步行带路</em></div>}
            </div>
            <div className="ride-bar">
              <i style={{'--ride-time':plan.duration+'ms'}}/>
            </div>
          </div>

          <div className="ride-actions ride-in">
            <button type="button" className="ride-btn skip" onClick={skip}>
              跳过
            </button>
            <button type="button" className="ride-btn cancel" onClick={cancel}>
              取消行程
            </button>
          </div>
        </div>
      </div>
    </div>
  )
}
