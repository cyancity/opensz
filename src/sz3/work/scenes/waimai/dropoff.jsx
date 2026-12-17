import {useState} from 'react'
import {Bag,Card,Desk,Street,ticket,useSteps} from './common.jsx'

export const meta={title:'外卖送达',place:'最后一程',introMs:2500}

function Customer(){
  return <g stroke="#323244" strokeWidth="5" strokeLinejoin="round">
    <path d="M236 392l10-112h104l18 112h-48l-18-76-15 76Z" fill="#415671"/>
    <path d="M236 378h51v22h-76q-5-20 25-22Zm80 0h49q31 0 30 22h-79Z" fill="#fff4db"/>
    <path d="M223 299l12-95q12-33 62-33t69 33l8 95Z" fill="#ff9856"/>
    <path d="M244 121q0-58 55-58t54 58v17q-4 52-56 52t-53-69Z" fill="#ffcb96"/>
    <path d="M243 136q-32-69 29-75 27-27 63 0 53 0 16 81l-12-43-8-7q-14 25-75 24Z" fill="#41303b"/>
    <path d="M273 137v4m51-4v4m-36 15q11 11 21 0" fill="none" strokeLinecap="round"/>
    <path d="M241 215l-51 21-16-44-28 8q8 106 88 72m128-55 31 43-28 21" fill="#ff9856"/>
    <path d="M145 201q-29-24-15-34l10 6q-11-43 3-36l10 26q5-20 15-11l6 40Z" fill="#ffcb96"/>
    <path d="M367 248q-32 1-20 29t29-5Z" fill="#ffcb96"/>
  </g>
}

function Landing({info,step,placed,done}){
  const {number,room,floor,photo,outdoor,zone}=info
  const lift=!outdoor&&step===0
  const open=!photo&&step>=3
  const sign=step===0?(outdoor?'服务站': '↑  1 F'):outdoor?zone:floor+' F'
  return <svg viewBox="0 0 600 440" aria-hidden="true">
    {outdoor?<g>
      <rect width="600" height="440" fill="#a5dcd9"/>
      <circle cx="484" cy="80" r="59" fill="#ffecac"/>
      <path d="M0 138h105v67h38v-85h40v67h115v-30h49V58h74v148h67v-69h70v84h42v139H0Z" fill="#689eab"/>
      <path d="M0 236q63-81 100-7 64-34 96 17 47-41 83 4 94-69 151-6 99-79 170-9v112H0Z" fill="#43947e"/>
      {[45,547].map(x=><g key={x} transform={`translate(${x} 0)`}><path d="M0 321V141" stroke="#985a3f" strokeWidth="19"/><path d="M0 40C-94 39-108 216 0 207S82 37 0 40" fill="#217367"/><circle cx="-22" cy="110" r="45" fill="#439870"/></g>)}
      <path d="M129 322V62h349v260" fill="#ffedc6" stroke="#266869" strokeWidth="11"/>
      <path d="M96 95l31-64h353l28 64Z" fill="#ee673d"/>
      <path d="M168 31l-19 64m95-64-6 64m86-64 6 64m70-64 18 64" stroke="#ffdd98" strokeWidth="37"/>
      <rect x="155" y="119" width="293" height="153" fill="#28505b"/>
    </g>:<g>
      <rect width="600" height="440" fill="#f2bc88"/>
      <path d="M0 205h600v137H0Z" fill="#3b7673"/>
      <path d="M0 214h600M0 308h600" stroke="#234c53" strokeWidth="8"/>
      <path d="M110 332V12h375v320Z" fill="#22404a"/>
      <path d="M132 332V78h331v254Z" fill={open?'#ffe0a0':lift?'#93afb7':'#ac5342'}/>
      {lift?<g><path d="M298 78v254" stroke="#304956" strokeWidth="6"/><path d="M138 286L248 81h41L161 328h-23Zm173 22L429 81h28L326 329Z" fill="#cde0de" opacity=".5"/></g>:
        !open&&<g className="wm-pop"><path d="M162 321V105h270v216" stroke="#813c32" strokeWidth="9" fill="none"/>
        <path d="M190 226h64" stroke="#ffdc86" strokeWidth="13" strokeLinecap="round"/></g>}
      <rect x="506" y="126" width="57" height="83" rx="10" fill="#27424c"/>
      <circle cx="534" cy="168" r="17" stroke="#fff4dd" strokeWidth="4" fill={step>=2?'#51daa9':'#ff7950'}/>
      <path d="M36 0v77M22 81h28l14 27H7Z" stroke="#694337" strokeWidth="6" fill="#fff1ba"/>
    </g>}
    <path d="M0 325h600v115H0Z" fill="#d89468"/>
    <path d="M0 360h600m0 53H0m121-88L46 440m435-115 73 115" stroke="#c17955" strokeWidth="4"/>
    <rect x="221" y="21" width="155" height="48" rx="12" fill="#143d45"/>
    <text x="298" y="55" fontSize="29" fontWeight="bold" textAnchor="middle" fill="#ffdf90">{sign}</text>
    {!open&&step>0&&<g>
      <rect x="235" y="131" width="129" height="55" rx="10" fill="#fff0c3"/>
      <text x="299" y="170" fontSize="34" fontWeight="900" textAnchor="middle" fill="#743d27">{room}</text>
    </g>}
    {outdoor&&step===0&&<text x="300" y="210" fill="#fff2bd" fontSize="35" fontWeight="bold" textAnchor="middle">外卖交接点</text>}
    <ellipse cx="301" cy="396" rx="158" ry="16" fill="#81432e" opacity=".35"/>
    {open&&<g className="wm-pop"><Customer/></g>}
    {placed||done?<Bag x={photo?256:265} y={photo?284:235} number={number} scale={photo ? .85 : .66}/>:<Bag x={35} y={278} number={number}/>}
    {placed&&<path d="M179 152v-48h51m138 0h51v48m0 202v55h-51m-138 0h-51v-55" stroke="white" strokeWidth="7" fill="none"/>}
    {done&&photo&&<rect className="wm-flash" width="600" height="440" fill="white" opacity="0"/>}
  </svg>
}

export function Intro({scene,reduced}){
  const info=ticket(scene.order)
  return <Card reduced={reduced} art={<Street moving number={info.number}/>} title={`到了，${scene.order.name}`} caption={info.outdoor?`顾客在${info.zone}服务站等你。`:`「麻烦送上 ${info.floor} 楼，谢谢！」`}/>
}

export function Panel({scene,finish,reduced}){
  const info=ticket(scene.order)
  const {floor,room,zone,pin,photo,outdoor,seed}=info
  const {step,errors,next,tell,feedback}=useSteps()
  const [digits,setDigits]=useState('')
  const [placed,setPlaced]=useState(false)
  const steps=[outdoor?'找路':'上楼',outdoor?'呼叫':'门铃','尾号','交付']
  const address=outdoor?`${zone}服务站 · ${room} 号窗口`:`${floor} 楼 · ${room} 室`
  const titles=[outdoor?'往哪边走？':'按下电梯楼层',outdoor?'呼叫交接窗口':'按响顾客的门铃','核对手机尾号',placed?'拍下送达凭证':'按留言交付']
  const hints=[address,address,`对方报的尾号是 ${pin}，请在骑手端输入。`,placed?'门牌和餐袋都在取景框里，拍照发给顾客。':photo?'「我在开会，放门口拍张照就好。」':'「我出来了，请直接交给我吧！」']
  const floors=Array.from({length:6},(_,i)=>floor+i-seed%6)
  function enter(n){
    const code=digits+n
    if(code.length<4){setDigits(code);tell(`已输入 ${code.length}/4 位`,'tap');return}
    setDigits('')
    if(code!==pin)return tell('尾号不符，请重新核对。','bad')
    next('尾号一致，可以交付。')
  }
  function complete(){
    const bonus=errors<2&&Math.random()<.45?(errors?2:3+seed%3):0
    tell('已交付','done')
    finish({bonus,title:bonus?`「辛苦啦！」小费 +¥${bonus}`:'「收到了，谢谢！」',
      note:`${photo?'门口照片已发出':'已当面签收'} · 配送费 ¥${scene.order.reward}`})
  }
  return <Desk {...{scene,reduced,steps,step,feedback}} art={<Landing {...{info,step,placed}}/>} title={titles[step]} hint={hints[step]}>
    {step===0&&<div className="wm-grid">{(outdoor?['东侧','南侧','西侧']:floors).map(value=>
      <button key={value} onClick={()=>value===(outdoor?zone:floor)?next(outdoor?'找到服务站了。':`${floor} 楼到了。`):tell(outdoor?'方向不对，看一下地址。':'楼层不对，再看一眼。','bad')}>
        {outdoor?value:value+' F'}</button>)}</div>}
    {step===1&&<div className="wm-grid">{[0,1,2].map(i=>{
      const id=Number(room)+[0,1,Number(room)%100>1?-1:2][(i+(seed>>3&3))%3]
      return <button key={id} onClick={()=>id===Number(room)?next('接通了，听听对方报的尾号。','bell'):tell('号码不对，别打扰别人。','bad')}>
        <strong>{id}</strong>{outdoor?'呼叫':'按门铃'}</button>
    })}</div>}
    {step===2&&<>
      <output className="wm-digits">{digits.padEnd(4,'_')}</output>
      <div className="wm-grid wm-pad">{[1,2,3,4,5,6,7,8,9,'清空',0,'退格'].map(key=>
        <button key={key} onClick={()=>{
          if(typeof key==='number')return enter(key)
          setDigits(key==='清空'?'':digits.slice(0,-1))
          tell(key==='清空'?'已清空':'已退格','tap')
        }}>{key}</button>)}</div>
    </>}
    {step===3&&(placed?<button className="wm-shoot" onClick={complete}>拍照并发送</button>:
      <div className="wm-grid wm-pair">
        <button onClick={()=>photo?tell('顾客在开会，请放门口。','bad'):complete()}>当面交付</button>
        <button onClick={()=>{
          if(!photo)return tell('顾客在等你，请当面交付。','bad')
          setPlaced(true)
          tell('餐放好了，记得拍照。','tap')
        }}>{outdoor?'放在窗台':'放在门口'}</button>
      </div>)}
  </Desk>
}

export function Outro({scene,result,reduced}){
  const info=ticket(scene.order)
  return <Card reduced={reduced} art={<Landing info={info} step={3} placed={info.photo} done/>} title={result.title} caption={result.note}/>
}

