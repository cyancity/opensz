import React from 'react'
import {stops} from './route.js'

// Three miniature relief prints. The colours record the chosen medium,
// never pixels from the scene. The reverse of the ticket stays blank.
function Print({i,mark}){
  return <svg viewBox="0 0 100 68" aria-hidden="true" className="nr-print">
    <rect width="100" height="68" rx="5" fill={!mark?'#d8d6c6':mark==='p'?'#89d6cb':'#ffc397'}/>
    <circle cx="76" cy="18" r="10" fill="#fffae7"/>
    <path fill="currentColor" opacity=".29" d="M0 54V22h9v9h8V19h12v22h25V28h10v16h17V31h12v-6h7v29Z"/>
    {i===0?<g>
      <path fill="currentColor" d="M0 54V36l18-9 7 4 25-16 25 16 7-4 18 9v18H0Z"/>
      <path fill="#fff4d5" d="M18 53V37l32-18 32 18v16z"/>
      <path fill="currentColor" d="M24 52V38l26-12 26 12v14z"/>
      <path stroke="#fff4d5" strokeWidth="2" d="M31 39h38M37 38v12m8 0V38m10 0v12m8 0V38"/>
      <path stroke="currentColor" strokeWidth="2.5" d="M17 57h66M12 61h76M6 65h88"/>
    </g>:i===1?<g>
      <path fill="currentColor" d="M0 31Q50 3 100 31v26H0z"/>
      <path fill="#fdf2db" d="M6 55V35Q49 14 94 35v20Z"/>
      <path fill="currentColor" d="M13 55V39Q50 24 87 39v16Z"/>
      <path stroke="#fdf2db" strokeWidth="2" d="M24 42v13m9-16v16m9-18v18m16-18v18m9-16v16m9-13v13"/>
      <path stroke="currentColor" strokeWidth="2" d="M3 62h24m4 0h32m4 0h30"/>
    </g>:<g fill="currentColor">
      <path d="M0 41h55v6H0zm6 6h4v16H6zm39 0h4v16h-4zM69 31h4v32h-4zM0 62h95v2H0Z"/>
      <rect x="39" y="12" rx="2" width="57" height="23"/>
      <path stroke="#fff7da" strokeWidth="2" d="M45 21h24m-24 5h16"/>
      <text x="75" y="30" fill="#fff7da" fontSize="18" fontWeight="900">D</text>
    </g>}
  </svg>
}

function Seal(){
  return <svg className="nr-seal" viewBox="-42 -42 84 84" aria-label="福田散场纪念章" role="img">
    <g fill="none" stroke="currentColor">
      <circle r="39" strokeWidth="2.6"/><circle r="35" strokeDasharray="2 2"/>
      {[0,72,144,216,288].map(a=><path key={a} transform={'rotate('+a+')'}
        d="M0 -3Q-13 -12 -6 -21Q-2 -25 0 -20Q4 -26 8 -19Q10 -12 0 -3Z" strokeWidth="1.6"/>)}
    </g>
    <path fill="#fff3d6" d="M-39 6h78v18h-78z"/>
    <text textAnchor="middle" fill="currentColor" y="20" fontWeight="900" fontSize="13">福田 · 散场</text>
  </svg>
}

export default function Ticket({marks='',sealed=false}){
  return <figure className="nr-ticket" aria-label="福田散场路书">
    <figcaption><span>深圳　/　福田</span><b>{sealed?'留念':'草稿'}　{marks.length} / 3</b></figcaption>
    <div className="nr-strip">{stops.map((stop,i)=>
      <div key={stop.subject}>
        <Print i={i} mark={marks[i]}/>
        <strong>{stop.subject}</strong>
        <small>{marks[i]==='p'?'取景 ✓':marks[i]==='t'?'文字 ✓':'0'+(i+1)}</small>
      </div>)}</div>
    <ol>{stops.map((stop,i)=><li key={stop.name} data-lit={!!marks[i]}>{marks[i]?stop.memo:stop.name}</li>)}</ol>
    <div className="nr-stub">
      <div><small>OPEN SZ　/　散场手记</small><strong>{sealed?'D 口见，别着急。':'会展散场最后一班车'}</strong>
        <small>游戏街景纪念 · 非乘车凭证</small></div>
      {sealed?<Seal/>:<span aria-hidden="true"/>}
    </div>
  </figure>
}
