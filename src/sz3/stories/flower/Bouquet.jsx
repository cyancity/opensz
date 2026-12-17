import React from 'react'
import {shape} from './pattern.js'

const paint=(uid,k)=>'url(#'+uid+k+')'
const path=points=>'M'+points.map(p=>p.join(' ')).join('L')+'Z'

export function Paints({uid}){
  function ramp(key,from,mid,to,angle=false){
    return <linearGradient id={uid+key} x1="0%" x2={angle?'85%':'30%'} y1="0%" y2="100%">
      <stop stopColor={from}/><stop offset=".55" stopColor={mid}/><stop offset="1" stopColor={to}/>
    </linearGradient>
  }
  return <defs>
    {ramp('sky','#344f69','#c99287','#f5cd98')}
    {ramp('jade','#d6fcdd','#7bc9b4','#419088',true)}
    {ramp('peach','#fff0cf','#f1b985','#d78269',true)}
    {ramp('tint','#fffadf','#f8e4b6','#e2b990',true)}
    {ramp('glass','#56767f','#31516b','#233b56',true)}
    {ramp('leaf','#c5eca5','#5ea480','#256965',true)}
    {ramp('skin','#fff0d0','#ffc39e','#cc836e',true)}
    {ramp('cuff','#97e3da','#63a3a7','#27577a',true)}
    {ramp('berry','#ffb5c5','#ff6e92','#c22f6b',true)}
    <pattern width="8" height="8" patternUnits="userSpaceOnUse" id={uid+'grain'}>
      <path d="M0 4h2M4 0h1M7 7h1" stroke="#fff2d7" strokeWidth=".6" opacity=".67"/>
    </pattern>
    <g id={uid+'petal'}>
      <path fill={paint(uid,'berry')} d="M0 1C-3-6-13-14-8-21c4-5 15-2 17 4S3-1 0 1Z"/>
      <path fill="#f96785" d="M0-1Q8-11 22-6Q25 8 14 11C8 12 2 5 0-1Z"/>
      <path fill="#d7316e" d="M1 0C-1 10-15 17-21 12C-25-5-14-8 1 0Z"/>
      <path d="M-3-19L0 1L17-4M-17 10L0 1" stroke="#ffcfb2" opacity=".68" fill="none"/>
      <circle cx="-2" cy="-1" r="2.8" fill="#fff4c7"/><circle cx="3" cy="0" r="2.1" fill="#fff2d6"/>
      <circle cx="-1" cy="3" r="2.1" fill="#ffdc88"/>
    </g>
    <g id={uid+'leaflet'}>
      <path d="M0 0Q-15-9-4-33Q12-11 0 0" fill={paint(uid,'leaf')}/>
      <path d="M0 0L-4-30M-3-15l5-7m-4 10-6-6" stroke="#e5f2b4" opacity=".62" fill="none"/>
    </g>
  </defs>
}

function Flowers({uid,model}){
  const {height,bloom}=model
  const leaves=[[-12,7,-27],[2,-1,16],[27,13,55],[36,30,85],[17,9,32],[1,30,-36]]
  const bunch=[[28,1,.95,14],[-9,-4,.85,-12],[2,17,.95,16],[40,19,.57,-20],[13,-13,.58,60]]
  return <g>
    <g stroke="#317466" strokeWidth="3" fill="none" strokeLinecap="round">
      <path d={'M3 34Q8 -35 '+bloom.join(' ')+' M1 33L28 '+height+' M-4 30L-8 '+height}/>
    </g>
    <g transform={'translate(0 '+height+')'}>
      {leaves.map(([x,y,r],i)=><use key={i} href={'#'+uid+'leaflet'} transform={'translate('+x+' '+y+') rotate('+r+')'}/>)}
      {bunch.map(([x,y,s,r],i)=><use key={i} href={'#'+uid+'petal'} transform={'translate('+x+' '+y+') rotate('+r+') scale('+s+')'}/>)}
    </g>
    <use href={'#'+uid+'petal'} transform={'translate('+bloom.join(' ')+') scale(.91)'}/>
    <use href={'#'+uid+'petal'} transform={'translate('+(bloom[0]+12)+' '+(height+12)+') scale(.52)'}/>
  </g>
}

function Flap({side,uid,model,d,paper}){
  const left=side==='l',sign=left?-1:1
  const folded=d.crease.includes(side)
  const corner=left?model.corner:[model.wing,-70]
  const fold=left?model.paper:[corner,[-9,-16],[16,41]]
  const shape=path(fold)
  const start=corner.join(' ')
  const pt=left?'-16 41':'16 41'
  return <g className="flower-flap" style={{transformOrigin:pt.split(' ').join('px ')+'px',transform:
    folded?'rotate(0deg)':'rotate('+(sign*34)+'deg)'}}>
    <path d={shape} fill={paint(uid,paper)} stroke="#fff3d8" strokeWidth="1.1"/>
    <path d={shape} fill={paint(uid,'grain')}/>
    <path d={'M'+start+' L'+pt+' L'+(sign*8)+' -2Z'} fill="#633740" opacity=".13"/>
    <path d={'M'+start+' Q'+(sign*23)+' -43 '+(sign*8)+' 29'} fill="none" stroke="#fff5df" opacity=".85" strokeWidth="1.2"/>
    {left&&d.tucked&&<path d="M-43-32l16 5-6 18Z" fill="#fff6d9"/>}
    {!folded&&<path d={'M'+pt+'L'+sign*42+' -46'} fill="none" stroke="#4e6665" strokeDasharray="3 4"/>}
  </g>
}

function Loop({uid,reverse}){
  return <g className="flower-loop" style={{transform:reverse?'scaleX(-1)':'scaleX(1)'}}>
    <path fill="none" stroke="#975747" strokeWidth="8" d="M12-6C36-49 62-60 52-25Q47-7 17 9"/>
    <path fill="none" stroke={paint(uid,'tint')} strokeWidth="5" d="M12-6C36-49 62-60 52-25Q47-7 17 9"/>
    <path fill="none" stroke="#cf9559" strokeWidth=".8" d="M13-6C36-49 61-60 51-25Q47-7 17 9"/>
  </g>
}

// Local coordinates place the handle pivot at (+52,-25). The guest version
// rotates this handle to the opposite side before the second hand arrives.
export default function Bouquet({uid,d,delivery=false}){
  const model=shape(d)
  const paper=d.wrap?'jade':'peach'
  const angle=delivery?0:model.angle
  const sides=d.crease.startsWith('r')?['r','l']:['l','r']
  return <g className="flower-bunch" style={{transformOrigin:'52px -25px',transform:'rotate('+angle+'deg)'}}>
    <path fill="#785950" opacity=".22" d="M-46-70L10-86L51-65L17 43L-15 43Z"/>
    <path d="M-42-68L7-82L45-66L14 36L-13 35Z" fill={paint(uid,'tint')}/>
    <path d="M-42-68L8-49L45-66L14 36L-13 35Z" fill="#8a6555" opacity=".27"/>
    <Flowers uid={uid} model={model}/>
    <path d="M-40-51Q-7-21 41-52L16 42L-16 42Z" fill={paint(uid,paper)}/>
    <path d="M-40-51Q-7-21 41-52" fill="none" stroke="#fff3db" strokeWidth="3"/>
    {sides.map(side=><Flap key={side} {...{side,d,model,uid,paper}}/>)}
    {d.stage!=='paper'&&<Loop uid={uid} reverse={delivery?d.out:d.hand!==d.strap}/>}
    <path d="M-26-7Q0-1 26-8l-4 14Q0 11-22 6Z" fill="#387579"/>
    <path d="M-25-5Q0 1 25-6M-22 4Q0 9 22 4" stroke="#fff0b6" strokeWidth=".9" fill="none"/>
    <path d="M0 2L-12 27L-10 16L-19 20ZM3 3L19 23L11 19L10 26Z" fill="#24696e"/>
    <circle cy="1" r="9" fill="#ffe5a6" stroke="#f9faf0"/>
    <path d="M-5 3Q0-7 5 3M0 3V-1" stroke="#ac684d" fill="none" strokeWidth="1.45"/>
  </g>
}
