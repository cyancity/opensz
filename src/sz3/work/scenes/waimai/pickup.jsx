import {useState} from 'react'
import {Bag,Card,Desk,Street,ticket,useSteps} from './common.jsx'

export const meta={title:'外卖取餐',place:'外卖驿站',introMs:2500,outroMs:1400}
const menu=['叉烧饭','鸡腿饭','例汤','冻柠茶','蛋挞','菠萝包']
const steps=['对单','装袋','封签','挂车']

function Food({id}){
  return <svg viewBox="0 0 100 76" aria-hidden="true" stroke="#532f25" strokeWidth="3.5" strokeLinejoin="round">
    <ellipse cx="50" cy="67" rx="41" ry="6" fill="#804326" opacity=".18" stroke="none"/>
    {id<3?<g>
      <path d="M6 33q8 36 44 36t44-36" fill={id===2?'#f79454':'#86d6c6'}/>
      <ellipse cx="50" cy="33" rx="44" ry="18" fill={id===2?'#ffce69':'#fff8dc'}/>
      <path d="M17 31q5-17 17-5t-5 12Z" fill="#6eaa44"/>
      {id===0?[0,1,2].map(i=><rect key={i} x={33+i*14} y="9" width="16" height="33" rx="7" transform="rotate(19 50 30)" fill="#dd6043"/>):
        id===1?<g><path d="M60 25L83 9" strokeWidth="9"/><path d="M60 25L83 9" stroke="#fff3ce" strokeWidth="4"/><path d="M31 33C32 9 69 6 69 23S29 57 31 33Z" fill="#e8923c"/></g>:
        <g><path d="M44 24l14 2-3 11-14-2Z" fill="#fff2b6"/><path d="M44 17q-9-5 0-14m14 14q-9-5 0-14" fill="none" stroke="#f59651"/></g>}
    </g>:id===3?<g><path d="M57 23L68 2" strokeWidth="6"/><path d="M24 19h53l-7 48H30Z" fill="#cf6934"/><circle cx="47" cy="41" r="15" fill="#ffdf57"/><path d="M19 17h62v8H19z" fill="#f9f6df"/></g>:
      id===4?<g><path d="M12 31l12 28q28 10 52 0l12-28Z" fill="#ed9043"/><ellipse cx="50" cy="31" rx="38" ry="22" fill="#ffce6c"/><ellipse cx="50" cy="31" rx="27" ry="14" fill="#ffeb88"/></g>:
      <g><path d="M8 45C8 0 92 0 92 45Q90 65 50 65T8 45Z" fill="#ffbd53"/><path d="M13 31l40 29m-23-44 52 38M54 13l35 26M16 51l47-36M33 61l51-35M60 62l29-21" stroke="#b8642d" fill="none"/></g>}
  </svg>
}

function Counter({number,intro,packed=[],seal=0}){
  return <svg viewBox="0 0 600 440" aria-hidden="true">
    <rect width="600" height="440" fill="#1e6966"/>
    <path d="M0 95h600M0 145h600M0 195h600M0 245h600M0 295h600" stroke="#43817b" strokeWidth="3"/>
    <path d="M0 55h600v43H0Z" fill="#154e53"/>
    <g fill="#fff2ce" stroke="#422f30" strokeWidth="5">
      <path d="M0 170h140l-12 21H0Zm0-20h140l-12 20H0Zm0-20h140l-12 20H0Z"/>
      <path d="M0 191h164v13H0Z" fill="#bf774c"/>
      <path d="M117 298q0-109 94-110 86-6 101 110" fill="#fff1cf"/>
      <path d="M156 297l10-95h16v26h53v-26h16l9 95Z" fill="#ed5935"/>
      <rect x="154" y="98" width="112" height="109" rx="48" fill="#ffbe85"/>
      <path d="M154 147q-26-9-10-32t43-15q28-36 55 0 66-10 24 48Z"/>
      <path d="M187 167l8-4m31 0 8 4M201 182q12 10 21 0" fill="none" strokeLinecap="round"/>
      <path d="M301 298q5-54 36-49t22 46" fill="#ffbe85"/>
    </g>
    <path d="M0 286h600v154H0Z" fill="#ebb77b"/>
    <path d="M0 290h600M0 406h600" stroke="#814932" strokeWidth="9"/>
    <path d="M0 427h600" stroke="#a86240" strokeWidth="31"/>
    <ellipse cx="433" cy="372" rx="127" ry="17" fill="#874a30" opacity=".35"/>
    {seal===0&&packed.map((id,i)=><g key={id} transform={`translate(${346+i*47} 143) scale(.87)`}><g className="wm-pop"><svg width="100" height="76"><Food id={id}/></svg></g></g>)}
    <Bag x={357} y={197} scale={1.32} number={number} sealed={seal>0}/>
    <g transform="translate(26 307) rotate(-3)"><rect width="272" height="72" rx="3" fill="#fff5d9"/><text x="14" y="47" fontWeight="900" fontSize="29" fill="#234d49">#{number}</text></g>
    {packed.map((id,i)=><g transform={`translate(${130+i*56} 313) scale(.55)`} key={id}>
      <g className="wm-pop"><svg width="100" height="76"><Food id={id}/></svg>
      <circle cx="82" cy="12" r="14" fill="#126357"/><path d="M75 11l5 6 9-11" stroke="white" strokeWidth="4" fill="none"/></g>
    </g>)}
    {seal>0&&<path d={`M360 206h${seal*50}`} stroke="#fff3ae" strokeDasharray="8 5" strokeWidth="6"/>}
    {intro&&<g className="wm-shutter"><rect y="60" width="600" height="351" fill="#8cc4bd"/>
      {Array.from({length:10},(_,i)=><path key={i} d={`M0 ${85+i*34}h600`} stroke="#61978e" strokeWidth="5"/>)}
    </g>}
    <rect width="600" height="74" fill="#f96439"/>
    <path d="M0 40h600" stroke="#ffe6af" strokeWidth="80" strokeDasharray="44 42"/>
    <rect x="139" y="8" width="322" height="63" rx="10" fill="#153f41"/>
    <text x="300" y="51" fill="#fff4c9" textAnchor="middle" fontSize="31" fontWeight="900">深 圳 · 取 餐 口</text>
    {intro&&<g className="wm-print"><path d="M340 82h184v135l-12-7-12 7-12-7-12 7-12-7-12 7-12-7-12 7-12-7-12 7-12-7-12 7-12-7-12 7-16-7Z" fill="#fff6d7"/>
      <text x="432" y="126" fontSize="25" textAnchor="middle" fill="#225350">请取餐</text>
      <text x="432" y="182" fontSize="47" fontWeight="900" textAnchor="middle" fill="#c84421">#{number}</text>
    </g>}
  </svg>
}

export function Intro({scene,reduced}){
  const {number}=ticket(scene.order)
  return <Card reduced={reduced} art={<Counter intro number={number}/>} title={`「${number} 号，出餐啦！」`} caption={`外卖驿站 → ${scene.order.name}　·　配送费 ¥${scene.order.reward}`}/>
}

export function Panel({scene,finish,reduced}){
  const {number,seed}=ticket(scene.order)
  const {step,feedback,next,tell}=useSteps()
  const [packed,setPacked]=useState([])
  const [seal,setSeal]=useState(0)
  const items=[seed&1,2+(seed>>2&1),4+(seed>>3&1)]
  const slots=[0,1,2].map(i=>(i+seed)%3)
  function pack(id){
    if(!items.includes(id))return tell(`小票上没有${menu[id]}，换一份。`,'bad')
    setPacked([...packed,id])
    if(packed.length===2)next('三样齐了，袋口已合拢。')
    else tell(`${menu[id]}已装袋 · ${packed.length+1}/3`)
  }
  function press(i){
    if(i!==seal)return tell(`先压紧第 ${seal+1} 个标记。`,'bad')
    setSeal(i+1)
    if(i===2)next('封签贴牢了，去车边吧。')
    else tell(`已压紧 ${i+1}/3`,'tap')
  }
  const titles=['找出这单的小票','照着小票装袋','按顺序压紧封签','把餐挂稳再出发']
  const hints=[`取餐号 #${number}，别拿成隔壁那单。`,items.map(id=>menu[id]).join('　× 1　')+'　× 1','从 1 到 3，依次按下袋口的三个标记。','找车把下方的挂钩，别挡住刹车和视线。']
  return <Desk {...{scene,reduced,steps,step,feedback}} title={titles[step]} hint={hints[step]}
    art={step===3?<Street loaded={false}/>:<Counter {...{number,packed,seal}}/>}>
    {step===0&&<div className="wm-grid">{slots.map(i=>{
      const n=[number,number+10,number-1][i]
      return <button className="wm-slip" key={n} onClick={()=>i?tell('取餐号对不上，再看一眼。','bad'):next('小票正确，共三样。')}>取餐号<strong>#{n}</strong><i/></button>
    })}</div>}
    {step===1&&<div className="wm-grid">{menu.map((name,id)=><button key={id} disabled={packed.includes(id)} onClick={()=>pack(id)}>
      <Food id={id}/>{packed.includes(id)?'✓ ':''}{name}</button>)}</div>}
    {step===2&&<div className="wm-grid wm-seal">{slots.map(i=><button key={i} disabled={i<seal} onClick={()=>press(i)}>{i<seal?'✓':i+1}</button>)}</div>}
    {step===3&&<div className="wm-grid">{['后视镜','车把挂钩','刹车把'].map((label,i)=><button key={label} onClick={()=>{
      if(i!==1)return tell(i?'会影响刹车，换个位置。':'会挡视线，换个位置。','bad')
      tell('挂好了！','done')
      finish({title:'取餐完成',note:`跟着路线送往${scene.order.name}`})
    }}>{label}</button>)}</div>}
  </Desk>
}

export function Outro({scene,result,reduced}){
  return <Card reduced={reduced} art={<Street number={ticket(scene.order).number}/>} title={result.title} caption={result.note}/>
}

