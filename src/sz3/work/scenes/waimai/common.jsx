import {useState} from 'react'
import './waimai.css'

// 取餐和送达共用单号，不依赖可能因暂停而顺延的截止时间。
export function ticket(order){
  let seed=order.limitSec+order.reward
  for(const c of order.name)seed=(seed*31+c.charCodeAt(0))>>>0
  const number=110+seed%779
  const floor=6+(seed>>4&15)
  const outdoor=/南广场|公园/.test(order.name)
  const zone=['东侧','南侧','西侧'][seed%3]
  const room=outdoor?String(10+seed%20):String(floor*100+1+seed%8)
  const pin=String(1000+seed%9000)
  const photo=!outdoor&&!!(seed&2)
  return {number,floor,outdoor,zone,room,pin,photo,seed}
}

let audio
function chime(type){
  try{
    const Context=window.AudioContext||window.webkitAudioContext
    if(!Context)return
    audio??=new Context()
    if(audio.state==='suspended')audio.resume().catch(()=>{})
    const notes={bad:[245,165],ok:[660,880],bell:[988,784],tap:[520],done:[523,659,784,1047]}
    const duration=type==='bell' ? .32 : .105
    notes[type].forEach((hz,i)=>{
      const oscillator=audio.createOscillator(), gain=audio.createGain(), t=audio.currentTime+i*duration
      oscillator.frequency.value=hz
      gain.gain.setValueAtTime(0,t)
      gain.gain.linearRampToValueAtTime(.035,t+.008)
      gain.gain.exponentialRampToValueAtTime(.0001,t+duration*1.6)
      oscillator.connect(gain).connect(audio.destination)
      oscillator.start(t)
      oscillator.stop(t+duration*1.7)
    })
  }catch{/* 无音频设备时仍可操作 */}
}

export function useSteps(){
  const [step,setStep]=useState(0)
  const [errors,setErrors]=useState(0)
  const [feedback,setFeedback]=useState(null)
  function tell(text,type='ok'){
    chime(type)
    if(type==='bad')setErrors(n=>n+1)
    setFeedback(prev=>({text,bad:type==='bad',id:(prev?.id||0)+1}))
  }
  function next(text,type){
    tell(text,type)
    setStep(n=>n+1)
  }
  return {step,errors,feedback,tell,next}
}

export function Desk({scene,reduced,art,steps,step,feedback,title,hint,children}){
  const {name,reward}=scene.order
  return <div className="wm-desk" data-still={reduced||undefined}>
    <div className="wm-view">
      {art}
      <div className="wm-route"><b>#{ticket(scene.order).number}　{name}</b><span>配送费 ¥{reward}</span></div>
    </div>
    <div className="wm-controls">
      <div className="wm-steps">{steps.map((text,i)=>
        <span key={text} data-state={step>i?'done':step===i?'now':''}>{i<step?'✓':i+1} {text}</span>)}</div>
      <h2>{title}</h2>
      <div className="wm-note">{hint}</div>
      <div className="wm-status" role="status">{feedback&&
        <span key={feedback.id} data-error={feedback.bad}>{feedback.bad?'! ':'✓ '}{feedback.text}</span>}</div>
      {children}
    </div>
  </div>
}

export function Card({art,reduced,title,caption}){
  return <div className="wm-card" data-still={reduced||undefined}>
    {art}<div><h2>{title}</h2><p>{caption}</p></div>
  </div>
}

export function Bag({x,y,scale=1,number,sealed=true}){
  return <g transform={`translate(${x} ${y}) scale(${scale})`} stroke="#54362e" strokeWidth="4" strokeLinejoin="round">
    <path d="M35 10v-21a25 25 0 0 1 50 0v21" strokeWidth="8" fill="none"/>
    <path d="M0 0h120l10 132H-10Z" fill="#ffda81"/>
    <path d="M99 0h21l10 132h-25Z" fill="#e6984d"/>
    <path d="M0 0h120l-3 14H2Z" fill={sealed?'#da5432':'#925237'}/>
    {sealed&&<path d="M35 -3h30v39L50 31l-15 5Z" fill="#f95838"/>}
    <circle cx="49" cy="77" r="32" fill="#fff6db" stroke="none"/>
    <text x="49" y="85" fontSize="24" fill="#9d3e24" stroke="none" fontWeight="900" textAnchor="middle">{number}</text>
    <path d="M4 119h79" stroke="#e6984d"/>
  </g>
}

export function Street({number,moving=false,loaded=true}){
  return <svg viewBox="0 0 600 440" aria-hidden="true">
    <rect width="600" height="440" fill="#ffc786"/>
    <circle cx="432" cy="107" r="68" fill="#fff1bb"/>
    <path d="M0 230V87h65v75h42V90h42v70h40L225 7l29 174h31V65h60v82h23V88h29v115h88v-88h61V62h54v210H0Z" fill="#d9886e"/>
    <path d="M0 192h85v-68h44v90h59v-46h100v31h33V93h48v76h54v43h97V98h80v190H0Z" fill="#637b80"/>
    {[0,1,2,3].map(i=><path key={i} d={`M331 ${106+i*15}h28M530 ${110+i*22}h62M96 ${134+i*18}h24`} stroke="#ffdf96" strokeWidth="6" strokeDasharray="8 5"/>)}
    <path d="M0 264q28-87 93-28 63-75 120 17 49-44 87-8 76-75 110-3 88-57 119-8 39-47 71-31v107H0Z" fill="#267067"/>
    <path fill="#364958" d="M0 285h600v155H0z"/>
    <path d="M0 288h600M0 302h600" stroke="#a9bec0" strokeWidth="7"/>
    <path d="M0 419h600" stroke="#ffe5a7" strokeWidth="6" strokeDasharray="95 42"/>
    <g className={moving?'wm-arrive':''} stroke="#212d3a" strokeWidth="7" strokeLinejoin="round" strokeLinecap="round">
      <ellipse cx="307" cy="391" rx="224" ry="12" fill="#202f40" stroke="none"/>
      {[177,428].map(x=><g key={x}><circle cx={x} cy="337" r="55" fill="#263442"/><circle cx={x} cy="337" r="34" fill="#b9ced1"/><circle cx={x} cy="337" r="14" fill="#687a85"/></g>)}
      <path d="M374 145l55 193M376 150l31-84" fill="none" strokeWidth="13"/>
      <ellipse cx="416" cy="64" rx="25" ry="15" fill="#9fd8d5"/>
      <path d="M114 318q-6-72 62-73h70l39 77h68q44-20 13-123l44-6q54 126-39 155H225l-16-29Z" fill="#f9a932"/>
      <path d="M173 282h56M384 282q47-26 95 7" stroke="#ffe69a" strokeWidth="13" fill="none"/>
      <rect x="134" y="215" width="137" height="38" rx="19" fill="#4c4754"/>
      <path d="M352 139h63l10 64h-72Z" fill="#ffb62c"/>
      <ellipse cx="424" cy="170" rx="15" ry="27" fill="#fff8cb"/>
      <path d="M374 146l-79 7" strokeWidth="17"/>
      <path d="M360 170h-18v13q0 20-17 12" fill="none"/>
      <rect x="53" y="122" width="118" height="111" rx="11" fill="#14817e"/>
      <path d="M52 144h117M82 187h58" stroke="#ffdf88" strokeWidth="11"/>
      {loaded&&<Bag x={300} y={215} scale={.7} number={number}/>}
    </g>
  </svg>
}

