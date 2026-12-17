import React,{memo,useId,useMemo} from 'react'
import {caption,waveform} from './score.js'

// Original linework of the cantilever and staggered towers across Shennan.
// These are decorative shapes. Scene position is checked against the pavement.
const Skyline=memo(function Skyline({evening}) {
  const uid = useId().replace(/[^a-z0-9]/gi,'')
  const paint = key => 'url(#'+uid+key+')'
  return <svg viewBox="0 0 460 116" preserveAspectRatio="xMidYMax slice" aria-hidden="true">
    <defs>
      <linearGradient id={uid+'sky'} x2="0%" y2="100%">
        <stop stopColor={evening?'#314968':'#31748c'}/>
        <stop offset=".63" stopColor={evening?'#d69792':'#90c0c0'}/>
        <stop offset="1" stopColor={evening?'#ffc487':'#ffcc97'}/>
      </linearGradient>
      <pattern id={uid+'grid'} width="4" height="5" patternUnits="userSpaceOnUse">
        <path d="M0 5V0h4" fill="none" stroke="#95d4d7" strokeWidth=".6"/>
      </pattern>
      <pattern id={uid+'windows'} width="16" height="12" patternUnits="userSpaceOnUse">
        <path d="M4 2h3M10 8h4" stroke="#f9d4a5" strokeWidth="1"/>
      </pattern>
      <linearGradient id={uid+'glass'} x2="95%" y2="24%">
        <stop stopColor="#356377"/>
        <stop offset=".7" stopColor="#214457"/>
        <stop offset="1" stopColor="#437588"/>
      </linearGradient>
    </defs>
    <path fill={paint('sky')} d="M0 0h460v116H0z"/>
    <circle cx="316" cy="67" r="32" fill="#ffe5b7"/>
    <path d="M250 40h109m-44-5h69M31 61h95m137 21h133" stroke="#fff1d5" opacity=".46" strokeLinecap="round"/>
    <path fill="#41687d" opacity=".65" d="M0 62h34v18h7V49h16v39h29V36h24v47h22v-9h105v4h12V60h20v33h11v-9h17v14h46V78h25v6h12V48h18v31h29V53h15v24h18v39H0z"/>
    <path fill={paint('glass')} d="M126 8l42 4v92h-42z"/>
    <path fill={paint('grid')} d="M126 8l42 4v92h-42z"/>
    <path fill="#132e47" d="M168 12l12-4v96h-12zM95 76l115-1-13 9-89 1z"/>
    <path fill="#1d4054" d="M95 59l115 1v15L95 76z"/>
    <path d="M95 75h114M95 61l114 1" stroke="#ecab82"/>
    <path stroke="#6398a0" d="M96 73h111M96 70h111M96 67h111M96 64h111"/>
    <path d="M190 84l8-7m-13 7l8-7m-13 7l8-7m-13 7l8-7" stroke="#ea9874"/>
    <g fill={paint('glass')}>
      <path d="M215 9h26v29h-26zM209 41h30v25h-30zM216 69h26v33h-26z"/>
      <path d="M39 74h27v24H39zM372 67h38v36h-38zM339 82h26v19h-26z"/>
    </g>
    <path d="M214 38h24v3h-24zM217 66h20v3h-20z" fill="#0d283d"/>
    <path d="M215 17h26m-26 8h26m-26 7h26m-32 14h30m-30 8h30m-30 7h30m-23 13h26m-26 8h26m-26 7h26" stroke="#7eafb7"/>
    <path d="M372 67h38v36h-38zM216 69h26v33h-26zM39 74h27v24H39z" fill={paint('windows')}/>
    <g fill="#0d3042">
      <path d="M0 93l63 3 55 6 80-3 96-1 102 3 64-6v21H0z"/>
      <path d="M260 88h79v3h-79zm4 3h2v12h-2zm68 0h2v12h-2zm-53 1h3v10h-3z"/>
      {[18,76,117,191,253,350,417,443].map((x,i)=><g key={x} transform={'translate('+x+' '+(82-i%3*4)+')'}>
        <path d="M0 0l-1 23h2zM0 1q-9-10-16 1 6-5 13-1-7 0-8 8Q-5 2 0 2q7 1 10 7 0-6-6-9 5-4 13 0Q10-9 0 1M0 0Q1-10-7-9z"/>
      </g>)}
    </g>
    <path d="M24 106h139m31 0h18m100 2h100" stroke="#63b7bf" opacity=".62"/>
    <path d="M96 109h103m6 0h8m-182-6h61m234 2h44" stroke="#ffb494" strokeLinecap="round"/>
  </svg>
})

const Bars=memo(function Bars({plan}) {
  const lines = useMemo(()=>{
    const bins = waveform(plan)
    let a='',b='',gap=''
    for (const [i,{city,tree}] of bins.entries()) {
      const x = ((i+.5)*480/bins.length).toFixed(2)
      const h = Math.min(26,Math.round(26*Math.sqrt(city/.115)))
      const k = Math.min(25,Math.round(24*Math.sqrt(tree/.051)))
      if (city) a+='M'+x+' 29v-'+h+'M'+x+' 33v'+Math.round(h*.46)
      if (tree) b+='M'+x+' 33v'+k+'M'+x+' 29v-'+(city?1:Math.round(k*.34))
      if (!city && !tree) gap+='M'+x+' 30v2'
    }
    return [a,b,gap]
  },[plan])
  return <svg viewBox="0 0 480 62" preserveAspectRatio="none" aria-hidden="true" strokeWidth={plan.duration>8?2.8:4.45} strokeLinecap="round">
    <path d={lines[0]} stroke="var(--mix-city)"/>
    <path d={lines[1]} stroke="var(--mix-bird)"/>
    <path d={lines[2]} stroke="#cbe9ff88" strokeWidth="1.5"/>
  </svg>
})

export default function WaveCard({plan,deck,draft,cover=false}) {
  const {phase,time,mode,toggle} = deck
  const editing = draft.stage === 'cut'
  const running = phase === 'playing', pending = phase === 'loading'
  const at = phase === 'idle' ? null : time
  const finished = phase === 'done'
  const control = pending?'取消载入':running?'暂停':phase==='paused'?'继续试听':finished?'再听一遍':'试听'
  const text = pending ? '准备波形…' : finished ? '播放完成' : phase==='paused'?'已暂停':
    running ? caption(plan,time) : cover?'深南大道 · 站亭旁':editing?'移动剪口，留住车尾声':'橙色车流 · 青色鸟鸣'
  return <div className="soundwalk-print" data-play={phase}>
    <div className="soundwalk-sky">
      <Skyline evening={draft.stage==='finish' && draft.ending==='echo'}/>
      <span>福田站<span> SHENNAN AVE.</span></span>
    </div>
    <div className="soundwalk-tape">
      <Bars plan={plan}/>
      {editing&&<i className="soundwalk-cut" style={{left:100*draft.cut/10/plan.duration+'%'}}/>}
      {at!==null && <i className="soundwalk-head" style={{left:100*at/plan.duration+'%'}}/>}
    </div>
    <div className="soundwalk-play">
      <button type="button" data-sw-action="play" onClick={toggle} aria-label={control}>
        <svg viewBox="0 0 20 20" width="16" height="16" fill="currentColor" aria-hidden="true">
          <path d={running||pending?'M4 3h4v14H4zm8 0h4v14h-4z':'M5 2l13 8-13 8z'}/>
        </svg>{control}
      </button>
      <span role="status">{text}</span>
      <time>{(at??plan.duration).toFixed(1)} 秒</time>
    </div>
    {(mode==='muted'||mode==='visual')&&<small>{mode==='muted'?'已静音':'声音暂不可用'} · 可用波形与字幕完成</small>}
  </div>
}
