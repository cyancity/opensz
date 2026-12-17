// 环节 1：布光与样片（品牌店棚拍区 · 相机取景器）
// 复用 rules.js 里的侧光角度与曝光判定，保留原题判断，通过 3 组样品拍摄让纹理变化直观可见。
import { useEffect, useRef, useState } from 'react'
import { SAMPLE_SHOTS, SHOT_MODES, evaluateShot, light } from './logic.js'
import { playCheck, playErr, playFocus, playShutter, playTap } from './sound.js'

function FabricArtwork({ shot, angle, expo, mode, textureScore }) {
  const [base, dark, hi] = shot.palette
  // 侧光方向：灯在左侧（angle < 0）则高光在左、暗部与阴影向右；反之亦然
  const sideDir = angle === 0 ? 0 : angle < 0 ? -1 : 1
  const sideMag = Math.min(1, Math.abs(angle) / 55)
  const overWash = expo > 68 ? Math.min(0.75, (expo - 68) / 42) : 0
  const underDark = expo < 35 ? Math.min(0.65, (35 - expo) / 42) : 0
  // 织纹可见度：侧光角度越合适、没过曝没欠曝，纹理对比越明显
  const weaveOpacity = Math.max(0.08, (textureScore / 100) * 0.92)
  const shadowShiftX = -angle * 0.65
  const shadowSkew = -angle * 0.35

  // 灯头在顶部弧形轨道上的坐标（-70° ~ +70°）
  const rad = (angle * Math.PI) / 180
  const cx = 270
  const cy = 228
  const radius = 188
  const lampX = cx + Math.sin(rad) * radius
  const lampY = cy - Math.cos(rad) * radius
  const lampRot = angle

  const zoomScale = mode === 'wide' ? 0.64 : 1.04

  return (
    <svg className="sph-svg" viewBox="0 0 540 330" preserveAspectRatio="xMidYMid meet" aria-hidden="true">
      <defs>
        <linearGradient id="sphStudioBg" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#1c222e" />
          <stop offset="65%" stopColor="#2c3442" />
          <stop offset="100%" stopColor="#1b212c" />
        </linearGradient>
        <linearGradient id="sphLightBeam" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#fff1c4" stopOpacity={0.34 + (expo / 100) * 0.3} />
          <stop offset="100%" stopColor="#ffd98a" stopOpacity="0" />
        </linearGradient>
        {/* 主斜纹织物纹理 */}
        <pattern id="sphWeaveA" width="12" height="12" patternUnits="userSpaceOnUse" patternTransform="rotate(36)">
          <line x1="0" y1="0" x2="0" y2="12" stroke="#ffffff" strokeWidth="3.2" strokeOpacity={0.36 * weaveOpacity} />
          <line x1="6" y1="0" x2="6" y2="12" stroke="#000000" strokeWidth="3.2" strokeOpacity={0.44 * weaveOpacity} />
        </pattern>
        <pattern id="sphWeaveB" width="12" height="12" patternUnits="userSpaceOnUse" patternTransform="rotate(-36)">
          <line x1="0" y1="0" x2="0" y2="12" stroke="#ffffff" strokeWidth="2.2" strokeOpacity={0.22 * weaveOpacity} />
          <line x1="6" y1="0" x2="6" y2="12" stroke="#000000" strokeWidth="2.2" strokeOpacity={0.28 * weaveOpacity} />
        </pattern>
        {/* 立体侧光渐变：实时随灯位左右翻转 */}
        <linearGradient id="sphSideShade" x1={sideDir <= 0 ? '0%' : '100%'} y1="15%" x2={sideDir <= 0 ? '100%' : '0%'} y2="85%">
          <stop offset="0%" stopColor={hi} stopOpacity={0.18 + sideMag * 0.48} />
          <stop offset="48%" stopColor={base} stopOpacity="0.1" />
          <stop offset="100%" stopColor="#090b12" stopOpacity={0.12 + sideMag * 0.56} />
        </linearGradient>
        {/* 错误模式：花哨滤镜覆盖 */}
        <linearGradient id="sphBadFilter" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#ff4fd8" stopOpacity="0.46" />
          <stop offset="50%" stopColor="#6948ff" stopOpacity="0.34" />
          <stop offset="100%" stopColor="#26f7e2" stopOpacity="0.42" />
        </linearGradient>
      </defs>

      {/* 背景幕布 */}
      <rect width="540" height="330" fill="url(#sphStudioBg)" />

      {/* 顶部灯光弧形轨道（可视化侧光推荐区 28°–60°） */}
      <path d="M 94 162 A 188 188 0 0 1 446 162" fill="none" stroke="rgba(255,255,255,0.14)" strokeWidth="3" strokeDasharray="5 5" />
      {/* 左/右侧光推荐绿区弧线 */}
      <path d="M 107 134 A 188 188 0 0 1 182 62" fill="none" stroke="#68e8ad" strokeWidth="4" strokeOpacity="0.55" />
      <path d="M 358 62 A 188 188 0 0 1 433 134" fill="none" stroke="#68e8ad" strokeWidth="4" strokeOpacity="0.55" />

      {/* 远景模式暴露出来的杂乱货架背景 */}
      {mode === 'wide' && (
        <g opacity="0.62">
          <rect x="24" y="90" width="92" height="190" rx="6" fill="#232938" stroke="#475166" />
          <line x1="34" y1="138" x2="106" y2="138" stroke="#5b667d" strokeWidth="3" />
          <rect x="42" y="148" width="26" height="44" rx="3" fill="#8b5d4e" />
          <rect x="74" y="156" width="24" height="36" rx="3" fill="#4f6c66" />
          <rect x="424" y="90" width="92" height="190" rx="6" fill="#232938" stroke="#475166" />
          <rect x="438" y="218" width="52" height="46" rx="3" fill="#8c7558" />
          <text x="464" y="245" textAnchor="middle" fill="#261d14" fontSize="10" fontWeight="700">杂物箱</text>
        </g>
      )}

      {/* 柔光灯箱光束 + 灯头 */}
      <g transform={`translate(${lampX.toFixed(1)}, ${lampY.toFixed(1)}) rotate(${lampRot.toFixed(1)})`}>
        <polygon points="-24,10 24,10 92,235 -92,235" fill="url(#sphLightBeam)" />
        <rect x="-26" y="-12" width="52" height="18" rx="5" fill="#18202c" stroke="#5b6a82" strokeWidth="1.5" />
        <rect x="-21" y="4" width="42" height="6" rx="2" fill="#fff5d1" />
      </g>

      {/* 无影台桌面 + 样品主体（根据构图模式缩放） */}
      <g transform={`translate(270, 218) scale(${zoomScale}) translate(-270, -218)`}>
        <ellipse cx="270" cy="284" rx="145" ry="22" fill="#232a36" stroke="#3c4658" strokeWidth="1.5" />
        {/* 随灯位移动拉长的动态投影 */}
        <ellipse
          cx={270 + shadowShiftX}
          cy="280"
          rx={78 + sideMag * 28}
          ry="13"
          fill="#060910"
          opacity={0.44 + sideMag * 0.25}
          transform={`skewX(${shadowSkew.toFixed(1)})`}
        />

        {/* 三组不同织物样品的原创矢量造型 */}
        <g>
          {shot.id === 'collar' && (
            <g>
              {/* 亚麻西装翻领特写 */}
              <path d="M180 142 Q270 124 360 142 L374 276 Q270 288 166 276 Z" fill={base} stroke={dark} strokeWidth="2" />
              <path d="M180 142 Q270 124 360 142 L374 276 Q270 288 166 276 Z" fill="url(#sphWeaveA)" />
              <path d="M180 142 Q270 124 360 142 L374 276 Q270 288 166 276 Z" fill="url(#sphWeaveB)" />
              {/* 翻领折痕结构 */}
              <path d="M214 138 L270 222 L326 138 L302 135 L270 188 L238 135 Z" fill={dark} opacity="0.52" />
              <path d="M214 138 L254 202 L236 226 L192 162 Z" fill={hi} opacity={0.22 + sideMag * 0.25} />
              <path d="M326 138 L286 202 L304 226 L348 162 Z" fill={dark} opacity={0.22 + sideMag * 0.25} />
              <path d="M214 138 L270 222 L326 138" fill="none" stroke="#efe6f5" strokeOpacity={0.25 + weaveOpacity * 0.55} strokeWidth="2" strokeDasharray="5 4" />
              <path d="M180 142 Q270 124 360 142 L374 276 Q270 288 166 276 Z" fill="url(#sphSideShade)" />
            </g>
          )}

          {shot.id === 'stitch' && (
            <g>
              {/* 精纺大衣走线与哑光铜扣 */}
              <rect x="172" y="138" width="196" height="140" rx="14" fill={base} stroke={dark} strokeWidth="2" />
              <rect x="172" y="138" width="196" height="140" rx="14" fill="url(#sphWeaveA)" />
              <rect x="172" y="138" width="196" height="140" rx="14" fill="url(#sphWeaveB)" />
              {/* 口袋边缘与手工明线针脚 */}
              <rect x="202" y="170" width="136" height="84" rx="8" fill={dark} opacity="0.34" />
              <rect x="208" y="176" width="124" height="72" rx="6" fill="none" stroke="#d5e5f7" strokeWidth="2.2" strokeDasharray="7 5" strokeOpacity={0.22 + weaveOpacity * 0.72} />
              {/* 哑光铜扣 + 侧光高光月牙 */}
              <circle cx={270 - sideDir * 3} cy="213" r="22" fill="#0d131e" opacity={0.3 + sideMag * 0.35} />
              <circle cx="270" cy="210" r="21" fill="#a88352" stroke="#634827" strokeWidth="2.5" />
              <circle cx="270" cy="210" r="15" fill="none" stroke="#ebd1a6" strokeOpacity={0.25 + weaveOpacity * 0.6} strokeWidth="1.8" />
              <circle cx="264" cy="205" r="2.6" fill="#3a2815" />
              <circle cx="276" cy="205" r="2.6" fill="#3a2815" />
              <circle cx="264" cy="215" r="2.6" fill="#3a2815" />
              <circle cx="276" cy="215" r="2.6" fill="#3a2815" />
              <rect x="172" y="138" width="196" height="140" rx="14" fill="url(#sphSideShade)" />
            </g>
          )}

          {shot.id === 'drape' && (
            <g>
              {/* 粗花呢百褶垂感下摆 */}
              <path d="M188 136 L352 136 L378 278 Q270 290 162 278 Z" fill={base} stroke={dark} strokeWidth="2" />
              <path d="M188 136 L352 136 L378 278 Q270 290 162 278 Z" fill="url(#sphWeaveA)" />
              <path d="M188 136 L352 136 L378 278 Q270 290 162 278 Z" fill="url(#sphWeaveB)" />
              {/* 三道立体褶皱：受侧光强弱影响极其明显 */}
              {[216, 270, 324].map((x, idx) => (
                <g key={x}>
                  <path
                    d={`M${x} 138 L${x + (idx - 1) * 14} 282`}
                    stroke="#0d0906"
                    strokeWidth={8 + sideMag * 8}
                    strokeOpacity={0.14 + weaveOpacity * 0.45}
                  />
                  <path
                    d={`M${x - sideDir * 7} 138 L${x + (idx - 1) * 14 - sideDir * 7} 282`}
                    stroke={hi}
                    strokeWidth="6"
                    strokeOpacity={0.1 + weaveOpacity * 0.48}
                  />
                </g>
              ))}
              <path d="M188 136 L352 136 L378 278 Q270 290 162 278 Z" fill="url(#sphSideShade)" />
            </g>
          )}
        </g>
      </g>

      {/* 曝光过曝泛白 / 欠曝压暗层 */}
      {overWash > 0 && <rect width="540" height="330" fill="#ffffff" opacity={overWash} />}
      {underDark > 0 && <rect width="540" height="330" fill="#05080f" opacity={underDark} />}

      {/* 错选滤镜时的色彩失真蒙版 */}
      {mode === 'heavy_filter' && (
        <g>
          <rect width="540" height="330" fill="url(#sphBadFilter)" />
          <circle cx="150" cy="110" r="68" fill="#ff9cf0" opacity="0.24" />
          <circle cx="400" cy="230" r="82" fill="#78fff6" opacity="0.2" />
        </g>
      )}
    </svg>
  )
}

export default function StepLight({ scene, finish, reduced }) {
  const step = scene?.step || {}
  const stepChoices = step.choices || ['同一背景下的侧光特写', '大面积滤镜覆盖商品']

  const [shotIdx, setShotIdx] = useState(0)
  const [mode, setMode] = useState('wide') // 初始先设为远景，鼓励玩家主动切换构图
  const [angle, setAngle] = useState(SAMPLE_SHOTS[0].initAngle)
  const [expo, setExpo] = useState(SAMPLE_SHOTS[0].initExpo)
  const [captured, setCaptured] = useState([]) // 已拍合格样片
  const [flash, setFlash] = useState(false)
  const [shotNotice, setShotNotice] = useState('')
  const prevPassRef = useRef(false)

  const currentShot = SAMPLE_SHOTS[Math.min(shotIdx, SAMPLE_SHOTS.length - 1)]
  const allDone = captured.length >= SAMPLE_SHOTS.length
  const evalRes = evaluateShot({ angle, expo, mode })

  // 刚调进合焦达标区间时，给一声清脆相机对焦「嘀嘀」
  useEffect(() => {
    if (evalRes.pass && !prevPassRef.current && !allDone) {
      playFocus()
    }
    prevPassRef.current = evalRes.pass
  }, [evalRes.pass, allDone])

  function clampAngle(v) {
    return Math.max(-70, Math.min(70, Math.round(v)))
  }
  function clampExpo(v) {
    return Math.max(0, Math.min(100, Math.round(v)))
  }

  function changeMode(nextMode) {
    if (allDone) return
    setMode(nextMode)
    setShotNotice('')
    if (nextMode === 'heavy_filter') playErr()
    else playTap()
  }

  function takeShot() {
    if (allDone) return
    playShutter()
    if (!reduced) {
      setFlash(true)
      setTimeout(() => setFlash(false), 210)
    }

    if (!evalRes.pass) {
      playErr()
      setShotNotice('废片点评：' + evalRes.hint)
      return
    }

    // 拍出合格样片！
    const shotRecord = {
      ...currentShot,
      angle,
      expo,
      textureScore: evalRes.textureScore,
    }
    const nextList = [...captured, shotRecord]
    setCaptured(nextList)
    setShotNotice(`✓ 已收录「${currentShot.name}」（织纹清晰度 ${evalRes.textureScore}%）`)
    playCheck()

    if (nextList.length < SAMPLE_SHOTS.length) {
      const nextShot = SAMPLE_SHOTS[nextList.length]
      setShotIdx(nextList.length)
      setAngle(nextShot.initAngle)
      setExpo(nextShot.initExpo)
      prevPassRef.current = false
    }
  }

  function confirmFinish() {
    playCheck()
    finish({
      title: '3 组侧光样片验收通过',
      note: '同一背景下的侧光特写织纹清晰，店长已确认可进入批量拍摄与选片。',
    })
  }

  const angleText = (angle < 0 ? '左 ' : angle > 0 ? '右 ' : '正面 ') + Math.abs(angle) + '°'
  // 将原题两个选项精准映射到对应按钮文案
  const modeButtons = SHOT_MODES.map(m => ({
    ...m,
    label: m.choiceIdx >= 0 && stepChoices[m.choiceIdx] ? stepChoices[m.choiceIdx] : m.label,
  }))

  return (
    <div className="sph-wrap sph-split">
      {/* 左侧/上方：实时取景器 + 胶片槽 */}
      <section className="sph-visual sph-viewfinder-wrap" aria-label="相机取景器与影棚预览">
        <div className="sph-vf-stage">
          <FabricArtwork
            shot={currentShot}
            angle={angle}
            expo={expo}
            mode={mode}
            textureScore={evalRes.textureScore}
          />
          {/* 取景器三分线与对焦 HUD 叠加层 */}
          <div className="sph-vf-hud" aria-hidden="true">
            <div className="sph-vf-grid" />
            <div className="sph-vf-top">
              <span className="sph-vf-pill">样片 {Math.min(captured.length + 1, SAMPLE_SHOTS.length)} / {SAMPLE_SHOTS.length}</span>
              <span className="sph-vf-pill">灯位 {angleText}</span>
              <span className="sph-vf-pill">EV {expo}</span>
            </div>
            <div className="sph-vf-focus" data-ok={evalRes.pass || undefined}>
              <span>{evalRes.pass ? 'AF-S 合焦' : evalRes.modeOk ? '调灯 / 曝光' : '切特写构图'}</span>
            </div>
            <div className="sph-vf-meter">
              <small>织物纹理清晰度</small>
              <div className="sph-meter-bar">
                <i style={{ width: evalRes.textureScore + '%' }} data-ok={evalRes.pass || undefined} />
              </div>
              <b>{evalRes.textureScore}%</b>
            </div>
          </div>
          {flash && <div className="sph-flash" />}
        </div>

        {/* 底部 3 连拍立得样片槽 */}
        <div className="sph-filmstrip" aria-label="已拍验收样片">
          {SAMPLE_SHOTS.map((s, idx) => {
            const done = captured[idx]
            const active = !allDone && idx === shotIdx
            return (
              <div key={s.id} className="sph-film-slot" data-done={!!done || undefined} data-active={active || undefined}>
                <div className="sph-film-thumb" style={{ background: done ? s.palette[0] : undefined }}>
                  {done ? <span className="sph-film-ok">✓ {done.textureScore}%</span> : <span>0{idx + 1}</span>}
                </div>
                <small>{s.fabric}</small>
              </div>
            )
          })}
        </div>
      </section>

      {/* 右侧/下方：摄影师控制台 */}
      <section className="sph-panel">
        <div className="sph-shot-head">
          <h3>{allDone ? '全部 3 组验收样片拍摄完毕' : currentShot.name}</h3>
          <p className="sph-sub">
            {allDone
              ? '店长核对 3 组样片：同一背景下的侧光特写纹理立体、色准稳定，可以验收通过！'
              : currentShot.tip}
          </p>
        </div>

        {!allDone ? (
          <div className="sph-block">
            {/* 1. 构图与样片方案（保留原题选择判断） */}
            <div className="sph-ctrl-group">
              <div className="sph-ctrl-label">
                <b>① 构图与样片方案</b>
                <span data-ok={evalRes.modeOk || undefined}>{evalRes.modeOk ? '✓ 便于验收' : '选纯净侧光特写'}</span>
              </div>
              <div className="sph-mode-row">
                {modeButtons.map(m => (
                  <button
                    key={m.id}
                    type="button"
                    className="sph-mode-btn"
                    data-on={mode === m.id || undefined}
                    data-bad={mode === m.id && !m.ok ? true : undefined}
                    aria-pressed={mode === m.id}
                    onClick={() => changeMode(m.id)}
                  >
                    <b>{m.label}</b>
                    <small>{m.desc}</small>
                  </button>
                ))}
              </div>
            </div>

            {/* 2. 侧光灯位滑杆（复用 rules.js: 28–60°） */}
            <div className="sph-ctrl-group">
              <div className="sph-ctrl-label">
                <b>② 柔光灯角度（目标左/右 {light.side[0]}°–{light.side[1]}°）</b>
                <span data-ok={!evalRes.side || undefined}>{angleText} · {evalRes.side || '✓ 侧光立体'}</span>
              </div>
              <div className="sph-slider-row">
                <button type="button" className="sph-step-btn" onClick={() => { playTap(); setAngle(a => clampAngle(a - 10)) }} aria-label="灯光向左移10度">−10</button>
                <input
                  type="range" min={-70} max={70} step={1} value={angle}
                  aria-label="灯光角度"
                  onChange={e => setAngle(e.currentTarget.valueAsNumber)}
                />
                <button type="button" className="sph-step-btn" onClick={() => { playTap(); setAngle(a => clampAngle(a + 10)) }} aria-label="灯光向右移10度">+10</button>
              </div>
            </div>

            {/* 3. 曝光滑杆（复用 rules.js: 35–68） */}
            <div className="sph-ctrl-group">
              <div className="sph-ctrl-label">
                <b>③ 相机曝光（目标 {light.exposure[0]}–{light.exposure[1]}）</b>
                <span data-ok={!evalRes.exposure || undefined}>{expo} · {evalRes.exposure || '✓ 曝光适中'}</span>
              </div>
              <div className="sph-slider-row">
                <button type="button" className="sph-step-btn" onClick={() => { playTap(); setExpo(v => clampExpo(v - 6)) }} aria-label="降低曝光">−6</button>
                <input
                  type="range" min={0} max={100} step={1} value={expo}
                  aria-label="相机曝光"
                  onChange={e => setExpo(e.currentTarget.valueAsNumber)}
                />
                <button type="button" className="sph-step-btn" onClick={() => { playTap(); setExpo(v => clampExpo(v + 6)) }} aria-label="增加曝光">+6</button>
              </div>
            </div>

            {/* 诊断提示 + 实体快门 */}
            <div className="sph-status" data-kind={shotNotice.startsWith('废片') ? 'err' : evalRes.pass ? 'ok' : 'info'}>
              {shotNotice || evalRes.hint}
            </div>

            <button
              type="button"
              className="sph-shutter-btn"
              data-ready={evalRes.pass || undefined}
              onClick={takeShot}
            >
              <span className="sph-shutter-dot" aria-hidden="true" />
              <span>{evalRes.pass ? `按快门拍下样片 (${captured.length + 1}/3)` : '试拍检测（未达标也可看点评）'}</span>
            </button>
          </div>
        ) : (
          <div className="sph-block">
            <div className="sph-summary-card">
              {captured.map((c, i) => (
                <div key={c.id}>
                  <span>样片 0{i + 1} · {c.fabric}</span>
                  <b className="sph-ok-txt">清晰度 {c.textureScore}%</b>
                </div>
              ))}
            </div>
            <button type="button" className="sph-btn-primary" onClick={confirmFinish}>
              ✓ 确认样片验收通过，同步入库
            </button>
          </div>
        )}
      </section>
    </div>
  )
}
